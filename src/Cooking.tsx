import {useEffect,useRef,useState} from 'react'
import {B,Head,Empty,Box,Field,Icon,Pic,Check,Modal,Num,Ingredients,upsert,useKitchen} from './ui'
import {uid,type Photo,type Cook,emptyStock} from './types'
import {consume,scale,needs,fmt} from './domain'
import {Photos} from './Photos'
import {Voice} from './Detail'
import {KitchenArt,KitchenIcon,StepTools} from './koekken/KitchenAssets'
import {KitchenTimer,TasteNote} from './koekken/CookUI'

function Timers({c,change}:{c:Cook,change:(p:Partial<Cook>)=>void}){
 const [now,tick]=useState(Date.now),[min,set]=useState<number|null>(null),[name,type]=useState('')
 const active=c.timers.some(t=>t.left===undefined&&!t.notified)
 useEffect(()=>{
   if(!active)return
   const refresh=()=>tick(Date.now())
   const t=window.setInterval(refresh,300)
   document.addEventListener('visibilitychange',refresh)
   refresh()
   return ()=>{window.clearInterval(t);document.removeEventListener('visibilitychange',refresh)}
 },[active])
 function start(){
   if(!min)return
   const current=Date.now()
   const timer={id:uid(),name:name.trim()||'Trin '+(c.step+1),end:current+min*60000}
   change({timers:[timer,...c.timers]})
   tick(current);set(null);type('')
 }
 return <div className="stack">
 {c.timers.map(t=><KitchenTimer key={t.id} timer={t} now={now}
    onChange={timer=>{tick(Date.now());change({timers:c.timers.map(item=>item.id===t.id?timer:item)})}}
    onRemove={()=>change({timers:c.timers.filter(item=>item.id!==t.id)})}/>)}
 <Box title="Ny timer" tools={<KitchenIcon name="timers"/>}><div className="stack">
 <div className="half"><Field label="Navn" value={name} set={type} holder={'Trin '+(c.step+1)}/><Num label="Minutter" value={min} set={set}/></div>
 <B icon="play" c="primary" disabled={!min} on={start}>Start timer</B>
 <small>Hold appen åben for besked. Sluttiden gemmes også, når du går væk.</small></div></Box></div>
}
function Finish({c}:{c:Cook}){
 const {d,put,go,toast}=useKitchen(),r=d.recipes.find(x=>x.id===c.recipe.id)||c.recipe
 const [stars,rate]=useState(0),[take,confirm]=useState(d.mode['Køleskab']==='Automatisk'),[rest,set]=useState<number|null>(null),[photos,pics]=useState<Photo[]>([])
 const [photoBusy,setPhotoBusy]=useState(false)
 const lock=useRef(false),note=c.finishNote||''
 const notes=[r.notes,[stars?stars+' af 5 stjerner':'',note].filter(Boolean).join(' · ')].filter(Boolean).join('\n')
 const tooLong=notes.length>250000 // The existing recipe validator applies to the combined notes.
 const used=needs([c.recipe],[{id:c.id,date:'',recipeId:c.recipe.id,servings:c.servings}],d.stock,false).filter(x=>x.used)
 function finish(version:boolean){
 if(lock.current||photoBusy||tooLong)return
 const next=consume(d,c,take)
 if(next===d){
   toast('Måltidet er allerede afsluttet. Din kladde er bevaret.')
   return
 }
 if(version)sessionStorage.setItem('change-'+r.id,note)
 lock.current=true
 const updated={...r,photos:[...photos,...r.photos],notes,updated:Date.now()}
 const stock=[...next.stock]
 if(rest)stock.unshift({...emptyStock(),name:r.title+' · rester',amount:rest,unit:'portioner',confirmed:true,first:true})
 put({...next,cook:undefined,stock,recipes:upsert(d.recipes,updated)},'Madlavningen er afsluttet')
 go(version?'version':'home',version?r.id:'')
 }
 return <><Head title="Så er der mad!" parent="cook"/><div className="half"><div className="stack"><Pic r={r} cls="largePic" big/><Photos label="færdig ret" items={photos} set={pics} onBusy={setPhotoBusy}/></div>
 <Box title="Husk det til næste gang" cls="mk-finish"><div className="stack">
 <div className="mk-stars" role="group" aria-label="Bedøm retten">{[1,2,3,4,5].map(x=><button type="button" key={x} className={'iconbtn '+(x<=stars?'primary':'soft')} aria-label={x+' stjerner'} aria-pressed={x<=stars} onClick={()=>rate(stars===x?0:x)}><Icon name="star"/></button>)}</div>
 <TasteNote dish={r.title} previous={r.notes} value={note} onChange={value=>put({cook:{...c,finishNote:value}})}/>
 {tooLong&&<p role="alert">Noterne fylder tilsammen mere end 250.000 tegn. Forkort den nye note, før du afslutter.</p>}
 <div className="mk-leftovers"><KitchenArt name="leftovers" size={64}/><Num label="Restportioner i køleskabet" value={rest} set={set}/></div>
 {used.length?<div className="callout"><Check value={take} set={confirm}>Bekræft forbrug fra lageret</Check>{used.map(x=><div className="between" key={x.key}>{x.name}<b>{fmt(x.used,x.unit)}</b></div>)}</div>:<small>Der er ingen bekræftede mængder at trække fra lageret.</small>}
 <small>Afslutning stopper dine timere og afslutter det tilknyttede måltid.</small>
 {photoBusy&&<small role="status">Vent, mens billedet behandles.</small>}
 <B icon={rest?'leftovers':'check'} c="primary" disabled={photoBusy||tooLong} on={()=>finish(false)}>Gem og afslut</B>
 <B icon="recipe-copy" disabled={photoBusy||tooLong} on={()=>finish(true)}>Gem og lav min version</B></div></Box></div></>
}
export default function Cooking(){
 const {d,go,put,page,toast}=useKitchen(),c=d.cook,r=c?.recipe,step=r?.steps[c?.step||0]
 const [stop,ask]=useState(false),[wake,light]=useState(d.mode.wake==='on'),[lit,on]=useState(false),[err,say]=useState('')
 const available='speechSynthesis' in window
 function read(){
 if(!available||!step)return
 speechSynthesis.cancel();const utter=new SpeechSynthesisUtterance(step.text);utter.lang='da-DK';utter.onerror=e=>{if(e.error!=='interrupted'&&e.error!=='canceled')say('Oplæsning er ikke tilgængelig. Du kan læse trinnet på skærmen.')};speechSynthesis.speak(utter)
 }
 useEffect(()=>{if(d.mode.speak==='on'&&page==='cook')read();return ()=>{if(available)speechSynthesis.cancel()}},[c?.step,page])
 useEffect(()=>{
 if(!wake||page!=='cook'||!c)return
 let lock:WakeLockSentinel|undefined,done=false
 async function request(){
 if(document.visibilityState!=='visible')return
 try{lock=await navigator.wakeLock.request('screen');if(done){lock.release();return}on(true);lock.onrelease=()=>on(false)}
 catch{light(false);say('Enheden kan ikke holde skærmen tændt. Tjek strømbesparelse og browseradgang.')}}
 request();document.addEventListener('visibilitychange',request)
 return ()=>{done=true;lock?.release();document.removeEventListener('visibilitychange',request)}
 },[wake,page])
 if(!r||!c||!step)return <Empty title="Ingen aktiv madlavning"><B to="cookbook">Vælg en opskrift</B></Empty>
 if(page==='finish')return <Finish c={c}/>
 const i=c.step,last=i===r.steps.length-1,change=(p:Partial<Cook>)=>put({cook:{...c,...p}})
 function move(n:number){change({step:Math.max(0,Math.min(i+n,r!.steps.length-1))});scrollTo(0,0)}
 function voice(v:string){if(/næste|frem/i.test(v))move(1);else if(/forrige|tilbage/i.test(v))move(-1);else if(/læs|gentag/i.test(v))read();else toast('Sig næste, tilbage eller læs op.')}
 return <><Head title={r.title} over="Madlavning" parent="recipe" rid={r.id}><B icon="x" on={()=>ask(true)}>Stop</B></Head>
 <div className="split kitchen"><div className="stack">{step.photos.length?step.photos.map(p=><Pic key={p.id} photo={p} r={r} alt={'Trin '+(i+1)} cls="crop" big/>):<Pic r={r} cls="crop" big/>}
 <div className="between"><b className="eyebrow">Trin {i+1} af {r.steps.length}</b>{available&&<B icon="read-step" on={read}>Læs op</B>}</div>
 <progress value={i+1} max={r.steps.length} aria-label="Fremgang"/>
 {step.uncertain&&<div className="callout warn">Kontrollér dette trin mod originalen, før du fortsætter.</div>}
 <h2 className="cookText">{step.text}</h2>
 <StepTools text={step.text}/>
 <div className="between"><B icon="arrow-left" disabled={!i} on={()=>move(-1)}>Forrige</B><B c="primary" icon={last?'check':'arrow-right'} on={()=>last?go('finish'):move(1)}>{last?'Afslut':'Næste trin'}</B></div>
 <div className="row"><Voice label="Stemmestyring" set={voice}/><Check value={wake} set={light}><KitchenIcon name="screen-awake"/>{lit?'Skærmen holdes tændt':'Hold skærmen tændt'}</Check></div><small>Sig “næste”, “tilbage” eller “læs op”.</small>{err&&<p role="alert">{err}</p>}</div>
 <div className="stack"><Timers c={c} change={change}/><Box title="Ingredienser" tools={<span className="pill"><KitchenIcon name="portion" size={17}/>{r.servings?c.servings+' personer':'Grundopskrift'}</span>}><Ingredients list={scale(r,c.servings)}/></Box></div></div>
 {stop&&<Modal title="Stop madlavningen?" close={()=>ask(false)}><p>Trin og timere fjernes. Dit lager ændres ikke.</p><B on={()=>{put({cook:undefined},'Madlavning stoppet');go('home')}}>Stop uden at registrere forbrug</B></Modal>}</>
}

