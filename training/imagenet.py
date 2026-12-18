# SPDX-License-Identifier: AGPL-3.0-only
"""Retain the original ImageNet classifier as a second opinion for food crops."""
from pathlib import Path
import hashlib
import numpy as np
import onnx
from onnx.numpy_helper import to_array
root=Path('work/models')
source=root/'mobile.onnx'
assert hashlib.sha256(source.read_bytes()).hexdigest()=='cc028fe6cae7bc11a4ff53cfc9b79c920e8be65ce33a904ec3e2a8f66d77f95f'
t={v.name:to_array(v) for v in onnx.load(source).graph.initializer}
def layer(part):
    return [t['classifier.1.'+part+suffix] for suffix in ('_quantized','_scale','_zero_point')]
w,scale,zero=layer('weight')
b,step,offset=layer('bias')
assert w.shape==(1280,1000) and w.dtype==np.int8 and not zero.any()
bias=(b.astype('float32')-offset)*step
raw=scale.astype('<f4').tobytes()+bias.astype('<f4').tobytes()+w.T.tobytes()
assert len(raw)==1288000
(root/'imagenet.bin').write_bytes(raw)
print('sha',hashlib.sha256(raw).hexdigest())

