import {renderPage,type Page} from './media'
import type {Location} from './recipeScan'
export const methods=[
 ['htr-pagep','Hel side · Pleias','35 MB'],
 ['htr-page6','Hel side · PP-OCRv6','21 MB'],
 ['htr-ink','Blæk og skygge · PP-OCRv5','8 MB'],
 ['htr-latin5','Latin · PP-OCRv5','8 MB'],
 ['htr-small6','Linjer · PP-OCRv6','21 MB'],
 ['htr-pleias','Linjer · Pleias','35 MB'],
 ['htr-trocr','TrOCR · engelsk håndskrift','63 MB']
] as const
type Mark={text:string,box:{x:number,y:number,w:number,h:number},flag?:string}
type Sheet={marks:Mark[],raw:Mark[],notes:string[]}
const recent=new WeakMap<Page,Map<string,Sheet>>()
function one(worker:Worker,input:string,variant:string,signal:AbortSignal,status:(msg:string)=>void){
 return new Promise<Sheet>((ok,fail)=>{
   const stop=()=>done(()=>fail(signal.reason))
   const timer=setTimeout(()=>done(()=>fail(Error('Aflæsningen tog for lang tid. Prøv et mindre udsnit.'))),240000)
   function done(complete:()=>void){
     clearTimeout(timer)
     signal.removeEventListener('abort',stop)
     worker.onmessage=worker.onerror=worker.onmessageerror=null
     complete()
   }
   signal.addEventListener('abort',stop,{once:true})
   worker.onmessage=({data})=>{
     if(data.progress){status(data.progress);return}
     if(!data.result)return done(()=>fail(Error('Aflæsningen mislykkedes. Åbn appen med internet første gang, eller vælg en anden model.')))
     done(()=>ok(data.result))
   }
   worker.onerror=worker.onmessageerror=()=>done(()=>fail(Error('Håndskriftsmodellen kan ikke starte. Prøv en mindre model.')))
   worker.postMessage({input,mode:'page',variant})
 })
}
export async function handwritten(pages:Page[],variant:string,status:(msg:string)=>void,signal:AbortSignal){
 const method=methods.find(([v])=>v===variant)
 if(!method||!pages.length)throw Error('Vælg en side og en model.')
 const script=['htr-pleias','htr-pagep','htr-trocr'].includes(variant)?'reader':'paddle'
 let worker:Worker|undefined
 const first:string[]=[],lines:string[]=[],doubt:string[]=[],locations:Location[]=[]
 const notes=['Kontrollér alle mængder, tider og grader mod originalen. Håndskrift kan give forkerte tal eller mangle linjer.']
 try{
   for(const [page,p] of pages.entries()){
     signal.throwIfAborted()
     const update=(s:string)=>status('Side '+(page+1)+' af '+pages.length+' · '+s)
     const cached=recent.get(p)||new Map<string,Sheet>()
     let result=cached.get(variant)
     if(!result){
       update('Åbner '+method[1]+' …')
       const canvas=await renderPage(p,2600)
       const image=canvas.toDataURL('image/png')
       canvas.width=canvas.height=1
       signal.throwIfAborted()
       worker??=new Worker(new URL('vision/'+script+'.mjs',new URL(import.meta.env.BASE_URL,document.baseURI)),{type:'module'})
       result=await one(worker,image,variant,signal,update)
       signal.throwIfAborted()
       cached.set(variant,result);recent.set(p,cached)
     }
     if(!result.marks.length){notes.push('Side '+(page+1)+' gav ingen tekst. Prøv et tydeligere foto.');continue}
     if(lines.length){first.push('');lines.push('');locations.push({page})}
     for(const [i,m] of result.marks.entries()){
       first.push(result.raw[i]?.text||m.text)
       lines.push(m.text)
       if(m.flag||/\d|[¼½¾⅓⅔°]/.test(m.text))doubt.push(m.text)
       locations.push({page,box:{...m.box,text:m.text}})
     }
   }
 }finally{worker?.terminate()}
 if(!lines.length)throw Error('Ingen tydelige linjer fundet. Prøv mere lys, et tættere udsnit eller en anden model.')
 return {original:first.join('\n'),current:lines.join('\n'),doubt,source:'Håndskrift · '+method[1],details:{notes,locations}}
}
