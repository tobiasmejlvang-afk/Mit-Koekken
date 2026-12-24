// SPDX-License-Identifier: AGPL-3.0-only
import * as ort from './ort.wasm.min.mjs'
import {geometry} from './detector.mjs'
import {decodeFast,decide} from './fast-core.mjs'
ort.env.wasm.numThreads=1
ort.env.wasm.wasmPaths=new URL('./',import.meta.url).href
ort.env.logLevel='error'
const sha={'liste.txt':'7803dad30ea326a574ef6b7ac696364d42a3cf0332afd0438e6dba1293ab54ec','hurtig.onnx':'2c12d246ccff774cda8292d05dc34ab149053e79e516e91575b91ae8991d1416'}
async function load(file){
 const r=await fetch(new URL(file,import.meta.url),{credentials:'omit',redirect:'error'})
 if(!r.ok)throw Error('Den lokale model mangler. Reparér offlinefilerne.')
 const b=await r.arrayBuffer()
 const hex=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('')
 if(hex!==sha[file])throw Error('Fejl i modelfilen. Reparér offlinefilerne.')
 return b
}
let model,labels
async function start(){
 labels=new TextDecoder().decode(await load('liste.txt')).trim().split('\n').map(l=>l.split('=')[0])
 model=await ort.InferenceSession.create(await load('hurtig.onnx'),{executionProviders:['wasm'],graphOptimizationLevel:'all'})
}
async function scan(im,view){
 const side=640,n=side*side
 const c=new OffscreenCanvas(side,side).getContext('2d',{willReadFrequently:true})
 c.imageSmoothingQuality='high'
 const w=im.width*view.w,h=im.height*view.h
 const geo=geometry(w,h,side)
 c.fillStyle='#727272';c.fillRect(0,0,side,side)
 c.drawImage(im,im.width*view.x,im.height*view.y,w,h,geo.left,geo.top,geo.width,geo.height)
 const rgb=c.getImageData(0,0,side,side).data
 const data=new Float32Array(3*n)
 let lo=255,hi=0
 for(let i=0;i<n;i++){
   const l=(rgb[4*i]+2*rgb[4*i+1]+rgb[4*i+2])/4
   lo=Math.min(lo,l);hi=Math.max(hi,l)
   for(let j=0;j<3;j++)data[i+j*n]=rgb[4*i+j]/255
 }
 if(hi-lo<12)return []
 let out
 const image=new ort.Tensor('float32',data,[1,3,side,side])
 try{
  out=await model.run({images:image})
  return decodeFast(out.boxes.data,out.scores.data,labels,geo,rgb,view)
 }finally{
  image.dispose()
  for(const tensor of Object.values(out||{}))tensor.dispose()
 }
}
self.onmessage=async({data:{id,bitmap,kind}})=>{
 try{
  const t=performance.now(),cold=!model
  if(cold)await start()
  const ready=performance.now(),groups=[],views=[{x:0,y:0,w:1,h:1}]
  if(kind==='zoom')for(const y of [0,.38])for(const x of [0,.38])views.push({x,y,w:.62,h:.62})
  for(const view of views){
   self.postMessage({id,progress:'Ser efter varer · '+(groups.length+1)+' af '+views.length})
   groups.push(await scan(bitmap,view))
  }
  self.postMessage({id,...decide(groups),startMs:cold?ready-t:0,modelMs:performance.now()-ready})
 }catch(e){self.postMessage({id,error:String(e.message||e).slice(0,200)})}
 finally{bitmap.close()}
}
