import {useState,useRef} from 'react'
import {B,Box,Icon,Check,Empty,Field,Head,Modal,Num,Select,swap,upsert,useKitchen,amount} from './ui'
import {parseIngredient,suggestTags} from './domain'
import {type Ingredient,type Recipe,blank} from './types'
import {Photos} from './Photos'
function RowTools({i,len,move,del}:{i:number,len:number,move:(k:number)=>void,del:()=>void}){return <div className="row tight">{i>0&&<B icon="chevron-up" title="Flyt op" on={()=>move(i-1)}/>}{i<len-1&&<B icon="chevron-down" title="Flyt ned" on={()=>move(i+1)}/>}<B title="Fjern række" c="bare" icon="x" on={del}/></div>}
function itemText(x:Ingredient){return [amount(x),x.name,x.note?', '+x.note:''].filter(Boolean).join(' ').replace(' ,',',')}
function IngredientField({x,change,i}:{x:Ingredient,change:(v:Ingredient)=>void,i:number}){
 const [active,set]=useState(false),[s,raw]=useState(''),original=useRef(x.raw)
 function update(p:Partial<Ingredient>){change({...x,...p})}
 return <div className="grow">
 <input aria-label={'Ingrediens '+(i+1)} value={active?s:itemText(x)} placeholder="Fx 1½ dl mælk" onFocus={()=>{original.current=x.raw;raw(itemText(x));set(true)}} onBlur={()=>set(false)} onChange={e=>{raw(e.target.value);const v=parseIngredient(e.target.value);change({...v,group:x.group,raw:original.current||v.raw,...(x.fixed?{fixed:true}:{})})}}/>
 <details open={x.uncertain||undefined}><summary>{x.uncertain?'Kontrollér mængde':'Mængde, gruppe og note'}</summary><div className="stack">
 {x.raw&&<small>Oprindelig linje · {x.raw}</small>}
 <div className="half"><Num label="Mængde" value={x.amount} set={amount=>update({amount,uncertain:false})}/><Num label="Op til" value={x.max??null} set={max=>update({max:max??undefined})}/></div>
 <div className="half"><Field label="Enhed" value={x.unit} set={unit=>update({unit})}/><Field label="Råvare" value={x.name} set={name=>update({name})}/></div>
 <div className="half"><Field label="Gruppe" value={x.group} set={group=>update({group})} holder="Fx Sauce"/><Field label="Tilberedningsnote" value={x.note} set={note=>update({note})}/></div>
 <div className="half"><Num label="Pakningsstørrelse" value={x.pack??null} set={pack=>update({pack:pack||undefined})}/><Field label="Enhed i pakken" value={x.packUnit||''} holder="Fx g" set={packUnit=>update({packUnit})}/></div><Check value={!!x.fixed} set={fixed=>update({fixed})}><Icon name="fixed-amount"/>Fast mængde ved portionsskift</Check>
 {x.uncertain&&<B on={()=>update({uncertain:false})}>Bekræft linje</B>}</div></details></div>
}
export default function Editor(){
 const {id,d,page,go,put,save}=useKitchen()
 const stored=d.recipes.find(x=>x.id===id),draft=d.drafts.find(x=>x.id===id)
 const [fallback]=useState(()=>blank()),[problem,error]=useState(''),[duplicate,warn]=useState(false),[expanded,expand]=useState(page==='gallery')
 const full=draft||stored||fallback, gallery=page==='gallery'
 const [tags,list]=useState(full.tags.join(', ')),[batch,batchText]=useState({text:'',rows:[] as Ingredient[]})
 const [pendingPhotos,countPhotos]=useState(0)
 const busy=pendingPhotos>0
 const photoBusy=(on:boolean)=>countPhotos(n=>Math.max(0,n+(on?1:-1)))
 // Unsplit lines are already part of the persisted draft. Hide only the same rows
 // in this editor while the paste field is active. Reopening shows ordinary rows.
 const pending=batch.rows.length&&batch.rows.every((row,i)=>full.ingredients[full.ingredients.length-batch.rows.length+i]===row)?batch.rows:[]
 const r=pending.length?{...full,ingredients:full.ingredients.slice(0,-pending.length)}:full
 const current=useRef(r);current.current=r
 const update=(p:Partial<Recipe>,rows=pending)=>{
   const next={...current.current,...p,updated:Date.now()}
   current.current=next
   put({drafts:upsert(d.drafts,rows.length?{...next,ingredients:[...next.ingredients,...rows]}:next)})
 }
 function changeBatch(text:string){
   const rows=text.split('\n').filter(line=>line.trim()).map(line=>parseIngredient(line))
   batchText({text,rows})
   update({},rows)
 }
 if(!stored&&!draft&&id)return <Empty title="Kladden er afsluttet"><B to="cookbook">Åbn kogebog</B></Empty>
 const dupe=d.recipes.find(x=>x.id!==r.id&&x.title.localeCompare(r.title.trim(),'da',{sensitivity:'base'})===0)
 const suggestions=suggestTags(r).filter(x=>!r.tags.includes(x))
 function commit(sure=false){
 if(!r.title.trim()){error('Giv opskriften en titel.');document.querySelector<HTMLInputElement>('#title')?.focus();return}
 if(dupe&&!sure){warn(true);return}
 if(busy){error('Vent, mens dine billeder gemmes.');return}
 const ingredients=full.ingredients.filter(x=>x.name.trim())
 const allSteps=r.steps.filter(x=>x.text.trim()||x.photos.length)
 if(ingredients.some(x=>x.max!=null&&x.amount!=null&&x.max<x.amount)){error('Den øverste mængde i et interval skal være størst.');return}
 if(full.ingredients.some(i=>!i.name.trim()&&i.amount!==null)){error('Der mangler et råvarenavn ved en mængde.');return}
 save({...r,title:r.title.trim(),ingredients,steps:allSteps,collection:r.collection.trim()})
 }
 function addLines(){batchText({text:'',rows:[]})}
 const photos=<Box title={gallery?'Opskriftens billeder':'Forsidebillede'}><Photos items={r.photos} set={photos=>update({photos})} onBusy={photoBusy} label="forsidebillede" cover/></Box>
 const tools=<div className="stack"><B disabled={busy} on={()=>commit()} c="primary" icon="save">{gallery?'Gem billeder':'Gem opskrift'}</B><B disabled={busy} on={()=>{update({});go('cookbook')}} icon="recipe-draft">Gem som kladde</B>{problem&&<div role="alert" className="callout warn">{problem}</div>}</div>
 const stepBox=<Box title="Fremgangsmåde"><div className="stack">{r.steps.map((x,i)=>{
 const change=(p:Partial<typeof x>)=>update({steps:current.current.steps.map((a,k)=>i===k?{...a,...p}:a)})
 return <div key={i} className="stepEdit"><div className="between"><b>Trin {i+1}</b><fieldset disabled={busy} style={{padding:0,margin:0,border:0}}><RowTools i={i} len={r.steps.length} move={k=>update({steps:swap(r.steps,i,k)})} del={()=>update({steps:r.steps.filter((_,k)=>k!==i)})}/></fieldset></div>
 {x.uncertain&&<div className="callout warn">Kontrollér dette trin i kilden. <B on={()=>change({uncertain:false})}>Bekræft trin</B></div>}
 <textarea aria-label={'Trin '+(i+1)} value={x.text} onChange={e=>change({text:e.target.value})}/>
 <details open={expanded||!!x.photos.length||undefined}><summary>Billeder til trin {i+1} ({x.photos.length})</summary><Photos label={'trin '+(i+1)} items={x.photos} set={photos=>change({photos})} onBusy={photoBusy}/></details></div>
 })}
 <B icon="plus" on={()=>update({steps:[...r.steps,{text:'',photos:[]}]})}>Tilføj trin</B></div></Box>
 return <><Head title={gallery?'Billeder':stored?'Redigér opskrift':'Skriv en opskrift'} parent={stored?'recipe':'add'} rid={stored?.id} over={draft?'Kladde · gemmes automatisk':undefined}><B disabled={busy} on={()=>commit()} icon="save" c="primary">Gem</B></Head>
 {gallery?<div className="split"><div className="stack">{photos}{tools}</div>{stepBox}</div>:<div className="split"><div className="stack">
 <Box title="Om retten"><div className="stack"><label>Titel<input id="title" value={r.title} onChange={e=>update({title:e.target.value})} placeholder="Hvad hedder retten?" aria-invalid={!!problem&&!r.title.trim()}/></label>
 <div className="trio"><Num label="Personer" value={r.servings} set={servings=>update({servings})} whole/><Num label="I alt, min." value={r.minutes} set={minutes=>update({minutes})}/><Num label="Heraf klargøring" value={r.prep} set={prep=>update({prep})}/></div>
 <Field label="Kilde" value={r.source} set={source=>update({source})} holder="Bog, link eller egne noter"/>
 {(r.sourceText||r.sourceImages?.length)&&<details><summary>Se den oprindelige kilde</summary><p className="pre">{r.sourceText}</p>{r.sourceImages?.map((s,i)=><img src={s} alt={'Side '+(i+1)} key={i}/>)}</details>}</div></Box>
 <Box title="Ingredienser"><div className="stack">
 {r.ingredients.map((x,i)=><div className="row alignTop" key={i}><IngredientField x={x} i={i} change={v=>update({ingredients:r.ingredients.map((a,k)=>i===k?v:a)})}/><RowTools i={i} len={r.ingredients.length} move={k=>update({ingredients:swap(r.ingredients,i,k)})} del={()=>update({ingredients:r.ingredients.filter((_,k)=>k!==i)})}/></div>)}
 <B icon="plus" on={()=>update({ingredients:[...r.ingredients,{...parseIngredient(''),group:r.ingredients.at(-1)?.group||''}]})}>Tilføj ingrediens</B>
 <details><summary>Indsæt flere linjer</summary><label>Én ingrediens pr. linje<textarea value={batch.text} onChange={e=>changeBatch(e.target.value)}/></label><B on={addLines} disabled={!pending.length}>Fordel på linjer</B></details>
 </div></Box>{stepBox}</div>
 <aside className="stack">{photos}<Box title="I kogebogen"><div className="stack">
 <Field label="Kategori og mærker" value={tags} set={v=>{list(v);update({tags:v.split(',').map(a=>a.trim()).filter(Boolean)})}} holder="Adskil med komma"/>
 {!!suggestions.length&&<div className="row"><small>Forslag</small>{suggestions.map(t=><B key={t} c="soft" icon="plus" on={()=>{list([...r.tags,t].join(', '));update({tags:[...r.tags,t]})}}>{t}</B>)}</div>}
 <label>Samling<input list="collections" value={r.collection} onChange={e=>update({collection:e.target.value})} placeholder="Valgfrit"/></label><datalist id="collections">{d.collections.map(s=><option key={s}>{s}</option>)}</datalist>
 <Select label="Sværhedsgrad" value={r.difficulty} set={difficulty=>update({difficulty})} options={['','Let','Mellem','Krævende']}/>
 <Field label="Smag" value={r.taste} set={taste=>update({taste})}/>
 <Check value={r.favorite} set={favorite=>update({favorite})}>Favorit</Check>
 <label>Mine noter<textarea value={r.notes} onChange={e=>update({notes:e.target.value})}/></label>{tools}
 </div></Box></aside></div>}
 {duplicate&&dupe&&<Modal title="Mulig dublet" close={()=>warn(false)}><p><Icon name="duplicate-review"/> Du har allerede gemt “{dupe.title}”. Vil du beholde begge?</p><B to="recipe" id={dupe.id}>Åbn eksisterende</B><B on={()=>commit(true)} c="primary">Behold begge</B></Modal>}</>
}

