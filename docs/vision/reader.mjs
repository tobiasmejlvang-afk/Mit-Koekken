import {danish,flagFor} from './opskrift.mjs'
import {layout} from './papir.mjs'
import * as ort from './ort.wasm.min.mjs'
import {segment} from './segment.mjs'
ort.env.wasm.numThreads=1
ort.env.wasm.wasmPaths=new URL('./',import.meta.url).href
ort.env.logLevel='error'
const sha={
 'rec_hw_latin.onnx':'aac8821e08f16c465e492ca8c74e2a19ef1a99d6713c1f4f8fe90b3303aeb87f',
 'vocabs.json':'1b827be666595c2f5e573a30416eeaa1facf54aea063f7fc53ce829c3334fe18',
 'encoder_model_quantized.onnx':'2f29edbd925f8a49c9c7d1349895f960cf09d2efdc76fe23f957048d476e0d03',
 'decoder_model_quantized.onnx':'40166e4f975b3cecd24bb422db80eb06912777c8e8a56ab44f6bd771ec5df553',
 'tokenizer.json':'68bcb5468c854362a615f3d2ff6a5e4091a85f4c8198993ed9a30afe0b143737',
 'ort-wasm-simd-threaded.wasm':'45eaee27761ad883742a8d4b8fce1538d60ce43b51adf1726fafccc59b8c1a15'
}
const msg=progress=>postMessage({progress}), now=()=>performance.now()
async function read(name){
  const res=await fetch(new URL(name,import.meta.url),{redirect:'error',credentials:'omit'})
  if(!res.ok)throw Error('Modelfilen '+name+' mangler. Kontrollér den lokale installation.')
  const data=await res.arrayBuffer()
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),b=>b.toString(16).padStart(2,'0')).join('')
  if(hash!==sha[name])throw Error('Kontrolsum stemmer ikke for '+name+'. Hent filen fra din originale ZIP.')
  return new Uint8Array(data)
}
const json=async name=>JSON.parse(new TextDecoder().decode(await read(name)))
const model=async name=>ort.InferenceSession.create(await read(name),{executionProviders:['wasm'],graphOptimizationLevel:'all'})
const canvas=(w,h)=>new OffscreenCanvas(w,h).getContext('2d',{willReadFrequently:true})
function resized(image,rect,w,h){
  const c=canvas(w,h)
  c.imageSmoothingQuality='high'
  c.drawImage(image,rect.x,rect.y,rect.w,rect.h,0,0,w,h)
  const p=c.getImageData(0,0,w,h).data
  c.canvas.width=c.canvas.height=1
  if(rect.invert)for(let i=0;i<p.length;i++)p[i]=255-p[i]
  return p
}
function best(scores,offset,n){
  let j=0
  for(let i=1;i<n;i++)if(scores[offset+i]>scores[offset+j])j=i
  return j
}
// Pleias rec_hw_latin · CTC, tegnindeks 0 og 1 er særlige markører.
async function pleias(){
  const m=await model('rec_hw_latin.onnx')
  const chars=(await json('vocabs.json')).hw_latin
  return async (image,rect)=>{
    const w=Math.min(4096,Math.max(8,Math.round(rect.w*64/rect.h)))
    const W=Math.ceil(w/4)*4
    const p=resized(image,rect,w,64),u=new Float32Array(W*64)
    for(let i=0;i<w*64;i++)u[Math.floor(i/w)*W+i%w]=1-(p[i*4]*.299+p[i*4+1]*.587+p[i*4+2]*.114)/255
    const pix=new ort.Tensor('float32',u,[1,1,64,W])
    const width=new ort.Tensor('int64',BigInt64Array.of(BigInt(w)),[1])
    const {lg,ln}=await m.run({x:pix,w:width},['lg','ln'])
    try{
      const k=lg.dims.at(-1),n=Math.min(Number(ln.data[0]),lg.dims.at(-2))
      if(k!==chars.length+2)throw Error('Pleias bruger en anden tegntabel.')
      const scores=lg.data
      let text='',prev=0;const letters=[]
      for(let t=0;t<n;t++){
        const token=best(scores,t*k,k)
        if(token!==prev&&token>1){
          text+=chars[token-2]
          let second=-1
          for(let j=2;j<k;j++)if(j!==token&&(second===-1||scores[t*k+j]>scores[t*k+second]))second=j
          letters.push({c:chars[token-2],alt:chars[second-2],margin:scores[t*k+token]-scores[t*k+second]})
        }
        prev=token
      }
      return {text:text.trim(),letters}
    }finally{pix.dispose();width.dispose();lg.dispose();ln.dispose()}
  }
}
// Xenova TrOCR Small · greedy uden historik, med samme start/slut og normalisering som modelkortet.
async function trocr(){
  const encoder=await model('encoder_model_quantized.onnx')
  const decoder=await model('decoder_model_quantized.onnx')
  const tokens=(await json('tokenizer.json')).model.vocab.map(t=>t[0])
  return async (image,rect)=>{
    const n=384*384,p=resized(image,rect,384,384),data=new Float32Array(3*n)
    for(let i=0;i<n;i++)for(let c=0;c<3;c++)data[c*n+i]=p[i*4+c]/127.5-1
    const pixels=new ort.Tensor('float32',data,[1,3,384,384])
    const {last_hidden_state:encoded}=await encoder.run({pixel_values:pixels},['last_hidden_state'])
    pixels.dispose()
    const ids=[2n]
    let text='',ended=false
    try{
      for(let i=0;i<20;i++){
        const input=new ort.Tensor('int64',BigInt64Array.from(ids),[1,ids.length])
        const {logits}=await decoder.run({input_ids:input,encoder_hidden_states:encoded},['logits'])
        const k=logits.dims.at(-1)
        const token=best(logits.data,logits.data.length-k,k)
        logits.dispose();input.dispose()
        if(token===2){ended=true;break}
        if(token>2&&token!==64001)text+=token===3?'�':(tokens[token]??'�')
        ids.push(BigInt(token))
      }
    }finally{encoded.dispose()}
    return {text:text.replaceAll('▁',' ').trim(),truncated:!ended}
  }
}
let active
const sources={'htr-pagep':'Hel side · Pleias','htr-trocr':'TrOCR Small','htr-pleias':'Pleias HW Latin'}
async function process({input,mode,variant}){
  const source=sources[variant]
  if(!source || !/^data:image\/(?:png|webp|jpeg);base64,/.test(input))throw Error('Vælg en lokal billedfil.')
  const cold=!active
  if(cold){
    msg('Kontrollerer og åbner '+source+' på denne enhed …')
    ort.env.wasm.wasmBinary=await read('ort-wasm-simd-threaded.wasm')
    active=variant==='htr-pagep'||variant==='htr-pleias'?await pleias():await trocr()
  }
  const start=now()
  const raw=atob(input.slice(input.indexOf(',')+1))
  const bytes=new Uint8Array(raw.length)
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i)
  const bitmap=await createImageBitmap(new Blob([bytes],{type: input.slice(5,input.indexOf(';'))}))
  const ratio=Math.min(1,2700/Math.max(bitmap.width,bitmap.height))
  const w=Math.max(1,Math.round(bitmap.width*ratio)),h=Math.max(1,Math.round(bitmap.height*ratio))
  const ctx=canvas(w,h)
  ctx.fillStyle='white';ctx.fillRect(0,0,w,h);ctx.drawImage(bitmap,0,0,w,h);bitmap.close()
  const startModel=now(),plan=variant==='htr-pagep'?layout(ctx):undefined,rects=plan?.rects??segment(ctx,mode)
  if(rects.length>60)throw Error('Over 60 mulige linjer. Vælg et mindre udsnit eller fjern baggrund og tern.')
  const marks=[],originals=[]
  const notes=[mode==='page'?rects.length+' automatisk fundne linjeudsnit.':'Ét manuelt valgt linjeudsnit.']
  if(plan)notes.push(plan.note)
  if(!rects.length)notes.push('Ingen tydelig tekst fundet.')
  for(const [i,r] of rects.entries()){
    msg(source+' · linje '+(i+1)+' af '+rects.length)
    const line=await active(ctx.canvas,r)
    const {truncated}=line
    const {text,changed}=plan?danish(line.letters):line
    if(truncated)notes.push('Linje '+(i+1)+' nåede grænsen på 20 tekstdele.')
    if(!text)continue
    marks.push({id:'h'+i,text,source,flag:plan?flagFor(text,changed):truncated?'Muligvis afkortet. Sammenlign med originalen.':'Eksperimentel håndskrift. Modellen kan opfinde tekst. Kontrollér hele linjen.',
      box:r.original??{x:r.x/w,y:r.y/h,w:r.w/w,h:r.h/h}})
    originals.push({...marks.at(-1),text:line.text,flag:plan?flagFor(line.text,false):marks.at(-1).flag})
  }
  ctx.canvas.width=ctx.canvas.height=1
  return {marks,raw:originals,notes,cold,workMs:now()-start,modelMs:now()-startModel,method:source+' · ONNX Runtime 1.23.2 · WASM · 1 tråd'}
}
self.onmessage=async e=>{
  try{postMessage({result:await process(e.data)})}
  catch(err){postMessage({error:err instanceof Error?err.message.slice(0,360):'Kunne ikke åbne model eller billede.'})}
}
