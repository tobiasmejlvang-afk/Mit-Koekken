import {useState,useMemo,useId} from 'react'
import {B,Head,Empty,Box,Field,Icon,Meta,Pic,Tile,Check,Select,today,useKitchen} from './ui'
import {type Recipe} from './types'
import {filters,searchIndex,searchRecipes} from './domain/search'
import {examples} from './examples'
import {KitchenFind} from './koekken/ai/KitchenAssist'
import {Assistant,Detail,Version} from './Detail'
import brand from '../brand.json'
import {IllustratedEmpty} from './koekken/KitchenUI'
import {KitchenBadge,KitchenArt} from './koekken/KitchenAssets'
import {recipeBadge,recipeArt,badges} from './koekken/design'
function Favorite({r}:{r:Recipe}){
 const {d,put}=useKitchen()
 return <button aria-pressed={r.favorite} className={'iconbtn fav '+(r.favorite?'on':'')} aria-label={(r.favorite?'Fjern favorit, ':'Tilføj favorit, ')+r.title} onClick={()=>put({recipes:d.recipes.map(x=>x.id===r.id?{...x,favorite:!r.favorite}:x)})}><Icon name="heart"/></button>
}
export function RecipeCard({r,hideBadge=false}:{r:Recipe,hideBadge?:boolean}){
 const badge=!hideBadge&&recipeBadge(r)
 const {go}=useKitchen()
 const titleId=useId()
 return <article data-mk="RecipeCard" className="recipeCard mk-recipe">
  <a aria-labelledby={titleId} href={'#recipe/'+r.id} onClick={e=>{e.preventDefault();go('recipe',r.id)}}>
   <Pic r={r}/>
   <div>
    <h3 id={titleId} className="serif">{r.title||'Uden titel'}</h3>
    <Meta r={r}/>
    {badge&&<div className="mk-cardlabel"><KitchenBadge name={badge}/><span>{badges[badge]}</span></div>}
   </div>
  </a>
  <Favorite r={r}/>
 </article>
}
function Drafts(){
 const {d,go,put}=useKitchen()
 return d.drafts.length?<Box title="Fortsæt en kladde">{d.drafts.map(r=><div key={r.id} className="line"><button className="textlink" onClick={()=>go('editor',r.id)}><Icon name="recipe-draft"/>{r.title||'Uden titel'}</button><B icon="trash-2" title="Slet kladde" on={()=>put({drafts:d.drafts.filter(x=>x.id!==r.id)},'Kladde slettet')}/></div>)}</Box>:null
}
const ways=[
 ['scan','scan-recipe','Scan opskrift','Tag et eller flere billeder af opskriften.'],
 ['file','import-file','Billeder og PDF','Læs fotos eller et dokument på flere sider.'],
 ['link','link','Hent fra et link','Brug en opskrift fra nettet.'],
 ['text','paste-text','Indsæt tekst','Kopiér fra en besked, en note eller en hjemmeside.'],
 ['voice','mic','Indtal opskrift','Fortæl, hvordan du laver retten.'],
 ['new','book-add','Skriv selv','Begynd med en tom opskrift.']
]
let search='',selected:string[]=[],collection='',ordering='Mine først'
function Home({recipes}:{recipes:Recipe[]}){
 const {d,go,put}=useKitchen()
 const meal=d.meals.find(x=>x.date===today()&&!x.done)
 const r=d.cook?.recipe||d.recipes.find(x=>x.id===meal?.recipeId)||recipes[0]
 const label=d.cook?'Fortsæt · trin '+(d.cook.step+1)+' af '+r.steps.length:meal?'På menuen i aften':r?.demo?'Fra eksempelsamlingen':'Fra din kogebog'
 const demo=()=>{put({recipes:[...d.recipes,...examples().filter(x=>!d.recipes.some(y=>y.id===x.id))]},'Eksempler tilføjet');go('home')}
 return <><Head title="Mit køkken" over={new Date().toLocaleDateString('da-DK',{weekday:'long',day:'numeric',month:'long'})}><B c="accent" icon="book-add" to="add">Tilføj</B></Head>
 <section className="homeHero"><div className="heroPhoto">{r?<><Pic r={r} big/>{!d.cook&&<Favorite r={r}/>}</>:<div className="noPic mk-fallback"><KitchenArt name="book" size={230}/></div>}</div>
 <div className="heroCopy"><span className="eyebrow">{r?<><Icon name="cooking-pot"/>{label}</>:brand.name}</span>
 <h2 className="display">{r?r.title:'Hvilken ret skal vi gemme først?'}</h2>
 {r?<><Meta r={{...r,servings:d.cook?.servings??meal?.servings??r.servings}}/><div className="row"><B icon={d.cook?'play':'book-open'} to={d.cook?'cook':'recipe'} id={d.cook?'':r.id+(meal?'~'+meal.id:'')}>{d.cook?'Fortsæt madlavning':'Se opskrift'}</B><button className="textlink" onClick={()=>go('plan')}>Min madplan <Icon name="arrow-right" size={16}/></button></div></>:<><p>Start med en side fra din kogebog, et link eller en opskrift fra hukommelsen.</p><div className="row"><B icon="book-add" to="add">Tilføj opskrift</B><button className="textlink" onClick={demo}>Vis eksempler <Icon name="arrow-right" size={16}/></button></div></>}</div></section>
 <div className="actions"><Tile icon="scan-recipe" title="Scan opskrift" sub="Fra bog, foto eller PDF" on={()=>go('scan')}/><Tile icon="match-recipe" title="Hvad kan jeg lave?" sub="Brug det, du allerede har" on={()=>go('matches')}/><Tile icon="shopping-list" title="Se indkøbsliste" sub="Se, hvad du mangler" on={()=>go('list')}/></div>
 <div className="stack"><Drafts/>
 {recipes.length>1&&<><div className="between"><h2>Fra din kogebog</h2><B c="bare" icon="arrow-right" to="cookbook">Se alle</B></div>
 <div className="quart">{recipes.filter(x=>x.id!==r.id).slice(0,4).map(x=><RecipeCard key={x.id} r={x}/>)}</div></>}
 {!recipes.length?<div className="line"><Icon name="shield-check"/><p className="grow">Dine opskrifter gemmes på enheden. Du vælger selv, om de skal synkroniseres.</p><B c="bare" to="connection">Dine valg</B></div>:<div className="callout between"><div><h3>Giv resterne en ny chance</h3><p>Planlæg ugen med de råvarer, du vil bruge først.</p></div><B to="domino" icon="domino">Køleskabsdomino</B></div>}</div></>
}
function Library({recipes}:{recipes:Recipe[]}){
 const {d,put,go}=useKitchen()
 const [q,setQ]=useState(search),[all,apply]=useState(selected),[group,groupBy]=useState(collection),[more,open]=useState(false),[order,sort]=useState(ordering)
 const [bulk,mark]=useState<string[]>([]),[dest,choose]=useState(''),[mode,multi]=useState(false)
 function update(s:string){setQ(search=s);apply(selected=filters(s))}
 function toggle(f:string){apply(selected=all.includes(f)?all.filter(t=>t!==f):[...all,f])}
 const index=useMemo(()=>searchIndex(recipes),[recipes])
 const visible=useMemo(()=>{
   const results=searchRecipes(group?recipes.filter(x=>x.collection===group):recipes,all,index)
   if(order==='Titel')results.sort((a,b)=>a.title.localeCompare(b.title,'da'))
   if(order==='Kortest tid')results.sort((a,b)=>(a.minutes??Infinity)-(b.minutes??Infinity))
   return results
 },[recipes,group,all,index,order])
 const common=['Favoritter','Under 30 min','Vegetarisk','Frokost','Aftensmad','Morgenmad']
 const tags=Array.from(new Set([...all,...common,...(more?['Mine egne','Eksempler',...recipes.flatMap(r=>r.tags)]:[])]))
 function batch(archive=false){put({recipes:d.recipes.map(x=>bulk.includes(x.id)?archive?{...x,archived:true}:{...x,collection:dest}:x)},archive?'Opskrifter arkiveret':'Samling opdateret');mark([]);multi(false)}
 return <><Head title="Min kogebog"><B c="accent" icon="book-add" to="add">Tilføj</B></Head><div className="stack"><Drafts/>
 <div className="row"><div className="search grow"><Icon name="search"/><input type="search" aria-label="Søg på ret eller råvare" placeholder="Søg på ret eller råvare" value={q} onChange={e=>update(e.target.value)}/></div>
 <B icon="layers" to="collections">Samlinger</B><B icon="filter" on={()=>open(!more)}>Filtre</B><B icon="archive" to="archive">Arkiv</B></div>
 <div className="row tight filters"><button className={'chip '+(!group&&!all.length?'active':'')} aria-pressed={!group&&!all.length} onClick={()=>{update('');groupBy(collection='')}}>Alle</button>
 {group&&<B c="soft" icon="x" on={()=>groupBy(collection='')}>{group}</B>}
 {tags.map(t=><button key={t} aria-pressed={all.includes(t)} className={'chip '+(all.includes(t)?'active':'')} onClick={()=>toggle(t)}>{t==='Favoritter'&&<Icon name="book-heart"/>}{t}{all.includes(t)&&<Icon name="x" size={15}/>}</button>)}</div>
 {more&&<div className="row"><Select label="Sortér" options={['Mine først','Titel','Kortest tid']} value={order} set={s=>sort(ordering=s)}/><Check value={mode} set={multi}>Vælg flere</Check>
 {mode&&<><Select label="Samling" options={['',...d.collections]} value={dest} set={choose}/><B disabled={!bulk.length} on={()=>batch()}>Flyt til samling</B><B disabled={!bulk.length} on={()=>batch(true)}>Arkivér valgte</B></>}</div>}
 {(all.length>0||group)&&<small role="status">{visible.length} fundet · Matcher {([...all,group].filter(Boolean).join(' og '))}</small>}
 {!mode&&<KitchenFind recipes={visible} stock={d.stock} open={id=>go('recipe',id)}/>}
 {visible.length?<div className="quart libraryGrid">{visible.map(r=>mode?<div key={r.id}><Check value={bulk.includes(r.id)} set={on=>mark(on?[...bulk,r.id]:bulk.filter(t=>t!==r.id))}>Vælg {r.title}</Check><RecipeCard r={r}/></div>:<RecipeCard key={r.id} r={r}/>)}</div>:<IllustratedEmpty art="book" title={recipes.length?'Ingen retter matcher':'Ingen opskrifter endnu'}
 actions={recipes.length?<B on={()=>{update('');groupBy(collection='')}}>Ryd filtre</B>:<><B icon="book-add" c="primary" to="add">Tilføj opskrift</B><B icon="scan-recipe" to="scan">Scan opskrift</B></>}>
 {recipes.length?'Prøv et andet søgeord, eller fjern et filter.':'Gem din første opskrift med tekst, et link eller et billede.'}
 </IllustratedEmpty>}
 {d.recipes.some(x=>x.demo)&&<div className="between"><small>Eksempler er mærket særskilt og har illustrative AI-fotos.</small><B on={()=>put({recipes:d.recipes.filter(x=>!x.demo),meals:d.meals.filter(m=>!d.recipes.find(x=>x.id===m.recipeId)?.demo)},'Eksempler og deres måltider fjernet')}>Fjern eksempler</B></div>}
 </div></>
}
export default function Book(){
 const {page,id,d,put,go}=useKitchen(),[name,type]=useState(''),[manage,change]=useState('')
 const recipes=useMemo(()=>d.recipes.filter(x=>!x.archived).sort((a,b)=>Number(!!a.demo)-Number(!!b.demo)),[d.recipes])
 const [key,mealId]=id.split('~'),r=d.recipes.find(x=>x.id===key)
 if(page==='home'||page==='welcome')return <Home recipes={recipes}/>
 if(page==='assistant')return <Assistant/>
 if(page==='cookbook')return <Library recipes={recipes}/>
 if(page==='add')return <><Head title="Tilføj opskrift" parent="home"/><div className="stack"><Drafts/><div className="trio">{ways.map(([dest,icon,title,sub])=><button key={dest} className="way" onClick={()=>go(dest)}><span className="tileIcon"><Icon name={icon} size={24}/></span><h2>{title}</h2><small>{sub}</small></button>)}</div><div className="callout between"><div><h3>Har du kun en idé?</h3><p>Giv Køkkenchefen dine råvarer og tiden, du har til rådighed.</p></div><B c="primary" icon="sparkles" to="assistant">Få et forslag</B></div></div></>
 if(page==='archive')return <><Head title="Arkiv" parent="cookbook"/><Box title="Arkiverede opskrifter">{!d.recipes.some(x=>x.archived)&&<p>Arkivet er tomt. Du kan arkivere en ret fra opskriften.</p>}{d.recipes.filter(x=>x.archived).map(x=><div className="line" key={x.id}><Pic r={x} cls="thumb"/><button className="grow" onClick={()=>go('recipe',x.id)}><b>{x.title}</b><br/>{x.source}</button><B icon="undo-2" on={()=>put({recipes:d.recipes.map(a=>a.id===x.id?{...a,archived:false}:a)},'Opskrift gendannet')}>Gendan</B></div>)}</Box></>
 if(page==='collections')return <><Head title="Mine samlinger" parent="cookbook"/><div className="stack"><div className="trio">{d.collections.map(s=>{const items=recipes.filter(x=>x.collection===s);return <div className="way" key={s}><button className="stack" onClick={()=>{collection=s;search='';selected=[];go('cookbook')}}>{items.length?<Pic r={items.find(x=>x.photos.length)||items[0]} cls="crop"/>:<KitchenArt name={recipeArt(s)}/>}<h2>{s}</h2><small>{items.length} opskrifter</small></button><B icon="pencil" on={()=>change(manage===s?'':s)}>Vælg retter</B>{manage===s&&<>{recipes.map(x=><Check key={x.id} value={x.collection===s} set={v=>put({recipes:d.recipes.map(y=>y.id===x.id?{...y,collection:v?s:''}:y)},'Samling opdateret')}>{x.title}</Check>)}<B icon="trash-2" on={()=>put({collections:d.collections.filter(t=>t!==s),recipes:d.recipes.map(x=>x.collection===s?{...x,collection:''}:x)},'Samling fjernet')}>Fjern samling</B></>}</div>})}</div>
 <Box title="Ny samling"><div className="row"><Field label="Navn" value={name} set={type}/><B disabled={!name.trim()||d.collections.includes(name.trim())} on={()=>{put({collections:[...d.collections,name.trim()]},'Ny samling oprettet');change(name.trim());type('')}} c="primary" icon="plus">Opret samling</B></div></Box></div></>
 if(!r)return <Empty title="Opskriften er ikke tilgængelig"><B to="cookbook">Til kogebogen</B></Empty>
 return page==='version'?<Version r={r}/>:<Detail r={r} mealId={mealId}/>
}

