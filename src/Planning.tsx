import {useState,useMemo} from 'react'
import {B,Box,Check,Head,Icon,Modal,Pic,Select,today,useKitchen} from './ui'
import {RecipeCard} from './Book'
import {FoodIcon} from './koekken/KitchenAssets'
import {IllustratedEmpty,PortionStepper} from './koekken/KitchenUI'
import {MealSlot,MatchBar} from './koekken/PlanUI'
import {domino,fmt,needs,priorities} from './domain'
import {stockMatches,sharedDetails} from './domain/domino'
import {quantity} from './domain/kitchen'
import {filters,searchIndex,searchRecipes} from './domain/search'
import {uid} from './types'
import type {Meal,Need,Recipe,Stock} from './types'
import './planning.css'

const clock=(date:string)=>new Date(date+'T12:00:00')
const offset=(date:string,n:number)=>{const d=clock(date);d.setDate(d.getDate()+n);return today(d)}
function monday(date:string){return offset(date,-((clock(date).getDay()+6)%7))}
const shortDay=(date:string)=>clock(date).toLocaleDateString('da-DK',{weekday:'short'}).replace(/\.$/,'')
const longDay=(date:string)=>clock(date).toLocaleDateString('da-DK',{weekday:'long',day:'numeric',month:'long'})
function weekName(days:string[]) {
 const thursday=clock(days[3])
 const start=clock(monday(thursday.getFullYear()+'-01-04'))
 const week=1+Math.floor((thursday.valueOf()-start.valueOf())/604800000)
 const dates=new Intl.DateTimeFormat('da-DK',{day:'numeric',month:'short',year:'numeric'})
 return 'Uge '+week+' · '+dates.formatRange(clock(days[0]),clock(days[6]))
}
const ready=(r:Recipe)=>!r.archived && r.ingredients.some(i=>i.name.trim()) && !!r.servings
const shortage=(n:Need)=>n.amount===null || n.amount>0
const quantityText=(n:Need)=>[fmt(n.amount,n.unit),n.name].filter(Boolean).join(' ')
const tabs=['Alle retter','Kan laves nu','Mangler højst to varer','Brug først']

// Keep non-sensitive view choices across a round trip through recipe detail.
let matchTab=0, minutes='', order=priorities[0], weekStart='', pantryQuery=''
function Matches(){
 const {d}=useKitchen()
 const [tab,setTab]=useState(matchTab)
 const [time,setTime]=useState(minutes)
 const [priority,setPriority]=useState(order)
 const [query,write]=useState(pantryQuery)
 const index=useMemo(()=>searchIndex(d.recipes),[d.recipes])
 const hits=useMemo(()=>query.trim()?new Set(searchRecipes(d.recipes,filters(query),index)):null,[query,index,d.recipes])
 // A number read from a scan is provisional until the recipe line is confirmed.
 // Keep that warning separate from inventory allocation and ranking.
 const rows=useMemo(()=>stockMatches(d.recipes,d.stock,priority).map(row=>({
  ...row,review:new Set(row.r.ingredients.filter(i=>i.uncertain&&i.name.trim()&&i.amount!==0).map(i=>quantity(i,true).key))
 })),[d.recipes,d.stock,priority])
 const visible=rows.filter(({r,first,missing,all,review})=>{
  if(hits&&!hits.has(r))return false
  if(time && (!r.minutes || r.minutes>Number(time))) return false
  if(tab===1)return all.length>0 && !missing.length && !review.size
  if(tab===2)return all.length>0 && missing.length<=2
  if(tab===3)return first.length>0
  return true
 })
 function choose(k:number){matchTab=k;setTab(k)}
 function limit(s:string){if(/^\d{0,4}$/.test(s)){minutes=s;setTime(s)}}
 function reset(){choose(0);limit('');write(pantryQuery='')}
 return <>
  <Head title="Hvad kan jeg lave?" parent="fridge"/>
  <div className="find-meal stack">
   <div className="between">
    <div role="group" aria-label="Filtrér retter" className="w-groups">
     {tabs.map((label,k)=><button type="button" className="w-filter" key={k} aria-pressed={tab===k} onClick={()=>choose(k)}>{label}</button>)}
     <button className="w-filter" aria-pressed={time==='25'} onClick={()=>limit(time==='25'?'':'25')}>Højst 25 min.</button>
    </div>
    <B to="fridge" icon="pantry">Se råvarer</B>
   </div>
   <div className="row">
    <div className="search grow"><Icon name="search"/><input type="search" aria-label="Søg blandt retter fra lageret" placeholder="Fx pasta eller ris uden svampe" value={query} onChange={e=>write(pantryQuery=e.target.value)}/></div>
    {(query||time||tab!==0)&&<B c="bare" on={reset}>Ryd filtre</B>}
   </div>
   <div className="w-options">
    <label>Højst <input aria-label="Højst antal minutter" value={time} onChange={e=>limit(e.target.value)} inputMode="numeric" placeholder="Alle"/> min.</label>
    <Select label="Prioritér" options={priorities.filter(v=>v!==priorities[3])} value={priority} set={v=>{order=v;setPriority(v)}}/>
    <small role="status">{visible.length} af {rows.length} retter</small>
   </div>
   {visible.length>0 ? <div className="trio w-result">{visible.map(({r,all,missing,first,review})=>
    <div className="w-match mk-match-card" key={r.id}>
     <RecipeCard r={r} hideBadge/>
     <MatchBar all={all} missing={missing} first={first} review={review} title={r.title}/>
    </div>
   )}</div>:rows.length?
    <IllustratedEmpty art="pantry" title="Ingen retter passer endnu" actions={<>
      <B c="primary" on={reset}>Vis alle retter</B><B on={()=>{choose(2);limit('')}}>Tillad to mangler</B>
     </>}>Prøv at udvide tiden eller vælge et andet filter.</IllustratedEmpty>:
    <IllustratedEmpty art="book" title="Kogebogen er tom" actions={<B c="primary" to="add" icon="book-add">Tilføj opskrift</B>}>
     Gem en opskrift, så kan du sammenligne den med dit lager.
    </IllustratedEmpty>}
   <div className="callout between"><div className="w-copy"><strong>Få mere ud af råvarerne</strong><small>Kombinér flere af dine opskrifter i én madplan.</small></div><B to="domino" icon="domino">Køleskabsdomino</B></div>
   <div className="between"><div><h3>Prøv noget nyt</h3><small>Et forslag gemmes først, når du har godkendt det.</small></div><B icon="chef-hat" to="assistant">Køkkenchefen</B></div>
  </div>
 </>
}

