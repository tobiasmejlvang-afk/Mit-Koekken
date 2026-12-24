# SPDX-License-Identifier: AGPL-3.0-only
"""Flet den faste ordbog ind i de tre konvolutionslag og fjern ubrugte masker.
Kør med python fuse.py fra mappen med den originale model og emb.npy."""
import sys, hashlib
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent/'core'))
import onnx, numpy as np
from onnx import helper as h, numpy_helper as nh
base=Path(__file__).parent
def check(name, digest):
 p=base/name
 if not p.exists(): p=base/'ye'/name
 assert hashlib.sha256(p.read_bytes()).hexdigest()==digest
 return p
m=onnx.load(check("yoloe-26s-seg-embin.onnx","4336f6ead3f6bacabd2111f40d19cb6ae99e7d17e0fb21823a347be9ff28fcac"))
e=np.load(check("emb.npy","a70be0aaa127e2e238bb2b91c486a072650570288cc9531ae42ed6f09402906a"))
e=e/np.linalg.norm(e,axis=1,keepdims=True)
g=m.graph
const={t.name:nh.to_array(t) for t in g.initializer}
nodes=list(g.node)
prev={t:n for n in nodes for t in n.output}
def init(key,v):
 g.initializer.append(nh.from_array(v,key))
 return key
shape=init('k_size',np.array([1,len(e),-1],dtype=np.int64))
for i in [270,342,422]:
 eins=nodes[i]
 conv=prev[eins.input[0]]
 scale=const[nodes[i+2].input[1]]
 offset=const[nodes[i+4].input[1]]
 w,b=[const[t] for t in conv.input[1:]]
 assert w.shape==(512,128,1,1)
 prefix='k'+str(i)
 conv.input[1]=init(prefix+'w',((e@w[:,:,0,0])*scale)[:,:,None,None])
 conv.input[2]=init(prefix+'b',(e@b)*scale+offset)
 nodes[i+6].input[:]=[conv.output[0],shape]
del g.output[:]
for i,name,count in [(421,'boxes',4),(432,'scores',len(e))]:
 nodes.append(h.make_node('Transpose',[nodes[i].output[0]],[name],perm=[0,2,1]))
 g.output.append(h.make_tensor_value_info(name,onnx.TensorProto.FLOAT,[1,8400,count]))
need={'boxes','scores'}
keep=[]
for n in nodes[::-1]:
 if any(x in need for x in n.output):
  keep.append(n)
  need.update(n.input)
weights=[w for w in g.initializer if w.name in need]
del g.initializer[:]
g.initializer.extend(weights)
del g.node[:]
g.node.extend(reversed(keep))
del g.value_info[:]
del g.input[1:]
del m.metadata_props[:]
m.doc_string="Mit Køkken • YOLOE-26s • fixed vocabulary, detection only (AGPL-3.0)"
onnx.checker.check_model(m)
target=base/'hurtig.onnx'
onnx.save(m,target)
print(target.stat().st_size,hashlib.sha256(target.read_bytes()).hexdigest())
