import {useMemo,useState} from 'react'
import {B,Icon,Ingredients,Meta,Pic,useKitchen} from './ui'
import {KitchenArt,type ArtId} from './koekken/KitchenAssets'
import {dishIndex,dishTerms,savedDishes} from './domain/dishSearch'
import {dishIdeas,type DishIdea} from './domain/dishIdeas'
import {lower} from './domain/units'
import './dish.css'

type Saved=ReturnType<typeof savedDishes>[number]
type Choice={saved:Saved}|{local:DishIdea}
const art:Record<string,ArtId>={tomat:'tomato',creme:'bowl',ristet:'pan',ovn:'pot',citron:'lemon',karry:'pot',urte:'basil',ild:'chilli',enkel:'board'}
const compact=(list:string[])=>list.map(lower).join(' · ')
const neutral={}

// A large collection may contain hundreds of partial matches. Mount only
// ten cards on demand instead of fetching all thumbnails in a closed panel.
function PartialDishes({hits}:{hits:Saved[]}){
 const [open,toggle]=useState(false),[count,expand]=useState(10)
 return <details className="mk-nearby" onToggle={e=>toggle(e.currentTarget.open)}>
  <summary>Delvise match i kogebogen ({hits.length})</summary>
  {open&&<><div className="mk-dish-grid">{hits.slice(0,count).map(hit=><SavedDish key={hit.r.id} hit={hit}/>)}</div>
   {count<hits.length&&<B on={()=>expand(count+10)}>Vis flere delvise match</B>}</>}
 </details>
}

function SavedDish({hit}:{hit:Saved}){
 const {go}=useKitchen()
 const {r,matched,missing}=hit
 return <article className="card mk-dish" data-mk="DishSaved">
  <div className="between"><span className="eyebrow"><Icon name="book-open" size={16}/>Fra din kogebog</span><Pic r={r} cls="thumb"/></div>
  <h3 className="serif">{r.title}</h3>
  <Meta r={r}/>
  {!!matched.length&&<p>Matcher {compact(matched)}</p>}
  {!!missing.length&&<small className="mk-caution">Ikke fundet i opskriften · {compact(missing)}</small>}
  <B c="primary" icon="book-open" on={()=>go('recipe',r.id)}>Se opskrift</B>
 </article>
}

function IdeaCard({item}:{item:DishIdea}){
 const {edit}=useKitchen()
 const {recipe:r,description,style}=item
 return <article className="card mk-dish" data-mk="DishIdea">
  <div className="between"><span className="eyebrow"><Icon name="sparkles" size={16}/>Lokalt forslag</span>
   <KitchenArt name={art[style]} size={64}/>
  </div>
  <h3 className="serif">{r.title}</h3>
  <Meta r={r}/>
  <p>{description}</p>
  <div className="mk-dish-foods">{compact(r.ingredients.map(i=>i.name))}</div>
  <details>
   <summary>Ingredienser og trin</summary>
   <Ingredients list={r.ingredients}/>
   <ol>{r.steps.map(({text},i)=><li key={i}>{text}</li>)}</ol>
  </details>
  <B c="primary" icon="book-open" on={()=>edit(r)}>Gennemgå forslag</B>
 </article>
}

// Balance the last two pages (4 results → 2 + 2, 7 → 3 + 2 + 2).
function batches(items:Choice[]){
 const rows:Choice[][]=[]
 for(let i=0;i<items.length;){
  const count=items.length-i===4?2:3
  rows.push(items.slice(i,i+count))
  i+=count
 }
 return rows
}
export function DishResults({query,page,show}:{query:string,page:number,show:(i:number)=>void}){
 const {d}=useKitchen()
 const prefs=d.mode['Køkkenchefen']==='Manuel'||d.mode['Smags-DNA']==='Manuel'?neutral:d.preferences
 const index=useMemo(()=>dishIndex(d.recipes),[d.recipes])
 const {terms,groups,generated,partial}=useMemo(()=>{
  const terms=dishTerms(query)
  const hits=terms.length?savedDishes(index,terms,d.stock):[]
  const generated=dishIdeas(query,prefs,terms,d.stock)
  const exact=hits.filter(h=>!h.missing.length)
  const partial=hits.filter(h=>h.missing.length)
  const seen=new Set(exact.map(h=>lower(h.r.title)))
  const locals=generated.ideas.filter(h=>!seen.has(lower(h.recipe.title)))
  const choices:Choice[]=[]
  // Include a saved match first and keep room for new recipes in the same round.
  for(let i=0;i<exact.length||2*i<locals.length;i++){
   if(exact[i])choices.push({saved:exact[i]})
   for(const local of locals.slice(2*i,2*i+2))choices.push({local})
  }
  if(!choices.length)for(const saved of partial)choices.push({saved})
  return {terms,groups:batches(choices),generated,partial:exact.length||locals.length?partial:[]}
 },[index,query,prefs,d.stock])
 const current=Math.min(page,Math.max(0,groups.length-1))
 const row=groups[current]??[]
 const more=current+1<groups.length
 return <section className="stack mk-choices" aria-label="Resultater fra Køkkenchefen">
  <div className="between">
   <h2 aria-live="polite" aria-atomic="true">{row.length?row.length===1?'Et forslag':row.length+' forslag':'Ingen sikre match'}
    {groups.length>1&&<small> · Runde {current+1} af {groups.length}</small>}
   </h2>
   {groups.length>1&&<div className="row">
    {current>0&&<B c="bare" on={()=>show(current-1)}>Forrige</B>}
    <B icon="refresh-cw" c="primary" on={()=>show(more?current+1:0)}>{more?'Prøv igen':'Vis de første igen'}</B>
   </div>}
  </div>
  {!!terms.length&&<div className="mk-dish-terms">{terms.map(t=><span className={'pill'+(t.startsWith('Uden ')?' warn':'')} key={t}>{t}</span>)}</div>}
  {terms.includes('Kun fra lager')&&<small>Jeg tæller kun råvarer med bekræftet mængde og passende enhed. {row.length?'Kontrollér det valgte antal personer, når du åbner retten.':''}</small>}
  {!!generated.unknown.length&&generated.ideas.length>0&&<p className="callout warn">De lokale forslag tager ikke højde for {compact(generated.unknown)}. Du kan tilpasse dem i editoren.</p>}
  {!row.length&&<p className="callout">{generated.message||'Prøv at ændre et af dine ønsker.'}</p>}
  {!!row.length&&<div className="mk-dish-grid">{row.map(item=>'saved'in item?<SavedDish key={item.saved.r.id} hit={item.saved}/>:<IdeaCard key={item.local.recipe.id} item={item.local}/>)}</div>}
  {row.some(i=>'local'in i)&&<small>Forslagene laves på enheden. Tjek ingredienser og tider, før du gemmer. »Gennemgå forslag« åbner en kladde.</small>}
  {partial.length>0&&<PartialDishes key={query} hits={partial}/>}
 </section>
}
