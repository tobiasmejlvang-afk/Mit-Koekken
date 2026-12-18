# SPDX-License-Identifier: AGPL-3.0-only
"""Fit a ridge classifier on frozen ImageNet features, using validation for calibration."""
from pathlib import Path
import os,json,hashlib
os.environ['OPENBLAS_NUM_THREADS']='1'
os.environ['OMP_NUM_THREADS']='1'
import numpy as np
root=Path('work')
out=root/'models'
labels='æble avocado banan kiwi citron lime mango melon nektarin appelsin papaya passionsfrugt fersken pære ananas blomme granatæble grapefrugt mandarin juice mælk havreyoghurt havredrik creme_fraiche tykmælk sojayoghurt sojadrik yoghurt asparges aubergine kål gulerod agurk hvidløg ingefær porre champignon løg peberfrugt kartoffel rødbede tomat squash'.split()
labels=[s.replace('_',' ') for s in labels]
def unit(x):
    return x/np.maximum(np.linalg.norm(x,axis=1,keepdims=True),1e-10)
train=np.load(root/'train.npz')
val=np.load(root/'val.npz')
x=unit(train['x'].astype(float))
mu=x.mean(0)
x=unit(x-mu)
y=np.eye(len(labels))[train['y']]
v=unit(unit(val['x'].astype(float))-mu)
t=val['y']
assert x.shape==(2640,1280) and len(labels)==43
centers=unit(y.T@x)
gram=x.T@x
xty=x.T@y
best=None
for alpha in [.1,.3,1,2,4,10]:
    w=np.linalg.solve(gram+alpha*np.eye(x.shape[1]),xty)
    logits=v@w
    correct=logits.argmax(1)==t
    print('alpha',alpha,'accuracy',correct.mean())
    for temp in np.geomspace(.008,.22,100):
        p=np.exp((logits-logits.max(1,keepdims=True))/temp)
        p/=p.sum(1,keepdims=True)
        loss=-np.log(p[np.arange(len(t)),t]).mean()
        if best is None or loss<best[0]:
            best=(loss,w,alpha,temp,p,correct)
loss,w,alpha,temp,p,correct=best
cos=(v@centers.T)[np.arange(len(v)),p.argmax(1)]
print('chosen',loss,alpha,temp,'accuracy',correct.mean())
for cutoff in [.20,.40,.55,.65,.7,.8,.9,.95]:
    for sim in [.0,.18,.25]:
        accept=(p.max(1)>=cutoff)&(cos>sim)
        print(cutoff,sim,int(accept.sum()),'of',len(v),'accepted,',int(correct[accept].sum()),'correct')
raw=np.concatenate([mu,w.T.ravel(),centers.ravel()]).astype('<f4').tobytes()
(out/'produce.bin').write_bytes(raw)
params=dict(labels=labels,alpha=alpha,temperature=temp,features=x.shape[1],sha=hashlib.sha256(raw).hexdigest(),
            model=hashlib.sha256((out/'produce.onnx').read_bytes()).hexdigest())
(out/'params.mjs').write_text('export const params='+json.dumps(params,ensure_ascii=False)+'\n',encoding='utf-8')
print(params)