function Shared({meals,stock,photo=false}:{meals:Meal[],stock:Stock[],photo?:boolean}){
 const {d}=useKitchen()
 const lines=useMemo(()=>sharedDetails(d.recipes,meals,stock),[d.recipes,meals,stock])
 if(!lines.length)return null
 const first=lines[0].row
 const firstRecipe=d.recipes.find(r=>r.id===meals.find(m=>m.id===first.sources[0].id)?.recipeId)
 return <Box title="Samme råvare, flere retter">
  <div className="stack">
   {photo && firstRecipe && <Pic r={firstRecipe} cls="w-picture"/>}
   <div className="between"><strong>{first.name.charAt(0).toUpperCase()+first.name.slice(1)}</strong><small>{fmt(first.total,first.unit)} i alt</small></div>
   <div className="w-share" aria-hidden="true">{first.sources.map(s=><i key={s.id} style={{flex:s.amount||0}}/>)}</div>
   <div className="stack">{first.sources.map(s=>{
    const meal=meals.find(m=>m.id===s.id)
    return <div key={s.id} className="w-summary"><div className="w-copy"><strong>{meal?longDay(meal.date)+' · ':''}{fmt(s.amount,first.unit)}</strong><small>{s.title}</small></div></div>
   })}</div>
   <div className="callout">{lines[0].text.slice(lines[0].text.lastIndexOf(' I alt ')+1)}</div>
   {lines.length>1&&<details><summary className="w-subtle">Se {lines.length-1} andre fælles råvarer</summary>{lines.slice(1).map(({row,text})=><p key={row.key}>{text}</p>)}</details>}
  </div>
 </Box>
}

