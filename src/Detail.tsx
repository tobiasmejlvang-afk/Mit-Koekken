import {api,pages} from './api'
import {StepTools,KitchenArt,KitchenBadge} from './koekken/KitchenAssets'
import {recipeBadge} from './koekken/design'
import {useEffect,useRef,useState} from 'react'
import {B,Head,Empty,Box,Field,Icon,Meta,Pic,Check,Modal,Count,Ingredients,amount,upsert,useKitchen} from './ui'
import {type Recipe,uid,blank} from './types'
import {adjust,filters,idea,matches,parseRecipe,scale} from './domain'
export function Voice({set,label='Indtal ændring'}:{set:(s:string)=>void,label?:string}){
 const rec=useRef<any>(null),[speaking,toggle]=useState(false),[err,say]=useState(''),[consent,show]=useState(false)
 useEffect(()=>()=>{if(rec.current){rec.current.onresult=null;rec.current.abort()}},[])
 function listen(){
 const SR=(window as any).SpeechRecognition||(window as any).webkitSpeechRecognition
 if(!SR)return say('Din browser understøtter ikke stemmegenkendelse. Brug feltet eller knapperne.')
 try{const r=new SR();rec.current=r;r.lang='da-DK'
 r.onresult=(e:any)=>set(e.results[0][0].transcript)
 r.onerror=()=>say('Kunne ikke høre dig. Tjek mikrofonadgang, eller brug knapperne.')
 r.onend=()=>toggle(false);r.start();toggle(true);say('')}catch{say('Mikrofonen kan ikke startes.')}
 }
 return <><B icon="mic" on={()=>speaking?rec.current?.stop():show(true)}>{speaking?'Stop mikrofon':label}</B>
 {consent&&<Modal title="Brug mikrofon" close={()=>show(false)}><p>Browserens talegenkendelse kan sende din stemme til en ekstern tjeneste. Du kan fortsætte med tasterne.</p><B c="primary" on={()=>{show(false);listen()}}>Lyt én gang</B></Modal>}{err&&<p role="alert">{err}</p>}</>
}
export function Detail({r,mealId}:{r:Recipe,mealId:string}){
 const {d,go,put,back,edit}=useKitchen()
 const meal=d.meals.find(x=>x.id===mealId&&!x.done&&x.recipeId===r.id)||d.meals.find(x=>!x.date&&!x.done&&x.recipeId===r.id)
 const [n,set]=useState(meal?.servings||r.servings||1),[confirm,ask]=useState(false)
 const active=!!meal && d.cook?.mealId===meal.id
 const hidden=!!meal?.date && d.mode['Indkøb']==='Manuel' && d.mode.planList!=='yes'
 const unchanged=!!meal && (n===meal.servings || meal.locked || active)
 const badge=recipeBadge(r)
 const versions=d.recipes.filter(x=>(x.originalId||x.id)===(r.originalId||r.id)&&x.id!==r.id)
 function start(){
 if(d.cook)return go('cook')
 put({cook:{id:uid(),recipe:r,servings:n,step:0,timers:[],mealId:meal?.id}})
 go('cook')
 }
 function add(){
 if(!unchanged || hidden)put({
   ...(!unchanged?{meals:upsert(d.meals,{...meal,id:meal?.id||uid(),recipeId:r.id,date:meal?.date||'',servings:n})}:{}),
   ...(hidden?{mode:{...d.mode,planList:'yes'}}:{})
 },'Indkøbslisten er opdateret')
 go('list')
 }
 function copy(){edit({...r,id:uid(),demo:false,archived:false,originalId:undefined,title:r.title+' · Kopi'})}
 return <><div className="between cardhead"><button className="textlink" onClick={()=>back('cookbook')}><Icon name="chevron-left"/>Tilbage</button><div className="row tight">
 <B icon="image" to="gallery" id={r.id}>Billeder</B><B icon="pencil" on={()=>edit(r)}>Redigér</B><B icon="heart" title={r.favorite?'Fjern favorit':'Tilføj favorit'} c={r.favorite?'soft heart':'outline'} on={()=>put({recipes:upsert(d.recipes,{...r,favorite:!r.favorite})})}/></div></div>
 <div className="recipehero"><Pic r={r} big/><div className="stack"><div className="row tight">{r.archived&&<span className="pill warn">Arkiveret</span>}{r.tags.map((t,i)=><span className="pill" key={i}>{t}</span>)}{r.taste&&!r.tags.includes(r.taste)&&<span className="pill">{r.taste}</span>}</div>{badge&&<KitchenBadge name={badge}/>}<h1>{r.title}</h1><Meta r={{...r,servings:null}}/>
 {r.servings?<div className="row">{meal?.locked||active?<span className="pill">{active?'I gang':'Låst'} · {n} personer</span>:<Count value={n} set={set}/>}<B icon="recipe-copy" c="bare" to="version" id={r.id}>Min version</B></div>:<div className="callout warn">Angiv grundantal for at skalere retten. <B on={()=>edit(r)}>Angiv personer</B></div>}
 <div className="row">{r.steps.length?<B icon="play" c="primary" on={start}>{d.cook?'Fortsæt aktiv madlavning':'Start madlavning'}</B>:<B on={()=>edit(r)}>Tilføj trin</B>}
 {!!r.servings&&!!r.ingredients.length&&<B icon="basket-add" on={add}>{hidden?'Medtag madplanen på listen':unchanged?'Se indkøbsliste':meal?'Opdatér listen':'På listen'}</B>}</div>
 {!!versions.length&&<div className="row"><small>Andre versioner</small>{versions.map(x=><B key={x.id} to="recipe" id={x.id}>{x.originalId?x.title:'Original'}</B>)}</div>}
 </div></div>
 <div className="half"><Box title="Ingredienser" tools={<span className="pill">{r.servings?n+' personer':'Grundopskrift'}</span>}><Ingredients list={scale(r,n)}/>{!r.ingredients.length&&<B on={()=>edit(r)}>Tilføj ingrediens</B>}</Box>
 <div className="stack"><Box title="Sådan gør du">{r.steps.map((s,i)=><div className="step" key={i}><b>{i+1}</b><div className="grow stack">{s.uncertain&&<span className="pill warn">Tjek kilden</span>}<StepTools text={s.text}/><p className="pre">{s.text}</p>{s.photos.map(p=><Pic key={p.id} r={r} photo={p} alt={'Trin '+(i+1)} big cls="crop"/>)}</div></div>)}<div className="callout between">Gør retten til din egen<B c="bare" icon="arrow-right" to="version" id={r.id}>Min version</B></div></Box>
 {(r.notes||r.source||r.sourceText)&&<Box title="Noter og kilde"><p className="pre">{r.notes}</p><small>{r.source}</small>{r.sourceText&&<details><summary>Oprindelig tekst</summary><p className="pre">{r.sourceText}</p></details>}</Box>}</div></div>
 <div className="row sectionLabel"><B icon="layers" on={copy}>Lav en kopi</B><B icon="archive" on={()=>ask(true)}>{r.archived?'Gendan':'Arkivér'}</B><B icon="printer" on={()=>window.print()}>Udskriv</B></div>
 {confirm&&<Modal title={r.archived?'Gendan opskrift?':'Arkivér opskrift?'} close={()=>ask(false)}><p>Trin og billeder bevares. Planlagte måltider fortsætter uændret.</p><B c="primary" on={()=>{put({recipes:upsert(d.recipes,{...r,archived:!r.archived})},r.archived?'Opskrift gendannet':'Opskrift arkiveret');go('cookbook')}}>{r.archived?'Gendan':'Arkivér'}</B></Modal>}</>
}
export function Version({r}:{r:Recipe}){
 const {d,put,go,edit}=useKitchen(),mode=d.mode['Smags-DNA']||'Spørg mig'
 const [text,type]=useState(()=>sessionStorage.getItem('change-'+r.id)||''),[carry,toggle]=useState(true),[review,show]=useState('')
 const v=adjust(r,mode==='Automatisk'?text:review)
 const changes=v.ingredients.map((x,i)=>({x,i})).filter(({x,i})=>amount(x)!==amount(r.ingredients[i]))
 const movable=(m:typeof d.meals[number])=>m.recipeId===r.id&&!m.locked&&!m.done&&m.id!==d.cook?.mealId
 const has=d.meals.some(movable)
 const notes=!text||r.notes===text||r.notes.endsWith('\n'+text)||r.notes.endsWith(' · '+text)?r.notes:[r.notes,text].filter(Boolean).join('\n')
 function commit(){
 sessionStorage.removeItem('change-'+r.id);const item={...v,notes}
 put({recipes:[item,...d.recipes],meals:carry?d.meals.map(m=>movable(m)?{...m,recipeId:item.id}:m):d.meals},'Din version er gemt')
 go('recipe',item.id)
 }
 return <><Head title="Min version" parent="recipe" rid={r.id}/><div className="half"><div className="stack"><Pic r={r} cls="largePic" big/><h2>{r.title}</h2>
 <label>Hvad vil du ændre?<textarea placeholder="Dobbelt chili og lidt mindre fløde" value={text} onChange={e=>{type(e.target.value);show('')}}/></label>
 <div className="row"><Voice set={s=>{type(s);show('')}}/>{mode!=='Automatisk'&&<B c="primary" on={()=>show(text)} disabled={!text.trim()}>Vis ændringer</B>}</div></div>
 <Box title="Din tilpasning"><div className="stack"><div className="between"><b>Original</b><b>Min version</b></div>
 {changes.map(({x,i})=><div className="line" key={i}><span>{amount(r.ingredients[i])} {x.name}</span><b>{amount(x)} {x.name}</b></div>)}
 {!changes.length&&(review||mode==='Automatisk'&&text)&&<p className="callout warn">Ingen sikker ændring. Angiv fx “dobbelt” og et råvarenavn fra opskriften, eller ret værdierne selv.</p>}
 <div className="callout mk-info"><KitchenArt name="scale" size={76}/><div>Kun de viste ændringer overføres. Originalen bliver i kogebogen.</div></div>
 {has&&<Check value={carry} set={toggle}>Brug min version på listen og i ulåste måltider</Check>}
 <B c="primary" icon="save" disabled={!changes.length} on={commit}>Gem min version</B>
 <B icon="pencil" on={()=>edit({...v,notes})}>Tilpas selv i editoren</B><B c="bare" to="taste">Mit Smags-DNA</B>
 </div></Box></div></>
}
export function Assistant(){
 const {d,edit,go}=useKitchen(),[text,type]=useState(''),[q,search]=useState(''),[problem,say]=useState(''),[busy,wait]=useState(false)
 const mode=d.mode['Køkkenchefen']||'Spørg mig'
 const query=mode==='Automatisk'?text:q
 const terms=filters(query.replace(/\btil (?:to|tre|fire|\d+)(?: personer)?(?=\s|[,.]|$)/gi,''))
 const hits=d.recipes.filter(r=>!r.archived&&matches(r,terms)).sort((a,b)=>Number(!!a.demo)-Number(!!b.demo))
 const preset=mode==='Manuel'?{}:d.preferences
 const local=query.trim()?idea(query,preset):null
 async function online(){
 wait(true);say('')
 try{const res=await api('/api/ai',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:'idea',text})})
 const v=await res.json();if(!res.ok||!v.text)throw Error(v.error||'Ingen forbindelse til modellen.')
 const r=parseRecipe(v.text);if(!r.title||!r.steps.length)throw Error('Modellen gav et ufuldstændigt svar.')
 edit({...r,source:'AI-forslag · gennemgå inden brug',sourceText:v.text})
 }catch(e){say((e as Error).message+' Brug et lokalt forslag eller skriv selv.')}finally{wait(false)}
 }
 return <><Head title="Køkkenchefen" parent="home"/><div className="half"><div className="stack"><Box title="Hvad har du lyst til?"><div className="stack">
 <label>Fortæl om dine ønsker<textarea value={text} onChange={e=>{type(e.target.value);search('')}} placeholder="Kylling, pasta og chili til to på 20 minutter"/></label>
 <div className="row"><Voice set={type} label="Indtal idé"/><B to="taste" c="bare" icon="sliders-horizontal">Min smag</B>{mode!=='Automatisk'&&<B c="primary" icon="sparkles" disabled={!text.trim()} on={()=>search(text)}>Find en ret</B>}</div></div></Box>
 {!pages&&<Box title="Ekstern model"><div className="stack"><p>Kun din tekst sendes til den model, der er valgt på serveren. Kræver forbindelse og opsætning.</p>
 <B disabled={!text.trim()||busy} icon="send" on={online}>{busy?'Venter på svar …':'Send idé til AI'}</B>{problem&&<div role="alert">{problem} <B to="connection">Forbindelser</B></div>}</div></Box>}</div>
 <div className="stack">{query.trim()&&hits.length>0&&<Box title="Fra din kogebog">{hits.slice(0,4).map(r=><div key={r.id} className="line"><Pic r={r} cls="thumb"/><button className="textlink grow" onClick={()=>go('recipe',r.id)}>{r.title}</button><Meta r={r}/></div>)}</Box>}
 {local?<Box title="Lokalt opskriftsforslag"><div className="stack"><h3>{local.title}</h3><Meta r={local}/><small>Bygget med lokale regler. Tjek råvarer, tider og ønsker, inden du gemmer.</small><Ingredients list={local.ingredients}/><B c="primary" on={()=>edit(local)}>Gennemgå forslag</B></div></Box>:<div className="callout"><h3>Din egen kogebog først</h3><p>Find gemte retter, eller byg et lokalt forslag med dine råvarer. Tilføj antal personer og minutter i din besked.</p></div>}
 <B on={()=>edit({...blank(),notes:text,source:'Egen idé'})}>Skriv selv med min idé</B></div></div></>
}

