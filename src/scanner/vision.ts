import {renderPage,type Page} from './media'
import {normalized,type Finding} from './labels'
export type Box={x:number,y:number,w:number,h:number,name:string,score:number,source?:string}
export type Hit=Box&{page:number}
export type Evidence={pictures:string[],hits:Hit[],ms:number,cached:number,mode:Mode,warning?:string}
export type Mode='shelf'|'close'
type Output={boxes:Box[],ms:number,error?:string}
let engine:Worker|undefined,idle=0
let serial=0
const recent=new Map<string,Box[]>()
const problem='Billedgenkendelsen kunne ikke starte. Genåbn appen med internet for at hente modellen, eller brug etiketter og manuel tilføjelse.'
function shutdown(){
 clearTimeout(idle)
 engine?.terminate()
 engine=undefined
}
export function clearVision(){recent.clear();shutdown()}
function ensure(){
 if(!globalThis.createImageBitmap||!globalThis.OffscreenCanvas||!globalThis.crypto?.subtle||!globalThis.Worker)throw Error('Brug en opdateret udgave af Edge eller Chrome på en sikker forbindelse, eller fortsæt manuelt.')
 return engine??=new Worker(new URL('vision/worker.mjs',new URL(import.meta.env.BASE_URL,document.baseURI)),{type:'module',name:'Mit Køkken · råvarer'})
}
function classify(bitmap:ImageBitmap,mode:Mode,signal:AbortSignal):Promise<Box[]>{
 return new Promise((ok,fail)=>{
   const w=ensure(),id=++serial
   clearTimeout(idle)
   const cancel=()=>{
     clean();shutdown()
     fail(signal.aborted?signal.reason:Error(problem))
   }
   const timeout=window.setTimeout(cancel,120000)
   function clean(){
     clearTimeout(timeout)
     signal.removeEventListener('abort',cancel)
     w.onmessage=null;w.onerror=null;w.onmessageerror=null
   }
   signal.addEventListener('abort',cancel,{once:true})
   w.onerror=w.onmessageerror=cancel
   w.onmessage=e=>{
     if(e.data?.id!==id)return
     const {boxes,error}=e.data as Output
     if(error||!Array.isArray(boxes))return cancel()
     clean()
     idle=window.setTimeout(shutdown,75000)
     ok(boxes)
   }
   try{w.postMessage({id,mode,bitmap},[bitmap])}catch{bitmap.close();cancel()}
 })
}
export async function inspect(pages:Page[],mode:Mode,progress:(msg:string)=>void,signal:AbortSignal):Promise<Evidence>{
 const start=performance.now(),pictures:string[]=[],hits:Hit[]=[]
 let cached=0
 for(const [index,p] of pages.entries()){
   signal.throwIfAborted()
   progress('Finder råvarer · foto '+(index+1)+' af '+pages.length)
   // Render the visible crop and rotation only. No image is sent to any server.
   const canvas=await renderPage(p,1200,!Object.values(p.crop).some(Boolean))
   try{
     signal.throwIfAborted()
     const preview=canvas.toDataURL('image/jpeg',.88)
     pictures.push(preview)
     const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(preview))
     const key=mode+':'+Array.from(new Uint8Array(digest)).join('.')
     let boxes=recent.get(key)
     if(!boxes){
       const bitmap=await createImageBitmap(canvas)
       if(signal.aborted){bitmap.close();signal.throwIfAborted()}
       boxes=await classify(bitmap,mode,signal)
       if(recent.size>=12)recent.delete(recent.keys().next().value!)
       recent.set(key,boxes)
     }else cached++
     for(const box of boxes)hits.push({...box,page:index})
   }finally{canvas.width=canvas.height=1}
 }
 return {pictures,hits,mode,cached,ms:Math.round(performance.now()-start)}
}
export function combine(hits:Hit[],read:Finding[]){
 const rows=new Map<string,Finding&{hits:Hit[]}>()
 for(const f of read)rows.set(normalized(f.name),{...f,hits:[],sources:[...f.sources]})
 for(const hit of hits){
   const key=normalized(hit.name)
   const row=rows.get(key)||{name:hit.name,unit:'',pack:null,raw:[],sources:[] as number[],hits:[] as Hit[]}
   if(!row.sources.includes(hit.page+1))row.sources.push(hit.page+1)
   row.hits.push(hit)
   rows.set(key,row)
 }
 for(const r of rows.values())r.hits.sort((a,b)=>b.score-a.score)
 return [...rows.values()].sort((a,b)=>Number(!!b.raw.length)-Number(!!a.raw.length)||(b.hits[0]?.score||0)-(a.hits[0]?.score||0))
}
