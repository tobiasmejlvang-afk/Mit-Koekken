import {createContext,useCallback,useEffect,useRef,useState,useContext,type ReactNode} from 'react'
import {cloud,accessKey,pairing,cloudRequest} from './api'
import {Box,B,useKitchen,stamp} from './ui'
import {download,read,validate} from './store'
import type {Data} from './types'

type Head={revision:number,parts:number}
type Position={revision:number,local:number,time:number}
type Conflict={head:Head,data:Data,session:number}
type Action='up'|'down'|'refresh'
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
type CloudState={active:boolean,busy:boolean,last:number,message:string,conflict?:Conflict,trigger:(code?:string,action?:Action)=>void,stop:()=>void}
const CloudStateContext=createContext<CloudState>(null!)
export function Cloud({children,disabled}:{children:ReactNode,disabled:boolean}){
 const {d,put,go,page}=useKitchen()
 const [active,enable]=useState(!!cloud&&!!pairing()),[busy,wait]=useState(false),[last,mark]=useState(()=>position().time),[message,say]=useState(''),[conflict,compare]=useState<Conflict>()
 const latest=useRef(d),guard=useRef(false),problem=useRef(disabled)
 latest.current=d;problem.current=disabled
 const queued=useRef(false),session=useRef(0),rolledBack=useRef<Data|null>(null)
 const trigger=useCallback(async(fresh?:string,action?:Action)=>{
 if(!cloud||(!action&&conflict&&!fresh))return
 if(guard.current){if(!action&&!fresh)queued.current=true;return}
 const start=session.current, paired=pairing()
 const code=fresh?.trim()||paired
 const choice=action==='up'||action==='down'
 // Bind a decision to the exact snapshot shown when the user clicked,
 // before waiting for a browser lock or for a reply from the server.
 const reviewed=latest.current
 const valid=()=>session.current===start&&pairing()===(fresh?paired:code)
 const changedSinceClick=()=>{
   if(!choice||latest.current===reviewed)return false
   say('Din lokale kopi er ændret. Sammenlign igen, før du vælger.')
   return true
 }
 if(action&&(!conflict||conflict.session!==start))return
 if(!/^MK-[0-9a-f]{64}$/.test(code)){say('Brug hele køkkenkoden fra din private fil.');return}
 if(!navigator.onLine){say('Offline · Afventer forbindelse');return}
 if(problem.current){say('Afventer lokal lagring');return}
 guard.current=true;wait(true)
 const attempt=async()=>{
 if(!valid()||changedSinceClick())return
 const h=await head(code)
 if(!valid()||changedSinceClick())return
 const data=latest.current
 if(problem.current){say('Afventer lokal lagring');return}
 // A background tab can hold an obsolete React snapshot even when localStorage
 // already contains the other tab's latest cloud revision.
 if(((await read<Data>('main'))?.updated??0)!==data.updated){
   say('En anden fane har gemt. Genindlæs denne fane.');return
 }
 if(!valid()||changedSinceClick())return
 if(latest.current!==data||problem.current){if(!action&&!fresh)queued.current=true;else say('Afventer lokal lagring. Prøv igen.');return}
 if(fresh){localStorage.removeItem(posKey);localStorage.setItem(accessKey,code);mark(0);enable(true)}
 const connected=()=>session.current===start&&pairing()===code
 if(pairing()!==code)return
 const prev=position()
 const changed=prev.local!==data.updated
 const remote=h.revision!==prev.revision
 const empty=!data.recipes.length&&!data.stock.length&&!data.drafts.length&&!data.manual.length&&!data.meals.length&&!data.updated
 function done(revision:number,local:number){
 if(!connected())return
 const time=Date.now();localStorage.setItem(posKey,JSON.stringify({revision,local,time}));mark(time);say('Synkroniseret');compare(undefined)
 }
 if(h.revision<prev.revision)throw Error('Skyens kopi er nulstillet. Afbryd forbindelsen og kontrollér koden.')
 // A stale decision must never be applied to a different server revision.
 const stale=!!action&&conflict?.head.revision!==h.revision
 if(action&&!h.revision)throw Error('Skyens kopi er nulstillet. Kontrollér forbindelsen.')
 // IndexedDB may be empty even if the last sync marker survived.
 if(h.revision>0&&(remote||action||(empty&&changed))){
 const other=conflict?.session===start&&conflict.head.revision===h.revision?conflict.data:await retrieve(code,h)
 if(!connected()||changedSinceClick()||latest.current!==data||problem.current)return
 if(stale||action==='refresh'||(changed&&!empty&&!action)){
 if(JSON.stringify({...validate(data),updated:0})===JSON.stringify({...other,updated:0})){done(h.revision,data.updated);return}
 compare({head:h,data:other,session:start})
 say(stale?'Skyen er ændret igen. Sammenlign den nye kopi, før du vælger.':action==='refresh'?'Sammenligningen er opdateret.':'Begge enheder har ændringer');return
 }
 if(action==='up'){
 let stored=data
 if(!await put({},'','Før synkronisering',other,x=>{stored=x}))throw Error('Kunne ikke gemme den fravalgte kopi.')
 if(!connected())return
 const n=await upload(stored,code,h.revision);done(n,stored.updated);return
 }
 if(!action&&data.cook&&data.cook.id!==other.cook?.id){compare({head:h,data:other,session:start});say('Tjek din aktive madlavning');return}
 let stored=0
 const ok=await put({...other,cook:other.cook},'','Før synkronisering',undefined,x=>{stored=x.updated})
 if(ok)done(h.revision,stored)
 else {
   rolledBack.current=data
   say('Kunne ikke gemme kopien på enheden. Kontrollér ledig plads og prøv igen.')
 }
 }else if(!empty&&(changed||!h.revision)){
 const n=await upload(data,code,h.revision)
 done(n,data.updated)
 }else if(fresh||!prev.time||action||message!=='Synkroniseret')done(h.revision,data.updated)
 }
 try{
   if(navigator.locks)await navigator.locks.request(accessKey,attempt)
   else await attempt()
 }catch(e){if(session.current!==start)return;say(e instanceof TypeError?'Ingen kontakt til skyen. Prøver igen, når der er forbindelse.':(e as Error).message)}
 finally{
   guard.current=false;wait(false)
   if(queued.current){queued.current=false;setTimeout(()=>{if(session.current===start&&pairing()===code)actionRef.current()},400)}
 }
 },[conflict,message])
 const actionRef=useRef(trigger);actionRef.current=trigger
 useEffect(()=>{
   function shared(e:StorageEvent){
     if(e.key!==accessKey&&e.key!==posKey&&e.key!==null)return
     if(e.key!==posKey){
       session.current++;queued.current=false;compare(undefined);mark(0);say('')
     }
     if(!pairing()){enable(false);compare(undefined);mark(0);say('');return}
     enable(true)
     if(e.key===accessKey)actionRef.current()
     if(e.key===posKey&&e.newValue){
       const p=position()
       if(p.local!==latest.current.updated)say('En anden fane har gemt. Genindlæs denne fane.')
       else mark(p.time)
     }
   }
   window.addEventListener('storage',shared)
   return ()=>window.removeEventListener('storage',shared)
 },[])
 useEffect(()=>{
 if(!active)return
 const sync=()=>{if(!document.hidden)actionRef.current()}
 const interval=setInterval(sync,35000)
 window.addEventListener('online',sync);document.addEventListener('visibilitychange',sync)
 return ()=>{clearInterval(interval);window.removeEventListener('online',sync);document.removeEventListener('visibilitychange',sync)}
 },[active])
 useEffect(()=>{if(!active||disabled||conflict)return;if(position().local!==d.updated)say(navigator.onLine?'Afventer synkronisering':'Offline · Afventer forbindelse')
 const id=setTimeout(()=>actionRef.current(),1600);return()=>clearTimeout(id)},[active,d.updated,disabled,conflict])
 function stop(){session.current++;queued.current=false;localStorage.removeItem(accessKey);localStorage.removeItem(posKey);enable(false);compare(undefined);say('Forbindelsen er afbrudt. Dine data ligger stadig her.');mark(0)}
 return <CloudStateContext.Provider value={{active,busy,last,message,conflict,trigger,stop}}>
 {active&&conflict&&page!=='connection'&&<div className="callout warn between cloudBanner" role="alert">To kopier har ændringer. Automatisk synkronisering er sat på pause.<B on={()=>go('connection')}>Sammenlign</B></div>}{children}</CloudStateContext.Provider>
}
export function CloudStatus(){
 const c=useContext(CloudStateContext)
 if(!c?.active)return cloud?<B to="connection" icon="cloud" c="bare">Forbind enheder</B>:null
 return <button className="textlink" onClick={()=>location.hash='connection'}><span className="pill">{c.busy?'Synkroniserer …':c.message==='Synkroniseret'?'Synkroniseret · '+stamp(c.last):c.message||'Forbinder …'}</span></button>
}
export function CloudPanel({differences}:{differences:(d:Data)=>ReactNode}){
 const c=useContext(CloudStateContext),[key,type]=useState(''),[show,open]=useState(false)
 const file=useRef<HTMLInputElement>(null),[notice,report]=useState('')
 if(!cloud)return <Box title="Automatisk synkronisering"><p>Supabase er endnu ikke forbundet med denne udgave. Du kan flytte en komplet kopi via Data og backup.</p><B to="backup" icon="download">Data og backup</B></Box>
 return <Box title="Automatisk synkronisering" tools={<span className="pill">{c.active?'Forbundet':'Lokal lagring'}</span>}><div className="stack">
 {c.active?<><p>Ændringer gemmes først her og sendes krypteret til dit køkken i EU. Åbn appen på de andre enheder for at hente dem automatisk.</p><small>Seneste synkronisering · {c.last?stamp(c.last):'Afventer'}</small>
 <div className="row"><B icon="refresh-cw" disabled={c.busy} on={()=>c.trigger(undefined,c.conflict?'refresh':undefined)}>{c.busy?'Synkroniserer …':c.conflict?'Opdatér sammenligning':'Synkronisér nu'}</B><B c="bare" disabled={c.busy} on={c.stop}>Afbryd på enheden</B></div></>:<>
 <p>Indtast samme private køkkenkode på din pc, tablet og mobil. Dit indhold, også kladder og originalbilleder, synkroniseres via Supabase.</p>
 <label>Køkkenkode<input autoComplete="off" type={show?'text':'password'} spellCheck="false" autoCapitalize="off" placeholder="MK-…" value={key} onChange={e=>type(e.target.value.trim())}/></label>
 <div className="row"><B c="bare" on={()=>open(!show)}>{show?'Skjul kode':'Vis kode'}</B>
 <B icon="file-text" on={()=>file.current?.click()}>Vælg kodefil</B></div>
 <input hidden ref={file} type="file" accept=".txt,text/plain" aria-label="Vælg privat køkkenkode" onChange={async e=>{
 const f=e.target.files?.[0];e.target.value='';if(!f)return
 try{
 const s=f.size<=150? (await f.text()).trim():''
 if(!/^MK-[0-9a-f]{64}$/.test(s))throw Error()
 type(s);open(false);report('Kode indlæst. Vælg nu at slå synkronisering til.')
 }catch{type('');report('Vælg tekstfilen med den private køkkenkode.')}
 }}/>
 {notice&&<small role="status">{notice}</small>}
 <small>Koden gemmes i denne browser. Brug kun en enhed, du selv har adgang til. Alle med koden kan læse og ændre dine data.</small>
 <B c="primary" icon="cloud" disabled={!key||c.busy} on={()=>{c.trigger(key);type('');report('');open(false)}}>Slå automatisk synkronisering til</B></>}
 {c.message&&<p role="status">{c.message}</p>}
 {c.message.startsWith('En anden fane')&&<B on={()=>location.reload()}>Genindlæs denne fane</B>}
 {c.conflict&&<div className="callout warn stack"><p>Ingen af kopierne er overskrevet. Vælg den samlede kopi, der skal gælde. Den anden gemmes i lokal historik.</p>{differences(c.conflict.data)}
 <B disabled={c.busy} on={()=>c.trigger(undefined,'down')}>Brug skyens kopi</B>
 <B disabled={c.busy} on={()=>c.trigger(undefined,'up')}>Brug denne enheds kopi</B>
 <B on={()=>download(c.conflict!.data)}>Hent skyens kopi til fil</B></div>}
 </div></Box>
}

