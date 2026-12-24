import {layout} from './papir.mjs'
import {liftInk,inkBands} from './ink.mjs'
import * as ort from './ort.wasm.min.mjs'
import {segment} from './segment.mjs'
ort.env.wasm.numThreads=1
ort.env.wasm.wasmPaths=new URL('./',import.meta.url).href
ort.env.logLevel='error'
const sha={
 'latin5.onnx':'7888113072263cb471b93f66dd5e2ad70548dc526fa1ace760d0d973dd121498',
 'latin5.json':'83e8ad2da35f8895967a3dbffe8623d6da493b46c67b4edb5957b687b14cbdfa',
 'small6.onnx':'5435fd747c9e0efe15a96d0b378d5bd157e9492ed8fd80edf08f30d02fa24634',
 'small6.json':'b50d01361bea9087ccb896a6381c1a8334e2af14ae0f1036571bd06cdc3832bf',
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

// Dæmp lyse papirlinjer kun hvis begge akser har mindst tre gennemgående striber.
// Inputtet er en arbejdskopi, koordinater og originalfil ændres ikke.
function removeGrid(ctx){
  const {width:w,height:h}=ctx.canvas
  const img=ctx.getImageData(0,0,w,h),p=img.data
  const cols=new Uint32Array(w),rows=new Uint32Array(h),grey=new Uint8Array(w*h)
  let ink=0
  for(let i=0;i<grey.length;i++){
    const g=grey[i]=(77*p[4*i]+150*p[4*i+1]+29*p[4*i+2])>>8
    if(g<140)ink++
    else if(g<232){cols[i%w]++;rows[Math.floor(i/w)]++}
  }
  function rules(values,span){
    let n=0,last=-3
    for(let i=0;i<values.length;i++)if(values[i]>span*.70){
      if(i-last>2)n++
      last=i
    }
    return n
  }
  if(ink<12||ink>grey.length*.35||rules(cols,h)<3||rules(rows,w)<3)return false
  for(let i=0;i<grey.length;i++){
    if(grey[i]<140)continue
    const x=i%w,y=Math.floor(i/w)
    if(cols[x]>h*.70||rows[y]>w*.70)p[4*i]=p[4*i+1]=p[4*i+2]=255
  }
  ctx.putImageData(img,0,0)
  return true
}
const sources={'htr-page6':'Hel side · Small','htr-ink':'Blæk og skygge','htr-latin5':'PP-OCRv5 Latin','htr-small6':'PP-OCRv6 Small'}
async function paddle(id){
  const chars=await json(id+'.json')
  const session=await model(id+'.onnx')
  return async (image,r)=>{
    // RecResizeImg. BGR, kanal først, [-1,1], højre side nuludfyldt.
    const expected=Math.ceil(48*r.w/r.h)
    const w=Math.min(3200,Math.max(1,expected)),W=Math.max(320,Math.ceil(w/8)*8)
    const rgb=resized(image,r,w,48),a=new Float32Array(W*48*3)
    for(let y=0;y<48;y++)for(let x=0;x<w;x++){
      const i=4*(y*w+x)
      for(let c=0;c<3;c++)a[(c*48+y)*W+x]=rgb[i+2-c]/127.5-1
    }
    const input=new ort.Tensor('float32',a,[1,3,48,W])
    let output
    try{
      output=(await session.run({x:input})).fetch_name_0
      if(output?.dims.length!==3||output.dims[2]!==chars.length)throw Error('Modellens tegnliste passer ikke til dens svar.')
      // CTCLabelDecode. Gentagelser uden mellemliggende blanke kollapses.
      let text='',prev=0,sum=0,n=0
      const doubts=[]
      for(let t=0;t<output.dims[1];t++){
        const offset=t*chars.length
        const k=best(output.data,offset,chars.length)
        if(k&&k!==prev){
          const c=chars[k],score=output.data[offset+k]
          // Et stærkt alternativ til et tal vises som tvivl. Valget ændres aldrig.
          if(score<.95&&doubts.length<3){
            let next=0
            for(let j=1;j<chars.length;j++)if(j!==k&&(!next||output.data[offset+j]>output.data[offset+next]))next=j
            if(next&&output.data[offset+next]>=.05&&/[0-9¼½¾]/u.test(c+chars[next])){
              doubts.push('«'+c+'» eller «'+chars[next]+'»')
            }
          }
          text+=c;sum+=score;n++
        }
        prev=k
      }
      return {text:text.trim(),confidence:n?sum/n:0,doubts,compressed:expected>3200}
    }finally{output?.dispose();input.dispose()}
  }
}
let active
async function process({input,mode,variant}){
  const source=sources[variant]
  if(!Object.hasOwn(sources,variant) || !/^data:image\/(?:png|webp|jpeg);base64,/.test(input))throw Error('Vælg en lokal billedfil.')
  const cold=!active
  if(cold){
    msg('Kontrollerer og åbner '+source+' på denne enhed …')
    ort.env.wasm.wasmBinary=await read('ort-wasm-simd-threaded.wasm')
    active=await paddle(variant==='htr-page6'?'small6':variant==='htr-ink'?'latin5':variant.slice(4))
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
  const startModel=now(),page=variant==='htr-page6',grid=!page&&variant!=='htr-ink'&&removeGrid(ctx)
  let corrected=false
  if(variant==='htr-ink'){
    const copy=ctx.getImageData(0,0,w,h)
    corrected=liftInk(copy.data,w,h)
    if(corrected)ctx.putImageData(copy,0,0)
  }
  const plan=page?layout(ctx):undefined
  const firstRects=plan?.rects??segment(ctx,mode)
  const rects=corrected&&mode==='page'?inkBands(ctx.getImageData(0,0,w,h).data,w,h,firstRects):firstRects
  if(rects.length>60)throw Error('Over 60 mulige linjer. Vælg et mindre udsnit eller fjern baggrund og tern.')
  const marks=[]
  const notes=[mode==='page'?rects.length+' automatisk fundne linjeudsnit.':'Ét manuelt valgt linjeudsnit.']
  if(plan)notes.push(plan.note)
  if(rects!==firstRects)notes.push('Sammenhængende tekst blev opdelt efter blækkets tæthed. Kontrollér linjeskift og rækkefølge mod billedet.')
  if(corrected)notes.push('Baggrund og skygge er udjævnet lokalt. Tjek tynde streger, brøker og kommaer på originalen.')
  if(grid)notes.push('Lyse tern dæmpet. Kontrollér svage streger og kommaer på originalen.')
  if(!rects.length)notes.push('Ingen tydelig tekst fundet. Prøv et tættere udsnit af én linje.')
  for(const [i,r] of rects.entries()){
    msg(source+' · linje '+(i+1)+' af '+rects.length)
    const {text,confidence,compressed,doubts}=await active(ctx.canvas,r)
    if(compressed)notes.push('Linje '+(i+1)+' blev klemt til 3200 px. Vælg et kortere udsnit.')
    if(!text){notes.push('Ingen aflæsning af linje '+(i+1)+'. Sammenlign med originalen.');continue}
    marks.push({id:'h'+i,text,source,confidence,
      flag:doubts.length?'Tjek tal på billedet. Mulig forveksling af '+doubts.join(', ')+'.':'Eksperimentel aflæsning. Kontrollér især tal, kommaer og enheder.',
      box:r.original??{x:r.x/w,y:r.y/h,w:r.w/w,h:r.h/h}})
  }
  ctx.canvas.width=ctx.canvas.height=1
  return {marks,raw:marks.map(m=>({...m})),notes,cold,workMs:now()-start,modelMs:now()-startModel,method:source+' · ONNX Runtime 1.23.2 · WASM · 1 tråd'}
}
self.onmessage=async e=>{
  try{postMessage({result:await process(e.data)})}
  catch(err){postMessage({error:err instanceof Error?err.message.slice(0,360):'Kunne ikke åbne model eller billede.'})}
}
