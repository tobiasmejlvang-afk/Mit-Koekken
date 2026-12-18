// SPDX-License-Identifier: AGPL-3.0-only
import * as ort from './ort.wasm.min.mjs'
import {classify,pictureStats,usable,confident} from './classifier.mjs'
import {regions} from './regions.mjs'
import {secondOpinion} from './imagenet.mjs'
import {params} from './params.mjs'
import {decode,geometry,intersection} from './detector.mjs'
ort.env.wasm.numThreads=1
ort.env.wasm.wasmPaths=new URL('./',import.meta.url).href
ort.env.logLevel='error'
const options={executionProviders:['wasm'],graphOptimizationLevel:'all'}
let cached,mobile,head,extra
async function binary(path,sha){
 const res=await fetch(new URL(path,import.meta.url))
 if(!res.ok)throw Error('Model kan ikke hentes')
 const raw=await res.arrayBuffer()
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)),x=>x.toString(16).padStart(2,'0')).join('')
 if(digest!==sha)throw Error('Modelkontrol mislykkedes')
 return raw
}
async function model(path,sha){
 return ort.InferenceSession.create(await binary(path,sha),options)
}
function pixels(rgb,size,normalize=false){
 const n=size*size,out=new Float32Array(3*n)
 for(let i=0;i<n;i++){
  out[i]=rgb[4*i]/255
  out[n+i]=rgb[4*i+1]/255
  out[2*n+i]=rgb[4*i+2]/255
 }
 if(normalize)for(let i=0;i<n;i++){
   out[i]=(out[i]-.485)/.229
   out[n+i]=(out[n+i]-.456)/.224
   out[2*n+i]=(out[2*n+i]-.406)/.225
 }
 return new ort.Tensor('float32',out,[1,3,size,size])
}
async function run(session,tensor){
 const preds=await session.run({[session.inputNames[0]]:tensor})
 tensor.dispose()
 return preds[session.outputNames[0]]
}
const size=384
const whole={x:0,y:0,w:1,h:1}
const canvas=side=>new OffscreenCanvas(side,side).getContext('2d',{willReadFrequently:true})
const ctx=canvas(size),patch=canvas(224)
ctx.imageSmoothingQuality=patch.imageSmoothingQuality='high'

async function locate(img){
 const view=geometry(img.width,img.height,size)
 ctx.fillStyle='#727272';ctx.fillRect(0,0,size,size)
 ctx.drawImage(img,view.left,view.top,view.width,view.height)
 const yolo=await (cached??=model('fridge.onnx','ec16c902fd19859d7e08e8eb8819666012c259c07ec5e21f1653afeb019aaa51'))
 const out=await run(yolo,pixels(ctx.getImageData(0,0,size,size).data,size))
 try{return decode(out.data,out.dims,view,.23)}finally{out.dispose()}
}

async function identify(img,area,vote){
 const {width:w,height:h}=img
 patch.drawImage(img,area.x*w,area.y*h,area.w*w,area.h*h,0,0,224,224)
 const rgb=patch.getImageData(0,0,224,224).data
 const stats=pictureStats(rgb)
 if(!usable(stats))return null
 const [net,weights]=await Promise.all([
   mobile??=model('mobile.onnx',params.model),
   head??=binary('produce.bin',params.sha).then(b=>new Float32Array(b))
 ])
 const out=await run(net,pixels(rgb,224,true))
 try{return {...area,...classify(out.data,weights,params),aux:vote?.(out.data),source:'mobile'}}
 finally{out.dispose()}
}

function expanded(box){
 const pad=.19*Math.max(box.w,box.h)
 const x=Math.max(0,box.x-pad),y=Math.max(0,box.y-pad)
 return {x,y,w:Math.min(1,box.x+box.w+pad)-x,h:Math.min(1,box.y+box.h+pad)-y}
}

function readCrop(p){
 if(!p)return null
 const citrus=['grapefrugt','appelsin','citron','lime','mandarin']
 if(p.aux?.name===p.name&&p.aux.score>=.15&&p.score>=.36&&p.match>=.23)return p
 if(p.aux?.score>=.52&&(p.match<.28||p.score<.76||p.aux.name===p.name||(citrus.includes(p.aux.name)&&citrus.includes(p.name)))){
   return {...p,name:p.aux.name,score:p.aux.score,source:'imagenet'}
 }
 if(p.score>=.7&&p.match>=.3)return p
 return null
}

async function detect(img,mode){
 const scene=await identify(img,whole)
 if(!scene)return []
 if(mode==='close'&&confident(scene))return [scene]
 const detected=await locate(img)
 if(mode==='close'){
   const hit=detected.find(b=>b.score>=.78&&(!params.labels.includes(b.name)||b.name===scene.name))
   return hit?[hit]:[]
 }
 const areas=regions(patch.getImageData(0,0,224,224).data)
 const strong=detected.filter(d=>d.score>=.42)
 if(scene.score>.97&&scene.match>=.35&&strong.every(b=>b.name===scene.name)){
   return [strong[0]||scene]
 }
 const vote=await (extra??=binary('imagenet.bin','522d3a72e125120becf48a26f3d6562b1a4b2bf8242608bd3e70d40bf9f65f11').then(secondOpinion))
 const hits=[],reviewed=new Set()
 let budget=9
 function keep(hit){
   if(!hit||hits.some(h=>h.name===hit.name||intersection(h,hit)>.5))return
   hits.push(hit)
 }
 for(const b of detected){
   if(reviewed.has(b.name))continue
   reviewed.add(b.name)
   if(reviewed.size>4)break
   budget--
   const detail=await identify(img,expanded(b),vote)
   const check=readCrop(detail)
   if(check)keep({...b,name:check.name,score:check.score,source:'both'})
   else if(b.score>=.66||(b.score>=.35&&detail?.name===b.name))keep(b)
 }
 // Check compact, separated food regions instead of treating mixed shelves as a single object.
 for(const a of areas){
   if(hits.some(h=>intersection(h,a)>.45))continue
   if(!budget--)break
   keep(readCrop(await identify(img,a,vote)))
 }
 if(confident(scene)&&!hits.length&&scene.match>=.25)keep(scene)
 return hits.sort((a,b)=>b.score-a.score)
}

self.onmessage=async({data:{id,bitmap,mode}})=>{
 try{
   const start=performance.now()
   const boxes=await detect(bitmap,mode)
   self.postMessage({id,boxes:boxes.map(({x,y,w,h,score,name,source})=>({x,y,w,h,score,name,source})),ms:Math.round(performance.now()-start)})
 }catch(e){self.postMessage({id,error:String(e.message).slice(0,160)})}
 finally{bitmap.close()}
}

