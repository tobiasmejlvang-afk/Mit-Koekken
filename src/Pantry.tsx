import {homeAnswer,CheckAtHome} from './koekken/CheckAtHome'
import {useState,Fragment} from 'react'
import {IllustratedEmpty,IngredientRow,PantryItem} from './koekken/KitchenUI'
import {KitchenArt,KitchenIcon} from './koekken/KitchenAssets'
import {recipeArt} from './koekken/design'
import {B,Head,Box,Field,Num,Icon,Pic,Check,Select,upsert,useKitchen} from './ui'
import {type Stock,emptyStock,uid,type Need} from './types'
import {fmt,needs,department} from './domain'
const places=['Køleskab','Fryser','Skab']
function Ingredient(){
 const {d,put,go,id,back}=useKitchen()
 const old=d.stock.find(x=>x.id===id)
 const [s,set]=useState<Stock>(()=>old||{...emptyStock(),confirmed:true}),[err,error]=useState('')
 function patch(ch:Partial<Stock>){error('');set({...s,...ch})}
 function save(){
 if(!s.name.trim())return error('Skriv navnet på råvaren.')
 if(s.amount!==null&&s.amount<0)return error('Angiv en restmængde på nul eller mere.')
 if(s.amount!==null&&!s.unit.trim())return error('Vælg eller skriv en enhed, fx stk.')
 put({stock:upsert(d.stock,{...s,name:s.name.trim(),updated:Date.now(),confirmed:s.amount!==null&&s.confirmed})},'Råvaren er gemt')
 back('fridge')
 }
 return <><Head title="Råvare" parent="fridge"/><div className="half"><Box title={old?'Redigér råvare':'Registrér råvare'}><div className="stack">
 <Field label="Navn" value={s.name} set={name=>patch({name})} holder="Fx mælk"/>
 <div className="half"><Num label="Tilbage i pakken" value={s.amount} set={amount=>patch({amount})}/><label>Enhed<input list="units" value={s.unit} onChange={e=>patch({unit:e.target.value})} placeholder="Fx ml"/></label></div>
 <datalist id="units">{['g','kg','ml','dl','l','stk','spsk','tsk','fed'].map(x=><option key={x}>{x}</option>)}</datalist>
 <Num label={'Hel pakning'+(s.unit?' i '+s.unit:'')+' (valgfrit)'} value={s.pack} set={pack=>patch({pack})}/>
 <Check value={s.confirmed&&s.amount!==null} set={confirmed=>{if(s.amount===null)error('Angiv først restmængden.');else patch({confirmed})}}>Jeg har bekræftet restmængden</Check>
 <Select label="Placering" value={s.place} options={places} set={place=>patch({place})}/>
 <Field label="Dato fra emballagen" value={s.date} type="date" set={date=>patch({date})}/>
 <Check value={s.first} set={first=>patch({first})}>Brug først</Check>
 {err&&<p role="alert" className="callout warn">{err}</p>}
 <B c="primary" icon="check" on={save}>Gem råvare</B>{old&&<B icon="trash-2" on={()=>{put({stock:d.stock.filter(x=>x.id!==s.id)},'Varen er fjernet');go('fridge')}}>Fjern vare</B>}</div></Box>
 <aside className="stack"><div className="mk-empty"><KitchenArt name={recipeArt(s.name)==='book'?'scale':recipeArt(s.name)} size={195}/></div><div className="callout"><h3>Er du usikker på mængden?</h3><p>Lad restmængden stå tom. Varen vises under Tjek hjemme. Vi trækker kun bekræftede rester fra indkøbslisten.</p></div></aside></div></>
}
function Fridge(){
 const {d,go,put}=useKitchen(),[p,place]=useState('Alle')
 const items=d.stock.filter(x=>x.place===p||p==='Alle').sort((a,b)=>Number(b.first)-Number(a.first)||a.name.localeCompare(b.name,'da'))
 const first=d.stock.filter(x=>x.first&&x.amount!==0).map(x=>x.name),unknown=d.stock.filter(x=>!x.confirmed)
 return <><Head title="Mit køleskab"><div className="row"><B icon="plus" to="ingredient">Tilføj vare</B><B c="primary" icon="scan-fridge" to="fridgeScan">Scan køleskab</B></div></Head>
 <div className="split"><Box title="Mine råvarer"><div className="row tight">{['Alle',...places].map(x=><button key={x} className={'chip '+(p===x?'active':'')} aria-pressed={p===x} onClick={()=>place(x)}>{x==='Fryser'?<KitchenIcon name="freezer"/>:x==='Skab'?<KitchenIcon name="pantry"/>:null}{x} ({d.stock.filter(s=>s.place===x||x==='Alle').length})</button>)}</div>
 {items.map(x=><PantryItem key={x.id} item={x} edit={()=>go('ingredient',x.id)}
   toggle={()=>put({stock:upsert(d.stock,{...x,first:!x.first})},x.first?'Markering fjernet':'Brug først')}/> )}
 {!items.length&&<IllustratedEmpty art={p==='Skab'?'pantry':'fridge'} title={p==='Alle'?'Her er tomt endnu':'Ingen varer her'}
   actions={<><B to="ingredient" icon="plus">Registrér en råvare</B>{p!=='Alle'&&<B on={()=>place('Alle')}>Vis alle varer</B>}</>}>
   Tilføj varer manuelt eller brug Scan køleskab. Angiv, hvor meget der er tilbage.
 </IllustratedEmpty>}</Box>
 <aside className="stack"><Box title="Brug først"><div className="stack">{d.stock.length>0&&<KitchenArt name="pantry" size={138}/>}<p>{first.length?'Find en ret med '+first.join(', ')+'.':'Tryk på timeglasset ved de varer, du gerne vil bruge først.'}</p><div className="row"><B c="primary" icon="match-recipe" to="matches">Hvad kan jeg lave?</B><B icon="domino" to="domino">Red mit køleskab</B></div></div></Box>
 {!!unknown.length&&<Box title="Tjek hjemme">{unknown.map(x=><div key={x.id} className="line"><KitchenIcon name="check-home"/>{x.name}<B to="ingredient" id={x.id}>Angiv mængde</B></div>)}</Box>}</aside></div></>
}
function Amount({item}:{item:Need}){
 const {d,go}=useKitchen(),[pack,set]=useState(item.pack??null)
 return <><Head title="Hvorfor denne mængde?" parent="list"/><div className="split"><Box title={item.name}><div className="stack">
 {item.sources.map((s,i)=>{const meal=d.meals.find(x=>x.id===s.id),r=d.recipes.find(x=>x.id===meal?.recipeId)
 return <div key={i} className="line">{r&&<Pic r={r} cls="thumb"/>}{r?<button className="textlink grow" onClick={()=>go('recipe',r.id+'~'+meal!.id)}>{s.title} · {meal!.servings} pers.</button>:s.title}<b>{fmt(s.amount,item.unit)||'Efter behov'}</b></div>})}
 <div className="between"><b>Samlet behov</b><b>{fmt(item.total,item.unit)||'Efter behov'}</b></div>
 <div className="between">Bekræftet på lager<b>− {fmt(item.used,item.unit)}</b></div>
 <div className="callout between"><h2>På listen</h2><h2>{fmt(item.amount,item.unit)||'Efter behov'}</h2></div>
 {item.check&&<div className="callout warn">Tjek hjemme · Kontrollér mængde og enheder.</div>}</div></Box>
 <div className="stack"><Box title="Pakningsforslag"><div className="stack"><KitchenArt name="scale" size={92}/><Num label={'Pakningsstørrelse i '+(item.unit||'stk.')} value={pack} set={set}/>
 {pack&&item.amount!=null?<strong>{Math.ceil(item.amount/pack)} pakker à {fmt(pack,item.unit)}</strong>:<small>Angiv størrelsen for at se antal pakker. Behovet på listen ændres ikke.</small>}
 <B to="fridge" icon="pencil">Ret beholdning</B></div></Box><B icon="arrow-left" to="list" c="primary">Tilbage til listen</B></div></div></>
}
export default function Pantry(){
 const {page,id,d,put,go}=useKitchen()
 const [name,type]=useState(''),[own,custom]=useState(false)
 if(page==='ingredient')return <Ingredient/>
 if(page==='fridge')return <Fridge/>
 const mode=d.mode['Indkøb']||'Spørg mig',include=mode!=='Manuel'||d.mode.planList==='yes'
 const meals=d.meals.filter(m=>!m.done&&(!m.date||include)),rows=needs(d.recipes,meals,d.stock),list=rows.filter(x=>x.amount!==0)
 const chosen=rows.find(x=>x.key===id)
 if(page==='amount'&&chosen)return <Amount item={chosen}/>
 const complete=(x:Need)=>(d.checks[x.key]??-1)>=(x.amount??0)
 const shopping=list.filter(x=>homeAnswer(x,d)!==true)
 const count=shopping.length+d.manual.length,done=shopping.filter(complete).length+d.manual.filter(x=>x.checked).length
 const groups=[...new Set([...list.map(x=>x.department),...d.manual.map(x=>department(x.name))])]
 function add(){if(!name.trim())return;put({manual:[...d.manual,{id:uid(),name:name.trim(),checked:false}]},'Vare tilføjet');type('')}
 function toggle(x:Need){const checks={...d.checks};if(complete(x))delete checks[x.key];else checks[x.key]=x.amount??0;put({checks})}
 return <><Head title="Indkøbsliste"><B on={()=>custom(!own)} icon="basket-add" c="primary">Tilføj vare</B></Head><div className="stack">
 <Box title={done+' af '+count+' varer i kurven'} tools={<KitchenIcon name="shopping-list" size={24}/>}><div className="strip"><i style={{width:(count?done/count*100:0)+'%'}}/></div></Box>
 {(own||(!count&&!list.length))&&<form className="card row" onSubmit={e=>{e.preventDefault();add()}}><KitchenArt name="basket" size={64}/><label className="grow">Egen vare<input autoFocus={own} value={name} onChange={e=>type(e.target.value)} placeholder="Fx 250 g kaffe"/></label><button className="btn primary" disabled={!name.trim()}>Tilføj</button></form>}
 {mode==='Manuel'&&<Check value={include} set={yes=>put({mode:{...d.mode,planList:yes?'yes':'no'}})}>Medtag madplanen</Check>}
 {!!groups.length&&<div className="half">{groups.map(group=><Box key={group} title={group}>
 {list.filter(x=>x.department===group).map(x=>
  <Fragment key={x.key}><IngredientRow name={x.name} checked={complete(x)} onChange={homeAnswer(x,d)===true?undefined:()=>toggle(x)}
   amount={<button className="textlink" onClick={()=>go('amount',x.key)} aria-label={'Se beregning for '+x.name+' '+fmt(x.amount,x.unit)}>
    {fmt(x.amount,x.unit)||'Efter behov'} <KitchenIcon name="amount-detail" size={19}/>
   </button>}>

   {x.used>0&&<small className="more">{fmt(x.used,x.unit)} dækket af lageret</small>}
   {d.checks[x.key]!=null&&!complete(x)&&x.amount!=null&&<small className="more">Ekstra behov · {fmt(x.amount-d.checks[x.key],x.unit)}</small>}
  </IngredientRow>{x.check&&<CheckAtHome item={x}/>}</Fragment>)}
 {d.manual.filter(x=>department(x.name)===group).map(x=>
  <IngredientRow key={x.id} name={x.name} checked={x.checked}
   onChange={checked=>put({manual:upsert(d.manual,{...x,checked})})}
   amount={<B title={'Fjern '+x.name} icon="trash-2" c="bare" on={()=>put({manual:d.manual.filter(a=>a.id!==x.id)},'Egen vare fjernet')}/>}/>
 )}</Box>)}</div>}
 {!count&&!list.length&&<IllustratedEmpty art="shopping-pad" title={rows.length&&!rows.some(x=>x.check)?'Du har allerede det hele på lager.':'Indkøbslisten er tom'}
   actions={<B to="cookbook">Åbn kogebog</B>}>Vælg en opskrift eller planlæg ugens måltider.</IllustratedEmpty>}
 {rows.some(x=>x.check&&homeAnswer(x,d)===null)&&<div className="callout warn between"><div><h3>Tjek hjemme</h3><p>Kontrollér usikre mængder og forskellige enheder før indkøb.</p></div><B to="fridge">Se lager</B></div>}
 {rows.some(x=>x.amount===0)&&<details className="card"><summary>Dækket af lageret</summary>{rows.filter(x=>x.amount===0).map(x=><div className="line" key={x.key}>{x.name}<B to="amount" id={x.key}>{fmt(x.used,x.unit)}</B></div>)}</details>}
 <Box title="Retter på listen" tools={<B to="plan" icon="meal-plan">Madplan</B>}>
 {meals.map(m=>{const r=d.recipes.find(x=>x.id===m.recipeId)!;return <div className="line" key={m.id}><Pic r={r} cls="thumb"/><button className="grow" onClick={()=>go('recipe',r.id+'~'+m.id)}><b>{r.title}</b><br/><small>{m.servings} pers. {m.date&&' · '+new Date(m.date+'T12:00').toLocaleDateString('da-DK')}</small></button>{m.id===d.cook?.mealId?<B icon="play" to="cook">I gang</B>:m.locked?<B icon="lock" to="plan" id={m.date}>Låst</B>:<B icon="x" on={()=>put({meals:d.meals.filter(x=>x.id!==m.id)},'Rettens bidrag er fjernet')}>{m.date?'Fjern fra madplan':'Fjern ret'}</B>}</div>})}
 <B c="bare" to="cookbook" icon="plus">Vælg flere retter</B></Box>
 {!!done&&<B icon="undo-2" on={()=>put({checks:Object.fromEntries(Object.entries(d.checks).filter(([k])=>k.startsWith('home:'))),manual:d.manual.map(x=>({...x,checked:false}))},'Krydser nulstillet')}>Nulstil afkrydsninger</B>}
 </div></>
}