function EditMeal({date,meal,close}:{date:string,meal?:Meal,close:()=>void}){
 const {d,put}=useKitchen()
 const options=d.recipes.filter(r=>ready(r)||r.id===meal?.recipeId).sort((a,b)=>Number(!!a.demo)-Number(!!b.demo)||a.title.localeCompare(b.title,'da'))
 const [recipe,setRecipe]=useState(meal?.recipeId||options[0]?.id||'')
 const selected=options.find(r=>r.id===recipe)
 const [servings,setServings]=useState(meal?.servings||selected?.servings||1)
 const [lock,setLock]=useState(!!meal?.locked)
 const [busy,setBusy]=useState(false)
 const next:Meal={recipeId:recipe,id:meal?.id||'pending',date,servings,locked:lock}
 const missing=selected?needs([selected],[next],d.stock).filter(shortage):[]
 async function commit(remove=false){
  if(busy)return
  setBusy(true)
  const meals=remove?d.meals.filter(m=>m.id!==next.id):meal?d.meals.map(m=>m.id===next.id?next:m):[...d.meals,{...next,id:uid()}]
  if(await put({meals},remove?'Retten er fjernet fra madplanen':'Madplanen er opdateret')) close()
  else setBusy(false)
 }
 return <Modal title={(meal?'Byt ret':'Tilføj en ret')+' · '+longDay(date)} close={close}>
  {!options.length?<><p>Du skal bruge en opskrift med ingredienser og antal personer.</p><div className="row"><B to="add" icon="plus" c="primary">Tilføj opskrift</B><B to="cookbook">Åbn kogebog</B></div></>:<>
   <label>Vælg ret<select value={recipe} onChange={e=>{setRecipe(e.target.value);if(!meal)setServings(options.find(r=>r.id===e.target.value)?.servings||1)}}>
    {options.map(r=><option key={r.id} value={r.id}>{r.title}{r.demo?' · Eksempel':''}</option>)}
   </select></label>
   {selected&&<div className="row"><Pic r={selected} cls="w-thumb"/><PortionStepper value={servings} onChange={setServings}/></div>}
   {selected&&<div className="callout">{missing.length?'Til denne ret mangler du eller skal tjekke '+missing.map(quantityText).join(', ')+'.':'Du har ingredienserne til denne ret.'} Den samlede indkøbsliste tager også højde for de andre måltider.</div>}
   <Check value={lock} set={setLock}>Lås måltidet</Check>
   <div className="row"><B c="primary" icon="meal-plan" disabled={busy||!selected||!ready(selected)} on={()=>void commit()}>{meal?'Gem ændringer':'Tilføj til madplan'}</B>
    {meal&&<B icon="trash-2" on={()=>void commit(true)} disabled={busy}>Fjern måltid</B>}
    <B on={close}>Annullér</B></div>
  </>}
 </Modal>
}

function Schedule({dates,meals}:{dates:string[],meals:Meal[]}) {
 const {d,put,go}=useKitchen()
 const [selection,choose]=useState<{date:string,meal?:Meal}>()
 const planned=meals.find(m=>m.date===today() && !m.done)||meals.find(m=>!m.done&&m.date>=today())||meals.find(m=>!m.done)
 const highlight=planned&&d.recipes.find(r=>r.id===planned.recipeId)
 return <div className="split">
  <Box title="Ugens aftensmad" cls="mk-schedule">
   {dates.flatMap(date=>{
    const forDay=meals.filter(m=>m.date===date)
    return (forDay.length?forDay:[undefined]).map((m,index)=>{
     const r=m&&d.recipes.find(r=>r.id===m.recipeId)
     const active=!!m&&d.cook?.mealId===m.id
     const edit=()=>choose({date,meal:m})
     return <MealSlot key={m?.id||date} date={date} day={longDay(date)} short={shortDay(date)}
      current={date===today()} tomorrow={date===offset(today(),1)} meal={m} recipe={r} active={active}
      onOpen={()=>r&&m?go(active?'cook':'recipe',active?'':m.done?r.id:r.id+'~'+m.id):edit()}
      onSwap={edit}
      onLock={locked=>{if(m)void put({meals:d.meals.map(x=>m.id===x.id?{...x,locked}:x)},locked?'Måltidet er låst':'Måltidet er låst op')}}
      onAdd={m&&index===forDay.length-1?()=>choose({date}):undefined}/>
    })
   })}
   <div className="stack mk-plan-hint">
    <small>Lås de retter, du vil beholde. Brug pilene til at bytte en ret eller rette antallet. Med plus kan du tilføje flere retter på samme dag.</small>
    {d.mode['Indkøb']==='Manuel'&&<small>Du har valgt manuel indkøbsliste. Tilvælg måltiderne under Indkøb.</small>}
   </div>
   {selection&&<EditMeal {...selection} close={()=>choose(undefined)}/>}
  </Box>
  <div className="stack">
   {planned && highlight ? <Box title={planned.date===today()?'I aften':longDay(planned.date)}>
    <div className="stack"><Pic r={highlight} cls="w-picture"/><h3>{highlight.title}</h3><div className="row"><B c="primary" icon="book-open" to="recipe" id={highlight.id+'~'+planned.id}>Se opskrift</B></div></div>
   </Box>:<IllustratedEmpty art="plan" title="Hvad skal vi spise?" actions={<>
    <B c="primary" icon="match-recipe" to="matches">Hvad kan jeg lave?</B><B to="add" icon="book-add">Tilføj opskrift</B>
   </>}>Vælg en dag for at tilføje en ret fra kogebogen. Eller lad dine råvarer afgøre, hvad du skal lave.</IllustratedEmpty>}
   <Shared meals={meals} stock={d.stock}/>
  </div>
 </div>
}

