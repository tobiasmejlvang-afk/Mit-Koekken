# Regenerate in an isolated folder with the pinned text model and CLIP tokenizer.
from pathlib import Path
import numpy as np,sys,hashlib,time

import onnxruntime as rt
from tokenizers import Tokenizer
def digest(p):
 with open(p,'rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
dest=Path(__file__).parent
labels=[s.split('=')[1] for s in (dest/'liste.txt').read_text('utf8').strip().splitlines()]
file=dest/'text_encoder_pe.onnx'
assert digest(file)=='f6ae696fb76323e21e629399c347767ba9bf97005546fd607c71c6fe9b014db1'
assert digest(str(dest/'tokenizer.json'))=='f7f3b7af117d467b58374797691a6438d3e6b9e9cef800dfd5dced7f697a90cd'
tok=Tokenizer.from_file(str(dest/'tokenizer.json'))
tok.no_padding();tok.no_truncation()
opt=rt.SessionOptions();opt.intra_op_num_threads=1
enc=rt.InferenceSession(str(file),sess_options=opt,providers=['CPUExecutionProvider'])
start=time.time();emb=[]
for i,s in enumerate(labels):
 ids=np.zeros((1,77),dtype=np.int32)
 x=tok.encode(s).ids
 ids[0,:len(x)]=x
 v=enc.run(['class_pe'],{'tokens':ids})[0][0]
 assert np.isfinite(v).all() and np.linalg.norm(v)>0
 emb.append(v)
 if i%16==15:print(i+1,round(time.time()-start,1),np.linalg.norm(v),flush=True); np.save(dest/'emb.npy',np.array(emb))
np.save(dest/'emb.npy',np.array(emb))
print('done',len(emb),digest(dest/'emb.npy'),flush=True)