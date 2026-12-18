import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {classify,pictureStats,usable,confident} from '../public/vision/classifier.mjs'
import {geometry,intersection,decode,classes} from '../public/vision/detector.mjs'
import {params} from '../public/vision/params.mjs'
const file=n=>readFileSync(new URL('../public/vision/'+n,import.meta.url))
const sha=n=>createHash('sha256').update(file(n)).digest('hex')
const view=geometry(1000,500,384)
test('Både vægte, mobilmodel og hyldemodel svarer til de forventede filer',()=>{
 assert.equal(sha('mobile.onnx'),params.model)
 assert.equal(sha('produce.bin'),params.sha)
 assert.ok(file('worker.mjs').toString().includes(sha('fridge.onnx')))
 assert.equal(params.labels.length,43)
 assert.equal(new Set(params.labels).size,43)
 assert.equal(classes.length,30)
 assert.equal(file('produce.bin').byteLength,4*(1+2*params.labels.length)*params.features)
})
test('Detektoren regner sorte kanter ud af stående og liggende billeder',()=>{
 assert.deepEqual(view,{width:384,height:192,left:0,top:96})
 assert.deepEqual(geometry(250,500,384),{width:192,height:384,left:96,top:0})
})
test('Overlap og dubletter fjernes, afskårne varer bliver indenfor fotoet',()=>{
 const n=6,pred=new Float32Array(34*n)
 ;[[96,192,192,192,0,.91],[98,196,192,192,0,.73],[96,192,192,192,29,.46],
   [382,280,92,80,14,.62],[210,14,30,30,23,.9],[240,175,40,40,16,.07]].forEach(([x,y,w,h,k,s],i)=>{
    pred[i]=x;pred[i+n]=y;pred[i+2*n]=w;pred[i+3*n]=h;pred[i+(4+k)*n]=s
   })
 const hits=decode(pred,[1,34,n],view)
 assert.deepEqual(hits.map(b=>b.name),['æble','æg'])
 assert.equal(hits[0].w,.5)
 assert.equal(hits[0].h,1)
 assert.equal(hits[1].x+hits[1].w,1)
 assert.equal(hits[1].y+hits[1].h,1)
 assert.equal(intersection(...hits),0)
 assert.equal(intersection(hits[0],hits[0]),1)
})
test('Fejl i dimensioner og ugyldige scorer giver aldrig en opfundet vare',()=>{
 assert.throws(()=>decode([], [1,34,10],view))
 const out=new Float32Array(34).fill(NaN)
 assert.deepEqual(decode(out,[1,34,1],view),[])
 assert.throws(()=>classify([0],[],params))
})
test('Ensfarvede billeder og flade grå flader afvises før klassifikation',()=>{
 assert.equal(usable(pictureStats(new Uint8Array(4*224*224))),false)
 assert.equal(usable(pictureStats([120,120,120,255,255,255,255,255])),false)
 assert.equal(usable(pictureStats([202,28,8,255,255,255,255,255])),true)
})
test('Klassifikator er skala-invariant og afviser for svagt match',()=>{
 const config={labels:['prøve A','prøve B'],features:2,temperature:.1}
 const weights=[0,0,1,0,0,1,1,0,0,1]
 const a=classify([50,0],weights,config)
 assert.deepEqual(a,classify([8,0],weights,config))
 assert.equal(a.name,'prøve A')
 assert.equal(confident(a),true)
 assert.equal(confident({...a,match:.02}),false)
 assert.equal(confident(classify([1,1],weights,config)),false)
 assert.equal(classify([0,5],weights,config).name,'prøve B')
})

test('Ekstra klassevægte har korrekt format, og tvetydige områder giver ikke nye navne',async()=>{
 const {secondOpinion}=await import('../public/vision/imagenet.mjs')
 assert.ok(file('worker.mjs').toString().includes(sha('imagenet.bin')))
 assert.throws(()=>secondOpinion(new ArrayBuffer(4)))
 const buf=new ArrayBuffer(1288000)
 assert.equal(secondOpinion(buf)(new Float32Array(1280)),null)
 const bias=new Float32Array(buf,4000,1000)
 bias[937]=30
 assert.equal(secondOpinion(buf)(new Float32Array(1280)).name,'broccoli')
})
test('Adskilte farvefelter giver udsnit inden for fotoet og aldrig et varenavn',async()=>{
 const {regions}=await import('../public/vision/regions.mjs')
 const rgba=new Uint8ClampedArray(4*64*64)
 assert.deepEqual(regions(rgba,64),[])
 for(let y=8;y<22;y++)for(let x=0;x<16;x++){
   rgba[4*(64*y+x)]=220
   rgba[4*(64*y+x+48)+1]=185
 }
 const a=regions(rgba,64)
 assert.equal(a.length,2)
 assert.ok(a.every(b=>b.x>=0&&b.y>=0&&b.x+b.w<=1&&b.y+b.h<=1&&!b.name))
 assert.equal(intersection(...a),0)
})