function Domino({dates,meals}:{dates:string[],meals:Meal[]}) {
 const {d,put,go}=useKitchen()
 const [priority,setPriority]=useState(priorities[0])
 const [chosen,setChosen]=useState(d.stock.filter(s=>s.first).map(s=>s.id))
 const [busy,setBusy]=useState(false)
 const [declined,setDeclined]=useState<string[]>([])
 const stock=useMemo(()=>d.stock.map(s=>({...s,first:chosen.includes(s.id)})),[chosen,d.stock])
 const mode=d.mode['Køleskabsdomino']||'Spørg mig'
 const eligible=dates.filter(date=>date>=today())
 const pinned=meals.filter(m=>m.done||m.locked||m.id===d.cook?.mealId||!eligible.includes(m.date))
 const free=eligible.filter(date=>!pinned.some(m=>m.date===date))
 const valid=d.recipes.filter(ready)
 const manual=mode==='Manuel'
 const old=meals.filter(m=>eligible.includes(m.date)).map(m=>m.id===d.cook?.mealId?{...m,locked:true}:m)
 const suggestion=useMemo(()=>{
  if(!free.length || !valid.length || manual) return meals
  const proposed=domino(d.recipes,stock,old,eligible,priority).map(m=>m.id===d.cook?.mealId?meals.find(x=>x.id===m.id)!:m)
  const keep=meals.filter(m=>!eligible.includes(m.date)||!proposed.some(x=>x.id===m.id))
  return [...keep,...proposed].sort((a,b)=>a.date.localeCompare(b.date))
 },[d.recipes,d.cook?.mealId,stock,meals,priority,manual])
 const ask=!manual && mode!=='Automatisk'
 const approved=ask?suggestion.flatMap(m=>declined.includes(m.date)?meals.filter(x=>x.id===m.id):[m]):suggestion
 const unchanged=approved.every(m=>meals.some(x=>m.id===x.id&&m.recipeId===x.recipeId&&m.servings===x.servings)) && meals.length===approved.length
 const missing=needs(d.recipes,approved,stock).filter(shortage)
 async function apply() {
  setBusy(true)
  if(await put({meals:[...d.meals.filter(m=>!dates.includes(m.date)),...approved]},'Madplanen er gemt. Dit lager er uændret.')) go('plan',dates[0])
  else setBusy(false)
 }
 const edit=free.length>0&&valid.length>0&&!manual
 return <div className="split">
  <div className="stack">
   <Box title="Red mit køleskab">
    <div className="stack">
     {manual?<><p>Du har valgt manuel planlægning. Vælg selv ugens retter i madplanen, eller ændr automatikken for at se et forslag.</p><B to="automation" icon="sliders-horizontal">Skift automatik</B></>:
       !free.length?<p>{!eligible.length?'Ugen er gået. Vælg en nyere uge.':'Alle resterende måltider er låst eller tilberedt. Lås en ret op i madplanen for at ændre den.'}</p>:
       !valid.length?<><p>Gem en opskrift med ingredienser og antal personer for at få en plan.</p><B to="add" icon="plus">Tilføj opskrift</B></>:
       <>
        <p>Vælg råvarer til ugens forslag. Låste og tilberedte retter bliver, hvor de er. Dit lager ændres først, når du bekræfter et forbrug.</p>
        <Select label="Prioritér" value={priority} set={setPriority} options={priorities}/>
        {stock.some(s=>s.amount!==0)?<div>
         <h3>Brug først i denne plan</h3>
         <div className="w-shelf">{stock.filter(s=>s.amount!==0).map(s=><label key={s.id} className="line w-row">
          <span className="tileIcon"><FoodIcon name={s.name}/></span>
          <span className="w-copy"><strong>{s.name}</strong><small>{s.confirmed&&s.amount!==null?fmt(s.amount,s.unit)+' tilbage':'Tjek hjemme'} · {s.place}</small></span>
          <input type="checkbox" checked={chosen.includes(s.id)} onChange={e=>setChosen(e.target.checked?[...chosen,s.id]:chosen.filter(id=>id!==s.id))}/>
         </label>)}</div>
        </div>:<p>Du har ingen registrerede råvarer. Forslaget bygger på din kogebog.</p>}
        <div className="row"><B icon="match-recipe" to="matches">Se passende retter</B><B to="fridge" icon="pantry">Vælg andre varer</B></div>
       </>}
     <div className="row"><B icon="meal-plan" to="plan" id={dates[0]}>Se madplan</B></div>
    </div>
   </Box>
   <Shared meals={approved} stock={stock} photo/>
  </div>
  <Box title={edit?'Ugens forslag':'Din uge'}>
   <div className="stack">
    {edit&&<small>{mode==='Automatisk'?'Vælg automatisk planlægning for at udfylde alle ulåste dage med disse retter.':'Fjern fluebenet på de dage, hvor du vil beholde din nuværende plan.'}</small>}
    {suggestion.length>0?<div>{suggestion.map(m=>{
     const r=d.recipes.find(r=>r.id===m.recipeId)
     const previous=meals.find(x=>m.id===x.id&&m.recipeId!==x.recipeId)
     return r&&<div key={m.id} className="line w-row">
      <Pic r={r} cls="w-thumb"/>
      <div className="w-copy"><strong>{r.title}</strong><small>{longDay(m.date)} · {m.servings} pers.{r.demo?' · Eksempel':''}</small>
       {previous&&<small>{declined.includes(m.date)?'Beholder':'Erstatter'} {d.recipes.find(x=>x.id===previous.recipeId)?.title}</small>}</div>
      {edit&&ask&&free.includes(m.date)&&!meals.some(x=>x.id===m.id&&x.recipeId===m.recipeId)&&<label className="w-choice"><input type="checkbox" aria-label={'Medtag '+r.title+' '+longDay(m.date)} checked={!declined.includes(m.date)} onChange={e=>setDeclined(e.target.checked?declined.filter(t=>t!==m.date):[...declined,m.date])}/></label>}
      {(m.locked||m.done||m.id===d.cook?.mealId)&&<Icon name={m.done?'check-circle':'lock'}/>}
     </div>
    })}</div>:<p>Ingen måltider i denne uge.</p>}
    {missing.length>0&&<details><summary className="w-subtle">{missing.length} varer at købe eller tjekke</summary>{missing.map(n=><div key={n.key} className="line"><strong>{n.name}</strong><span>{fmt(n.amount,n.unit)} {n.check?'· Tjek hjemme':''}</span></div>)}</details>}
    {edit&&(unchanged?<p className="callout">Ingen ændringer valgt til madplanen.</p>:<B c="primary" icon="meal-plan" on={()=>void apply()} disabled={busy}>{mode==='Automatisk'?'Planlæg automatisk':'Gem forslag i madplanen'}</B>)}
   </div>
  </Box>
 </div>
}

