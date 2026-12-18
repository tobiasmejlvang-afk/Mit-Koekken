# SPDX-License-Identifier: AGPL-3.0-only
"""Rebuild a 640-pixel, static, three-scale Smart Fridge YOLO11 ONNX export.
Usage: python training/resize.py
The generated model retains the original learned weights and its AGPL-3.0
licence. See ../public/vision/MODEL.txt for model, dataset and attribution notes.
"""
import hashlib
from pathlib import Path
import numpy as np
import onnx
from onnx import numpy_helper as nh


def grid(side):
    points, scales = [], []
    for stride in (8, 16, 32):
        n = side // stride
        y, x = np.indices((n, n), dtype=np.float32)
        points.append(np.stack([x.ravel(), y.ravel()]) + .5)
        scales.append(np.full(n*n, stride, dtype=np.float32))
    return np.concatenate(points, axis=1), np.concatenate(scales)

def convert(source, side):
    assert 224 <= side < 640 and side % 32 == 0
    m = onnx.load(source)
    g = m.graph
    dims = g.input[0].type.tensor_type.shape.dim
    assert [d.dim_value for d in dims] == [1,3,640,640]
    dims[2].dim_value = dims[3].dim_value = side
    anchors, strides = grid(640)
    new_anchors, new_strides = grid(side)
    assert len(strides) == 8400
    spots = len(new_strides)
    for out in g.output:
        for dim in out.type.tensor_type.shape.dim:
            if dim.dim_value == len(strides):
                dim.dim_value = spots
    del g.value_info[:]
    for entry in m.metadata_props:
        if entry.key == 'imgsz':
            entry.value = str([side, side])

    shape_names = {node.input[1] for node in g.node if node.op_type in {'Reshape','Expand','Resize'} and len(node.input)>1}
    constants = [(t.name,t) for t in g.initializer]
    constants += [(node.output[0], attr.t) for node in g.node if node.op_type == 'Constant' for attr in node.attribute if attr.name=='value']
    edits = []
    for key, tensor in constants:
        original = nh.to_array(tensor)
        out = original.copy()
        if key in shape_names and out.dtype.kind in 'iu':
            for stride in (8,16,32):
                old_n, new_n = 640//stride, side//stride
                out[original==old_n*old_n] = new_n*new_n
                if out.ndim==1 and len(out)>=3 and np.all(original[-2:]==old_n):
                    out[-2:] = new_n
            out[original==8400] = spots
        elif 8400 in original.shape:
            shapes = tuple(spots if n==8400 else n for n in original.shape)
            if np.array_equal(original.ravel(),anchors.ravel()):
                out = new_anchors.reshape(shapes)
            elif np.array_equal(original.ravel(),anchors.T.ravel()):
                out = new_anchors.T.reshape(shapes)
            elif np.array_equal(original.ravel(),strides):
                out = new_strides.reshape(shapes)
            else:
                raise RuntimeError(f'Unsupported grid tensor {key}: {original.shape}')
        else:
            continue
        if not np.array_equal(original,out):
            describe = lambda arr: arr.tolist() if arr.size < 10 else list(arr.shape)
            edits.append([key,describe(original),describe(out)])
            tensor.CopyFrom(nh.from_array(out.astype(original.dtype),name=tensor.name))

    print('Shapes', side, edits, flush=True)
    assert len(edits)>=3, 'Unexpected graph'
    onnx.checker.check_model(m,full_check=True)
    return m


if __name__ == '__main__':
    source = Path('work/models/fridge.onnx')
    assert hashlib.sha256(source.read_bytes()).hexdigest() == 'dae54cf97d92d944b6a8b7efc8fd240955a0cc31508319736892d0cc39aa0bc8'
    onnx.save(convert(source,384),source.with_name('fridge-fast.onnx'))
