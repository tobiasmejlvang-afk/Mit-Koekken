# SPDX-License-Identifier: AGPL-3.0-only
"""One pass over Grocery Store Dataset's official test list, using frozen settings.
Print aggregate metrics only. Never select thresholds or save activations.
"""
import argparse
import csv
import hashlib
import io
import json
import os
from pathlib import Path
import time
import zipfile

os.environ['OPENBLAS_NUM_THREADS'] = '1'
os.environ['OMP_NUM_THREADS'] = '1'
os.environ['MKL_NUM_THREADS'] = '1'

import numpy as np
import onnxruntime as rt
from PIL import Image, ImageOps

ROOT = Path('work')
PREFIX = 'GroceryStoreDataset-master/dataset/'
ZIP = ROOT / 'grocery-data/GroceryStoreDataset-master.zip'
ZIP_HASH = '13e7c675ce247c1769d873a622420c5405ac7da8b71510adbd994460f474fd84'
DIM, CLASSES = 1280, 43
RGB_MEAN = np.array([.485, .456, .406], dtype=np.float32)
RGB_STD = np.array([.229, .224, .225], dtype=np.float32)


def arguments():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--temperature', type=float, required=True)
    parser.add_argument('--min-prob', type=float, required=True)
    parser.add_argument('--min-match', type=float, required=True)
    parser.add_argument('--min-margin', type=float, default=0.0)
    args = parser.parse_args()
    if not (np.isfinite(args.temperature) and args.temperature > 0):
        parser.error('Temperature must be finite and positive')
    if not (0 <= args.min_prob <= 1 and -1 <= args.min_match <= 1 and 0 <= args.min_margin <= 1):
        parser.error('Invalid thresholds')
    return args


def normalize(row):
    norm = float(np.linalg.norm(row))
    if not (np.isfinite(norm) and norm > 0):
        raise ValueError('Embedding norm is invalid')
    return row / norm


def create_runtime():
    model = (ROOT / 'models/produce.onnx').read_bytes()
    coefficients = (ROOT / 'models/produce.bin').read_bytes()
    weights = np.frombuffer(coefficients, dtype='<f4').reshape(1 + 2 * CLASSES, DIM)
    if not np.all(np.isfinite(weights)):
        raise ValueError('Invalid weights')
    mean = weights[0]
    matrix = weights[1:CLASSES + 1]
    centroids = weights[CLASSES + 1:]
    if not np.allclose(np.linalg.norm(centroids, axis=1), 1.0, atol=1e-4):
        raise ValueError('Non-unit centroids')
    options = rt.SessionOptions()
    options.inter_op_num_threads = 1
    options.intra_op_num_threads = 1
    options.log_severity_level = 3
    sess = rt.InferenceSession(model, options, providers=['CPUExecutionProvider'])
    name = sess.get_inputs()[0].name
    print(json.dumps({'model_sha256': hashlib.sha256(model).hexdigest(),
                      'weights_sha256': hashlib.sha256(coefficients).hexdigest(),
                      'onnxruntime': rt.__version__, 'numpy': np.__version__}), flush=True)

    def infer(image, temperature):
        with Image.open(io.BytesIO(image)) as im:
            if im.format != 'JPEG':
                raise ValueError('Expected JPEG')
            patch = ImageOps.exif_transpose(im).convert('RGB').resize((224, 224), Image.Resampling.BILINEAR)
            x = (np.asarray(patch, dtype=np.float32) / 255. - RGB_MEAN) / RGB_STD
        tensor = np.ascontiguousarray(x.transpose(2, 0, 1)[None])
        raw = sess.run(None, {name: tensor})[0].reshape(DIM)
        centered = normalize(normalize(raw) - mean)
        scores = matrix @ centered / temperature
        likelihoods = np.exp(scores - np.max(scores))
        probabilities = likelihoods / np.sum(likelihoods)
        predicted = int(np.argmax(probabilities))
        confidence = float(probabilities[predicted])
        margin = confidence - float(np.partition(probabilities, -2)[-2])
        similarity = float(centroids[predicted] @ centered)
        if not np.isfinite([confidence, margin, similarity]).all():
            raise ValueError('Non-finite model score')
        return predicted, confidence, margin, similarity

    return infer


def accept(predicted, confidence, margin, similarity, args):
    return confidence >= args.min_prob and similarity >= args.min_match and margin >= args.min_margin


def rows(db, split):
    lines = db.read(PREFIX + split + '.txt').decode('utf-8-sig').splitlines()
    result = []
    for row in csv.reader(lines):
        if not row:
            continue
        path, fine, coarse = (field.strip() for field in row)
        if not path.startswith(split + '/') or '..' in path.split('/') or not path.lower().endswith('.jpg'):
            raise ValueError(f'Bad split path {path}')
        if not 0 <= int(coarse) < CLASSES or not 0 <= int(fine) < 81:
            raise ValueError('Unexpected label')
        result.append((path, int(coarse)))
    if not result or len({name for name, _ in result}) != len(result):
        raise ValueError('Empty split or repeated paths')
    return result


def metrics(events):
    n = len(events)
    hits = sum(int(hit) for hit, _ in events)
    kept = sum(int(ok) for _, ok in events)
    right = sum(int(hit and ok) for hit, ok in events)
    def rate(k, base):
        return round(100.0 * k / base, 3) if base else None
    return dict(n=n, correct_top1=hits, top1_pct=rate(hits, n),
                accepted=kept, coverage_pct=rate(kept, n),
                correct_accepted=right, wrong_accepted=kept-right,
                precision_pct=rate(right, kept), correct_of_all_pct=rate(right, n))


def main():
    args = arguments()
    start = time.monotonic()
    print(json.dumps({'fixed': vars(args)}), flush=True)
    infer = create_runtime()
    archive = ZIP.read_bytes()
    if hashlib.sha256(archive).hexdigest() != ZIP_HASH:
        raise ValueError('Unexpected archive hash')
    out = []
    clean = []
    previously_seen = set()
    prior_manifest = ROOT / 'vision-test' / 'expected.json'
    if prior_manifest.exists():
        for item in json.loads(prior_manifest.read_text(encoding='utf-8-sig')):
            if '/dataset/test/' in item['url']:
                previously_seen.add('test/' + item['url'].split('/dataset/test/', 1)[1])
    with zipfile.ZipFile(io.BytesIO(archive)) as db:
        test = rows(db, 'test')
        test_names = {name for name, _ in test}
        if previously_seen - test_names:
            raise ValueError('Prior visual test sample not found')
        reference = set()
        for split in ('train', 'val'):
            for path, _ in rows(db, split):
                reference.add(hashlib.sha256(db.read(PREFIX + path)).digest())
        overlap = set()
        unique = set()
        for index, (name, label) in enumerate(test, 1):
            image = db.read(PREFIX + name)
            digest = hashlib.sha256(image).digest()
            unique.add(digest)
            if digest in reference:
                overlap.add(name)
            guess = infer(image, args.temperature)
            event = (guess[0] == label, accept(*guess, args))
            out.append(event)
            if name not in previously_seen and name not in overlap:
                clean.append(event)
            if index % 500 == 0:
                print(f'{index}/{len(test)} processed ({time.monotonic()-start:.1f} s)', flush=True)
    print(json.dumps({'all_official': metrics(out),
                      'excluding_prior_visual_qa_and_train_val_overlap': metrics(clean),
                      'unique_jpegs': len(unique), 'train_val_exact_overlap': len(overlap),
                      'previous_visual_qa': len(previously_seen),
                      'seconds': round(time.monotonic() - start, 1)}), flush=True)


if __name__ == '__main__':
    main()


