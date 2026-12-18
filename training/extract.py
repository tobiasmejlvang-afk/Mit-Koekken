# SPDX-License-Identifier: AGPL-3.0-only
# Extract the frozen MobileNet V2 activations. One row per image. No test labels feed training.
from pathlib import Path
import os,sys,io,time,zipfile,hashlib
os.environ['OPENBLAS_NUM_THREADS']='1'
os.environ['OMP_NUM_THREADS']='1'
import numpy as np
from PIL import Image,ImageOps
import onnx
from onnx import helper, TensorProto
import onnxruntime as rt
root=Path('work')
weight=root/'models/mobile.onnx'
assert hashlib.sha256(weight.read_bytes()).hexdigest()=='cc028fe6cae7bc11a4ff53cfc9b79c920e8be65ce33a904ec3e2a8f66d77f95f'
cfg=rt.SessionOptions()
cfg.inter_op_num_threads=1
cfg.intra_op_num_threads=1
cfg.log_severity_level=3
model=onnx.load(weight)
nodes=model.graph.node
print('Tail',[(l.op_type,l.output[0]) for l in nodes[-11:]])
pool=next((i for i,l in reversed(list(enumerate(nodes))) if l.op_type in ['GlobalAveragePool','QLinearGlobalAveragePool','AveragePool','QLinearAveragePool']),None)
if pool is None: raise ValueError('Missing pooling layer')
if pool is not None:
 n=nodes[pool]; name=n.output[0]
 if n.op_type.startswith('QLinear'):
  z=helper.make_node('DequantizeLinear',[name,n.input[3],n.input[4]],['embedding'])
  name='embedding'
  del nodes[pool+1:];nodes.append(z)
 else:del nodes[pool+1:]
 del model.graph.output[:]
 model.graph.output.append(helper.make_tensor_value_info(name,TensorProto.FLOAT,[1,1280,1,1]))
 used={s for node in nodes for s in node.input}
 keep=[i for i in model.graph.initializer if i.name in used]
 del model.graph.initializer[:]
 model.graph.initializer.extend(keep)
 del model.graph.value_info[:]
onnx.checker.check_model(model)
sess=rt.InferenceSession(model.SerializeToString(),cfg,providers=['CPUExecutionProvider'])
inp=sess.get_inputs()[0].name
test=sess.run(None,{inp:np.zeros((1,3,224,224),'float32')})[0]
print('features',test.shape,model.ByteSize())
onnx.save(model,root/'models/produce.onnx')
zipfile_path=root/'grocery-data/GroceryStoreDataset-master.zip'
assert hashlib.sha256(zipfile_path.read_bytes()).hexdigest()=='13e7c675ce247c1769d873a622420c5405ac7da8b71510adbd994460f474fd84'
db=zipfile.ZipFile(io.BytesIO(zipfile_path.read_bytes()))
prefix='GroceryStoreDataset-master/dataset/'
mean=np.array([.485,.456,.406],'float32')
std=np.array([.229,.224,.225],'float32')
def feature(raw):
 im=ImageOps.exif_transpose(Image.open(io.BytesIO(raw))).convert('RGB')
 im=im.resize((224,224),Image.Resampling.BILINEAR)
 x=((np.asarray(im,'float32')/255.-mean)/std).transpose((2,0,1))
 return sess.run(None,{inp:np.ascontiguousarray(x[None])})[0].reshape(-1)
for part in ['train','val']:
 rows=[s.rsplit(',',2) for s in db.read(prefix+part+'.txt').decode().splitlines() if s.strip()]
 print(part,len(rows))
 X=[];Y=[];start=time.time()
 for i,(name,_,label) in enumerate(rows):
  assert name.strip().startswith(part+'/')
  x=feature(db.read(prefix+name.strip()))
  X.append(x);Y.append(int(label))
  if (i+1)%200==0 or i in [9,49]:print(part,i+1,round(time.time()-start,1))
 np.savez(root/(part+'.npz'),x=np.stack(X),y=Y)
 print('OK',part,len(Y),len(set(Y)),round(time.time()-start,1))
