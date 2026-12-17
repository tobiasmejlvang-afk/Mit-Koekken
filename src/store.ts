import {z} from 'zod'
import type {Data} from './types.ts'
const str=z.string().max(250000),id=z.string().regex(/^[A-Za-z0-9._-]{1,120}$/), n=z.number().nonnegative().finite(),num=n.nullable(),bool=z.boolean()
const image=z.string().max(26000000).regex(/^(?:data:image\/(?:png|webp|jpeg|jpg|gif|avif);base64,[A-Za-z0-9+/]+=*|\/photos\/[a-z]+\.webp)$/)
const photo=z.object({id,original:image,src:image,thumb:image})
const ingredient=z.object({name:str,amount:num,unit:str,note:str,group:str,raw:str,max:n.optional(),fixed:bool.optional(),uncertain:bool.optional(),pack:n.optional(),packUnit:str.optional()})
const recipe=z.object({id,title:str,source:str,sourceText:str,sourceImages:image.array().optional(),servings:n.int().positive().nullable(),minutes:num,prep:num,ingredients:ingredient.array(),steps:z.object({text:str,photos:photo.array(),uncertain:bool.optional()}).array(),notes:str,tags:str.array(),difficulty:str,taste:str,favorite:bool,photos:photo.array(),archived:bool.optional(),collection:str,originalId:id.optional(),demo:bool.optional(),updated:n})
const stock=z.object({id,name:str,amount:num,unit:str,pack:num,place:str,date:str,first:bool,confirmed:bool,updated:n})
const meal=z.object({id,recipeId:id,servings:n.int().positive(),date:str,locked:bool.optional(),done:bool.optional()})
const schema=z.object({
 version:z.literal(1),recipes:recipe.array(),drafts:recipe.array(),stock:stock.array(),meals:meal.array(),
 manual:z.object({id,name:str,checked:bool}).array(),checks:z.record(z.string(),n),consumed:id.array(),collections:str.array(),
 preferences:z.record(str,n),mode:z.record(str,str),theme:str,updated:n,
 cook:z.object({id,recipe,servings:n.int().positive(),step:n.int(),timers:z.object({id,name:str,end:n,left:n.optional(),notified:bool.optional()}).array(),mealId:id.optional(),finishNote:str.optional()}).optional()
})
export function validate(x:unknown):Data {
 const d=schema.parse(x)
 for(const list of [d.recipes,d.drafts,d.stock,d.meals,d.manual]){
  if(new Set(list.map(a=>a.id)).size!==list.length)throw Error('Gentagne id’er')
 }
 if(d.meals.some(m=>!d.recipes.some(r=>r.id===m.recipeId))||d.stock.some(a=>a.confirmed&&a.amount==null)||d.cook&&d.cook.step>=d.cook.recipe.steps.length) throw Error('Ufuldstændig kopi')
 return d
}
export const initial=():Data=>({version:1,recipes:[],drafts:[],stock:[],meals:[],manual:[],checks:{},consumed:[],collections:[],preferences:{},mode:{},theme:'system',updated:0})
let db:IDBDatabase,revision=0
export async function connect(){
 db=await new Promise<IDBDatabase>((ok,fail)=>{
 const req=indexedDB.open('bisses-koekken',1)
 req.onupgradeneeded=()=>dbSetup(req.result)
 req.onsuccess=()=>ok(req.result)
 req.onerror=()=>fail(req.error)
 })
 const d=await read<Data>('main')||initial()
 revision=d.updated
 return d
}
function dbSetup(db:IDBDatabase){db.createObjectStore('kitchen')}
export function read<T>(key:string){
 return new Promise<T|undefined>((ok,fail)=>{
 const req=db.transaction('kitchen').objectStore('kitchen').get(key)
 req.onsuccess=()=>ok(req.result)
 req.onerror=()=>fail(req.error)
 })
}
export type Snap={title:string,time:number,data:Data}
let chain:Promise<unknown>=Promise.resolve()
export function persist(d:Data,reason='',extra?:Data){
 const job=chain.then(()=>new Promise<void>((ok,fail)=>{
 const tx=db.transaction('kitchen','readwrite')
 let conflict=false
 tx.oncomplete=()=>{revision=d.updated;ok()}
 tx.onabort=()=>fail(Error(conflict?'En anden fane har gemt ændringer. Eksportér dine ændringer, og genindlæs siden.':'Kunne ikke gemme. Kontrollér enhedens ledige plads, eller eksportér til fil.'))
 const store=tx.objectStore('kitchen'),req=store.get('main')
 req.onsuccess=()=>{
 const old=req.result as Data|undefined
 if((old?.updated||0)!==revision){conflict=true;tx.abort();return}
 store.put(d,'main')
 if(!old&&!extra)return
 const hist=store.get('history')
 hist.onsuccess=()=>{
 const h:Snap[]=hist.result||[]
 if(extra)h.unshift({title:'Fravalgt fra server',time:Date.now(),data:extra})
 if(old&&(reason||!h.length||Date.now()-h[0].time>900000))h.unshift({title:reason||'Automatisk kopi',time:Date.now(),data:old})
 if(reason||extra||h[0]?.data===old)store.put(h.slice(0,5),'history')
 }
 }
 }))
 chain=job.catch(()=>{})
 return job
}
export function download(d:Data){
 const url=URL.createObjectURL(new Blob([JSON.stringify(d)],{type:'application/json'}))
 const a=document.createElement('a');a.href=url;a.download='Mit-Koekken-'+new Date().toISOString().replaceAll(':','-')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),20000)
}