function Week({generate}:{generate:boolean}){
 const {d,id}=useKitchen()
 const initial=/^\d{4}-\d\d-\d\d$/.test(id)&&Number.isFinite(clock(id).valueOf())?id:weekStart||today()
 const [start,setStart]=useState(monday(initial))
 const dates=useMemo(()=>Array.from({length:7},(_,i)=>offset(start,i)),[start])
 const meals=useMemo(()=>d.meals.filter(m=>dates.includes(m.date)).sort((a,b)=>a.date.localeCompare(b.date)),[dates,d.meals])
 function move(date:string){weekStart=monday(date);setStart(weekStart)}
 return <>
  <Head title={generate?'Køleskabsdomino':'Min madplan'} parent={generate?'plan':undefined} rid={start}/>
  <div className="week">
   <div className="w-controls">
    <div className="w-title">
     <B icon="chevron-left" title="Forrige uge" on={()=>move(offset(start,-7))}/>
     <small aria-live="polite">{weekName(dates)}</small>
     <B icon="chevron-right" title="Næste uge" on={()=>move(offset(start,7))}/>
    </div>
    {start!==monday(today())&&<B c="bare" on={()=>move(today())}>Denne uge</B>}
    {!generate&&<><B to="domino" id={start} icon="domino" c="soft">Køleskabsdomino</B><B to="list" icon="shopping-list" c="primary">Se indkøbsliste</B></>}
   </div>
   {generate?<Domino dates={dates} meals={meals}/>:<Schedule dates={dates} meals={meals}/>}
  </div>
 </>
}
export default function Planning(){
 const {page,id}=useKitchen()
 return page==='matches'?<Matches/>:<Week key={page+id} generate={page==='domino'}/>
}

