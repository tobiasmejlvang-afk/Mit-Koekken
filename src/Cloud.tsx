import {createContext,useCallback,useEffect,useRef,useState,useContext,type ReactNode} from 'react'
import {cloud,accessKey,pairing,cloudRequest} from './api'
import {Box,B,Modal,useKitchen,stamp} from './ui'
import {download,validate} from './store'
import type {Data} from './types'

type Head={revision:number,parts:number}
type Position={revision:number,local:number,time:number}
type Conflict={head:Head,data:Data}
const posKey=accessKey+':last'
function position():Position{try{return JSON.parse(localStorage.getItem(posKey)||'null')||{revision:0,local:0,time:0}}catch{return {revision:0,local:0,time:0}}}
async function secret(code:string){
 const key=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('kitchen-encryption-v1:'+code))
 return crypto.subtle.importKey('raw',key,{name:'AES-GCM'},false,['encrypt','decrypt'])
}
const bytes=(s:string)=>Uint8Array.from(atob(s),x=>x.charCodeAt(0))
function base64(buf:Uint8Array){let out='';for(let i=0;i<buf.length;i+=16000)out+=String.fromCharCode(...buf.subarray(i,i+16000));return btoa(out)}
async function request(code:string,path:string,body?:object){
 const r=await cloudRequest(path,code,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})
 if(r.status===409)throw Error('En anden enhed har gemt. Sammenlign igen før synkronisering.')
 if(r.status===401||r.status===403)throw Error('Køkkenkoden blev afvist. Kontrollér koden og prøv igen.')
 if(!r.ok)throw Error('Serveren svarer ikke som forventet. Dine lokale data er bevaret.')
 return r
}
async function head(code:string):Promise<Head>{
 const h=await (await request(code,'head')).json()
 if(!Number.isSafeInteger(h.revision)||h.revision<0||!Number.isInteger(h.parts)||h.parts<0||h.parts>128||!!h.revision!==!!h.parts)throw Error('Ugyldig skyversion.')
 return h
}
async function upload(data:Data,code:string,base:number){
 validate(data)
 const iv=crypto.getRandomValues(new Uint8Array(12))
 const json=new Blob([JSON.stringify(data)])
 const compressed=await new Response(json.stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()
 const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv},await secret(code),compressed)
 const all=new Uint8Array(ciphertext.byteLength+12);all.set(iv);all.set(new Uint8Array(ciphertext),12)
 const size=1024*1024,parts=Math.ceil(all.length/size),upload=crypto.randomUUID()
 if(parts>128)throw Error('Kopien er større end 128 MB komprimeret. Eksportér til fil.')
 for(let index=0;index<parts;index++){
 if(pairing()!==code)throw Error('Synkronisering afbrudt.')
 await request(code,'put',{base,upload,index,payload:base64(all.subarray(index*size,(index+1)*size))})
 }
 if(pairing()!==code)throw Error('Synkronisering afbrudt.')
 const ack=await (await request(code,'commit',{base,upload,parts})).json()
 if(ack.revision!==base+1)throw Error('Serveren bekræftede ikke kopien.')
 return ack.revision as number
}
async function retrieve(code:string,h:Head){
 const parts=[]
 for(let i=0;i<h.parts;i++){
 const r=await request(code,'part?revision='+h.revision+'&index='+i)
 parts.push(bytes(await r.text()))
 }
 try{
 const buf=await new Blob(parts).arrayBuffer()
 const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:buf.slice(0,12)},await secret(code),buf.slice(12))
 const stream=new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))
 return validate(await new Response(stream).json())
 }catch{throw Error('Kunne ikke åbne eller kontrollere skyens kopi. Den lokale kopi er uændret.')}
}
type CloudState={active:boolean,busy:boolean,last:number,message:string,conflict?:Conflict,trigger:(code?:string,action?:'up'|'down')=>void,stop:()=>void}
const CloudStateContext=createContext<CloudState>(null!)
export function Cloud({children,disabled}:{children:ReactNode,disabled:boolean}){
 const {d,put,go,page}=useKitchen()
 const [active,enable]=useState(!!cloud&&!!pairing()),[busy,wait]=useState(false),[last,mark]=useState(()=>position().time),[message,say]=useState(''),[conflict,compare]=useState<Conflict>()
 const latest=useRef(d),guard=useRef(false),problem=useRef(disabled)
 latest.current=d;problem.current=disabled
 const trigger=useCallback(async(fresh?:string,action?:'up'|'down')=>{
 if(guard.current||!cloud||(!action&&conflict&&!fresh))return
 const code=fresh?.trim()||pairing()
 if(!/^MK-[0-9a-f]{64}$/.test(code)){say('Brug hele køkkenkoden fra din private fil.');return}
 if(!navigator.onLine){say('Offline · Afventer forbindelse');return}
 if(problem.current){say('Afventer lokal lagring');return}
 guard.current=true;wait(true)
 try{
 const h=await head(code)
 if(fresh){localStorage.setItem(accessKey,code);localStorage.removeItem(posKey);enable(true)}
 if(pairing()!==code)return
 const prev=position(),data=latest.current
 const changed=prev.local!==data.updated
 const remote=h.revision!==prev.revision
 const empty=!data.recipes.length&&!data.stock.length&&!data.drafts.length&&!data.manual.length&&!data.meals.length&&!data.updated
 function done(revision:number,local:number){
 if(pairing()!==code)return
 const time=Date.now();localStorage.setItem(posKey,JSON.stringify({revision,local,time}));mark(time);say('Synkroniseret');compare(undefined)
 }
 if(h.revision===0&&prev.revision>0)throw Error('Skyens kopi er nulstillet. Afbryd forbindelsen og kontrollér koden.')
 if(action&&conflict?.head.revision!==h.revision){compare(undefined);throw Error('Skyen er ændret igen. Hent seneste udgave.')}
 if(h.revision>0&&(remote||action)){
 const other=conflict?.head.revision===h.revision?conflict.data:await retrieve(code,h)
 if(pairing()!==code||latest.current!==data||problem.current)return
 if(changed&&!empty&&!action){
 const {updated:a,...x}=data,{updated:b,...y}=other
 if(JSON.stringify(x)===JSON.stringify(y)){done(h.revision,data.updated);return}
 compare({head:h,data:other});say('Begge enheder har ændringer');return
 }
 if(action==='up'){
 if(!await put({},'','Før synkronisering',other))throw Error('Kunne ikke gemme den fravalgte kopi.')
 const n=await upload(data,code,h.revision);done(n,data.updated);return
 }
 if(!action&&data.cook&&data.cook.id!==other.cook?.id){compare({head:h,data:other});say('Tjek din aktive madlavning');return}
 const ok=await put({...other,cook:other.cook},'','Før synkronisering')
 if(ok)done(h.revision,Math.max(data.updated+1,latest.current.updated))
 }else if(changed||!h.revision&&!empty){
 const n=await upload(data,code,h.revision)
 done(n,data.updated)
 }else if(fresh||!prev.time||action||message!=='Synkroniseret')done(h.revision,data.updated)
 }catch(e){say(e instanceof TypeError?'Ingen kontakt til skyen. Prøver igen, når der er forbindelse.':(e as Error).message)}
 finally{guard.current=false;wait(false)}
 },[conflict,message])
 const action=useRef(trigger);action.current=trigger
 useEffect(()=>{
 if(!active)return
 const sync=()=>{if(!document.hidden)action.current()}
 const interval=setInterval(sync,35000)
 window.addEventListener('online',sync);document.addEventListener('visibilitychange',sync)
 return ()=>{clearInterval(interval);window.removeEventListener('online',sync);document.removeEventListener('visibilitychange',sync)}
 },[active])
 useEffect(()=>{if(!active||disabled||conflict)return;const id=setTimeout(()=>action.current(),1600);return()=>clearTimeout(id)},[active,d.updated,disabled,conflict])
 function stop(){localStorage.removeItem(accessKey);localStorage.removeItem(posKey);enable(false);compare(undefined);say('Forbindelsen er afbrudt. Dine data ligger stadig her.');mark(0)}
 return <CloudStateContext.Provider value={{active,busy,last,message,conflict,trigger,stop}}>
 {active&&conflict&&page!=='connection'&&<div className="callout warn between cloudBanner" role="alert">To kopier har ændringer. Automatisk synkronisering er sat på pause.<B on={()=>go('connection')}>Sammenlign</B></div>}{children}</CloudStateContext.Provider>
}
export function CloudStatus(){
 const c=useContext(CloudStateContext)
 if(!c?.active)return null
 return <button className="textlink" onClick={()=>location.hash='connection'}><span className="pill">{c.busy?'Synkroniserer …':c.message==='Synkroniseret'?'Synkroniseret · '+stamp(c.last):c.message||'Forbinder …'}</span></button>
}
export function CloudPanel({differences}:{differences:(d:Data)=>ReactNode}){
 const c=useContext(CloudStateContext),[key,type]=useState(''),[show,open]=useState(false)
 if(!cloud)return <Box title="Automatisk synkronisering"><p>Supabase er endnu ikke forbundet med denne udgave. Du kan flytte en komplet kopi via Data og backup.</p><B to="backup" icon="download">Data og backup</B></Box>
 return <Box title="Automatisk synkronisering" tools={<span className="pill">{c.active?'Forbundet':'Lokal lagring'}</span>}><div className="stack">
 {c.active?<><p>Ændringer sendes krypteret til dit private køkken. Åbn appen på begge enheder for at hente nye ændringer.</p><small>Seneste synkronisering · {c.last?stamp(c.last):'Afventer'}</small>
 <div className="row"><B icon="refresh-cw" disabled={c.busy} on={()=>c.trigger()}>{c.busy?'Synkroniserer …':'Synkronisér nu'}</B><B c="bare" disabled={c.busy} on={c.stop}>Afbryd på enheden</B></div></>:<>
 <p>Indtast samme private køkkenkode på din pc, tablet og mobil. Dit indhold, også kladder og originalbilleder, synkroniseres via Supabase.</p>
 <label>Køkkenkode<input autoComplete="off" type="password" placeholder="MK-…" value={key} onChange={e=>type(e.target.value.trim())}/></label>
 <small>Koden gemmes i denne browser. Brug kun en enhed, du selv har adgang til. Alle med koden kan læse og ændre dine data.</small>
 <B c="primary" icon="cloud" disabled={!key||c.busy} on={()=>{c.trigger(key);type('')}}>Slå automatisk synkronisering til</B></>}
 {c.message&&<p role="status">{c.message}</p>}
 {c.conflict&&<div className="callout warn stack"><p>Ingen af kopierne er overskrevet. Vælg den samlede kopi, der skal gælde. Den anden gemmes i lokal historik.</p>{differences(c.conflict.data)}
 <B disabled={c.busy} on={()=>c.trigger(undefined,'down')}>Brug skyens kopi</B>
 <B disabled={c.busy} on={()=>c.trigger(undefined,'up')}>Brug denne enheds kopi</B>
 <B on={()=>download(c.conflict!.data)}>Hent skyens kopi til fil</B></div>}
 </div></Box>
}

