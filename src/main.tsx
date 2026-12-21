import {Cloud,CloudStatus} from './Cloud'
import {createRoot} from 'react-dom/client'
import {useEffect,useRef,useState} from 'react'
import {needs} from './domain'
import {currentHomeKeys} from './koekken/CheckAtHome'
import {connect,download,persist} from './store'
import {B,Icon,Kitchen,upsert,Empty,Modal} from './ui'
import {blank,type Data,type Recipe,type Stock} from './types'
import brand from '../brand.json'
import screens from './screens.json'
import Book from './Book'
import Editor from './Editor'
import Planning from './Planning'
import Import from './Import'
import Pantry from './Pantry'
import Cooking from './Cooking'
import Settings from './Settings'
import './tokens.css'
import './style.css'
import './app.css'
import {KitchenBrand} from './koekken/KitchenBrand'
const root=createRoot(document.getElementById('root')!)
function route(){const [raw='',obj='']=location.hash.slice(1).split('/');return {page:screens.slice(0,34).some(s=>s.id===raw)?raw:'home',id:decodeURIComponentSafe(obj)}}
function decodeURIComponentSafe(v:string){try{return decodeURIComponent(v)}catch{return ''}}
const nav=[['home','Hjem','house'],['cookbook','Kogebog','book-open'],['fridge','Køleskab','refrigerator'],['plan','Madplan','calendar-days'],['list','Indkøb','shopping-basket']]
function App({start}:{start:Data}){
 const [d,set]=useState(start), latest=useRef(d), [current,show]=useState(route),{page,id}=current
 const [undoData,setUndo]=useState<Data>(),[msg,say]=useState(''),[error,fail]=useState(''),[saving,setSaving]=useState(false),[offline,setOffline]=useState(!navigator.onLine)
 const timer=useRef<number>(0),seq=useRef(0),[update,setUpdate]=useState<ServiceWorker>(),[ready,setReady]=useState(false)
 const flags=useRef(new Set<string>())
 const [system,setSystem]=useState(matchMedia('(prefers-color-scheme: dark)').matches),dark=d.theme==='dark'||d.theme==='system'&&system
 const active=screens.find(s=>s.id===page)!
 function toast(s:string){say(s);clearTimeout(timer.current);timer.current=window.setTimeout(()=>say(''),4500)}
 function go(p:string,k=''){
 if(p==='new'&&!k){const r=blank();put({drafts:[r,...latest.current.drafts]});k=r.id}
 const hash='#'+p+(k?'/'+encodeURIComponent(k):'')
 if(hash===location.hash)return
 history.replaceState({...history.state,y:scrollY,focus:document.activeElement?.getAttribute('href')},'')
 history.pushState({prev:page},'',hash); show(route());window.scrollTo(0,0)
 }
 function back(p:string,k=''){if(history.state?.prev)history.back();else go(p,k)}
 async function put(changes:Partial<Data>,message='',reason='',extra?:Data,onStored?:(saved:Data)=>void){
 const old=latest.current,updated=Math.max(Date.now(),old.updated+1)
 const next={...old,...changes,updated},key=++seq.current
 if(message&&!reason)setUndo(old);else if(!message)setUndo(undefined)
 if(!reason&&!changes.checks&&Object.keys(old.checks).length&&(changes.meals||changes.recipes||changes.stock||changes.mode)){
   const remaining=changes.meals||changes.recipes?new Set(needs(next.recipes,next.meals,[]).map(row=>row.key)):null
   const home=Object.keys(old.checks).some(k=>k.startsWith('home:'))?currentHomeKeys(next):null
   next.checks=Object.fromEntries(Object.entries(old.checks).filter(([k])=>k.startsWith('home:')?home?.has(k):!remaining||remaining.has(k)))
 }
 if(reason)setUndo(undefined)
 latest.current=next;set(next);setSaving(true)
 try{await persist(next,reason,extra)
 onStored?.(next)
 if(key===seq.current){setSaving(false);fail('');if(message)toast(message)}
 return true
 }catch(e){
   if(key===seq.current){
     if(reason){latest.current=old;set(old)}
     setSaving(false)
     // Cloud reports a failed transactional replacement itself. The saved
     // snapshot was restored, so there is no local edit to retry with put({}).
     if(!reason||!onStored)fail((e as Error).message)
   }
   return false
 }
 }
 function undo(){if(undoData){put({cook:undefined,...undoData});setUndo(undefined);toast('Ændringen er fortrudt')}}
 function edit(r:Recipe){const drafts=latest.current.drafts;if(!drafts.some(x=>x.id===r.id))put({drafts:[r,...drafts]});go('editor',r.id)}
 function save(r:Recipe,message='Opskriften er gemt'){
 const old=latest.current
 put({recipes:upsert(old.recipes,{...r,updated:Date.now()}),drafts:old.drafts.filter(x=>x.id!==r.id),collections:[...new Set([...old.collections,r.collection].filter(Boolean))]},message)
 go('recipe',r.id)
 }
 function saveStock(items:Stock[]){put({stock:items.reduce((arr,x)=>upsert(arr,x),latest.current.stock)},'Lageret er opdateret');go('fridge')}
 useEffect(()=>{
 const change=()=>{show(route());requestAnimationFrame(()=>{window.scrollTo(0,history.state?.y||0);const h=history.state?.focus;if(h)Array.from(document.links).find(a=>a.getAttribute('href')===h)?.focus({preventScroll:true})})}
 const network=()=>setOffline(!navigator.onLine)
 const m=matchMedia('(prefers-color-scheme: dark)');m.onchange=()=>setSystem(m.matches)
 window.addEventListener('popstate',change);window.addEventListener('hashchange',change);window.addEventListener('online',network);window.addEventListener('offline',network)
 if(import.meta.env.PROD&&'serviceWorker' in navigator){
 navigator.serviceWorker.register(import.meta.env.BASE_URL+'sw.js').then(reg=>{
 navigator.serviceWorker.ready.then(()=>setReady(true))
 function check(){if(reg.waiting&&navigator.serviceWorker.controller)setUpdate(reg.waiting)}
 check();reg.onupdatefound=()=>{const worker=reg.installing;if(worker)worker.onstatechange=check}
 }).catch(()=>toast('Offlinekopien kunne ikke hentes. Prøv at genindlæse med internet.'))
 }
 const clock=setInterval(()=>{
 const now=Date.now(),c=latest.current.cook
 if(!c)return
 const expired=c.timers.filter(t=>t.left===undefined&&t.end<=now&&!t.notified&&!flags.current.has(t.id))
 if(!expired.length)return
 for(const t of expired)flags.current.add(t.id)
 put({cook:{...c,timers:c.timers.map(t=>expired.includes(t)?{...t,notified:true}:t)}})
 navigator.vibrate?.([180,80,180])
 try{const ctx=new AudioContext(),osc=ctx.createOscillator(),gain=ctx.createGain();gain.gain.value=.12;osc.connect(gain);gain.connect(ctx.destination);osc.start();osc.stop(ctx.currentTime+.8);osc.onended=()=>ctx.close()}catch{}
 },600)
 return ()=>clearInterval(clock)
 },[])
 useEffect(()=>{document.documentElement.dataset.theme=dark?'dark':'light'},[dark])
 useEffect(()=>{document.title=active.title+' · '+brand.name;document.querySelector('main')?.focus({preventScroll:true})},[page,id])
 function menu(mobile=false){return <nav className={mobile?'mobile nav':'nav'} aria-label={mobile?'Mobilmenu':'Hovedmenu'}>{nav.map(([dest,name,icon])=><a key={dest} className={'navlink '+(active.nav===dest?'active':'')} aria-current={active.nav===dest?'page':undefined} href={'#'+dest} onClick={e=>{e.preventDefault();go(dest)}}><Icon name={icon} size={19}/>{name}</a>)}</nav>}
 const theme=<B icon={dark?'sun':'moon'} c="bare themeControl" title="Skift tema" on={()=>put({theme:dark?'light':'dark'})}/>
 const expired=d.cook?.timers.filter(t=>t.notified)||[]
 const importPage=['scan','file','text','link','voice','review','fridgeScan','confirm'].includes(page)
 return <Kitchen.Provider value={{d,page,id,go,back,put,toast,edit,save,undo,canUndo:!!undoData}}><Cloud disabled={saving||!!error}>
 <a href="#main" className="skip" onClick={e=>{e.preventDefault();document.querySelector('main')?.focus()}}>Spring til indhold</a>
 <header className="top"><div className="bar"><a href="#home" className="logo mk-brand-home" onClick={e=>{e.preventDefault();go('home')}} aria-label={brand.name+' – hjem'}><KitchenBrand dark={dark}/></a>
 {menu()}<div className="row"><B icon="sparkles" title="Køkkenchefen" c="bare" to="assistant"/>{theme}<B icon="settings" title="Indstillinger" c="bare" to="settings"/>{!['home','welcome','cookbook'].includes(page)&&<B icon="plus" title="Tilføj" c="accent" to="add"/>}</div></div></header>
 <main id="main" className="wrap" tabIndex={-1}>
 {error&&<div className="callout warn between" role="alert">{error}<B on={()=>download(d)}>Eksportér til fil</B><B on={()=>put({})}>Prøv igen</B></div>}
 {offline&&<div className="pill offline"><Icon name="wifi-off"/>Offline · Du arbejder lokalt</div>}
 {update&&!d.cook&&!saving&&!importPage&&<div className="callout between">Ny version klar<B on={()=>{navigator.serviceWorker.addEventListener('controllerchange',()=>location.reload(),{once:true});update.postMessage('update')}}>Opdatér nu</B></div>}
 {expired.length>0&&<div className="callout warn between" role="alert"><b>Tiden er gået · {expired.map(t=>t.name).join(' og ')}</b><B on={()=>put({cook:{...d.cook!,timers:d.cook!.timers.filter(t=>!t.notified)}})}>Afslut timer</B></div>}
 {importPage?<Import page={page} go={go} data={d} edit={edit} saveStock={saveStock}/>:['settings','taste','connection','backup','automation'].includes(page)?<Settings key={page}/>:['plan','domino','matches'].includes(page)?<Planning key={page}/>:['list','amount','fridge','ingredient'].includes(page)?<Pantry key={page+id}/>:['cook','finish'].includes(page)?<Cooking key={page}/>:['new','editor','gallery'].includes(page)?<Editor key={page+id}/>:<Book key={page+id}/>}
 <footer className="between end"><CloudStatus/><small><Icon name={error?'alert-circle':'shield-check'} size={16}/> {error?'Ikke gemt':saving?'Gemmer …':'Gemt på enheden'}{ready?' · Klar offline':''}</small><div className="row">{undoData&&<B c="bare" icon="undo-2" on={undo}>Fortryd</B>}<B c="bare" icon="download" to="backup">Backup</B>{theme}</div></footer>
 </main>{menu(true)}<div id="toast" role="status">{msg&&<>{msg} {undoData&&<button className="undo" onClick={undo}>Fortryd</button>}</>}</div></Cloud></Kitchen.Provider>
}
connect().then(d=>root.render(<App start={d}/>)).catch(()=>root.render(<div className="wrap card stack"><h1>Lageret kunne ikke åbnes</h1><p>Tillad lokal lagring og kontrollér, at der er ledig plads. Dine data er ikke blevet nulstillet.</p><button className="btn primary" onClick={()=>location.reload()}>Prøv igen</button></div>))

