import {useMemo,useRef,useState} from 'react'
import {Icon} from '../ui'
import {parseRecipe} from '../domain'
import {emptyStock,type Recipe,type Stock} from '../types'
import {places} from './Capture'
import {normalized,quantityText,quantityValue,type Finding} from './labels'
import type {Page} from './media'

function Photos({pages}:{pages:Page[]}) {
  const [index,show]=useState(0)
  const [zoom,setZoom]=useState(false)
  const page=pages[index]||pages[0]
  if(!page)return null
  return <div className="stack">
    <div className="between">
      <h2>{pages.length>1?'Dine billeder':'Dit billede'}</h2>
      <button className="btn outline" aria-pressed={zoom} onClick={()=>setZoom(!zoom)}><Icon name="zoom-in"/>{zoom?'Vis hele':'Forstør'}</button>
    </div>
    {pages.length>1&&<div className="row">{pages.map((p,i)=><button className={'chip '+(i===index?'active':'')} aria-pressed={i===index} key={p.id} onClick={()=>show(i)}>Side {i+1}</button>)}</div>}
    <div className={'scanPhoto'+(zoom?' zoom':'')} tabIndex={zoom?0:undefined}><img src={zoom?page.src:page.preview} alt={page.name}/></div>
  </div>
}

export type ReviewState={original:string,current:string,source:string,doubt:string[],pages:Page[],via:string}
type ReviewProps={item:ReviewState,change:(text:string)=>void,edit:(r:Recipe)=>void,go:(page:string,id?:string)=>void,recipes:Recipe[]}
const temp=/°|grader|ovn.{0,15}\d|[?\uFFFD]/i
const suspicious=/[?%\uFFFD]|[Oo]\s*[,.]\s*\d|\d+\s*[½¼¾⅔⅓]|^\s*\d{3,}\s*(?:dl|tsk|spsk)\b/i
const mark=(line:string,item:ReviewState)=>!!line.trim()&&(suspicious.test(line)||(item.pages.length>0&&temp.test(line))||item.doubt.some(v=>normalized(v)===normalized(line)))

export function Review({item,change,edit,go,recipes}:ReviewProps){
  const area=useRef<HTMLTextAreaElement>(null)
  const draft=useMemo(()=>parseRecipe(item.current),[item.current])
  const lines=item.current.split('\n')
  const warnings=lines.flatMap((line,i)=>mark(line,item)?[i]:[])
  const oven=warnings.some(i=>temp.test(lines[i]))
  const sameTitle=recipes.filter(r=>r.title && normalized(r.title)===normalized(draft.title))
  function focusLine(index:number) {
    const field=area.current
    if(!field)return
    const start=lines.slice(0,index).reduce((size,line)=>size+1+line.length,0)
    field.focus()
    field.setSelectionRange(start,start+lines[index].length)
    field.scrollTop=Math.max(0,parseFloat(getComputedStyle(field).lineHeight)*(index-2))
    field.scrollIntoView({block:'center'})
  }
  function finish() {
    // Preserve the scanned line even when an amount is corrected during review.
    const original=item.original.split('\n')
    let cursor=0
    const ingredients=draft.ingredients.map(ing=>{
      const index=lines.findIndex((line,i)=>i>=cursor && line.includes(ing.raw))
      if(index===-1) return ing
      cursor=index+1
      const raw=original.length===lines.length ? original[index].trim() : ing.raw
      return {...ing,raw:raw||ing.raw,uncertain:!!ing.uncertain||mark(lines[index],item)}
    })
    const steps=draft.steps.map(step=>({...step,uncertain:!!step.uncertain || (item.pages.length>0 && (temp.test(step.text)||item.doubt.some(v=>v.includes(step.text))))}))
    edit({...draft,source:item.source,sourceText:item.original,sourceImages:item.pages.map(p=>p.src),ingredients,steps})
  }
  return <div className="half">
    <section className="card stack scanSource">
      <Photos pages={item.pages}/>
      <h2>{item.pages.length?'Første aflæsning':'Originaltekst'}</h2>
      {item.pages.length>0&&<small>Udkastet kan foreslå en anden brøk efter kontrol af tegnets form. Sammenlign altid med billedet.</small>}
      <div className="sheet scanSheet">{item.original.split('\n').map((line,i)=><div key={i}>{mark(line,item)?<mark>{line}</mark>:line||<br/>}</div>)}</div>
      <small>{item.source}</small>
    </section>
    <div className="stack">
      <section className="card stack">
        <h2>Kontrollér opskriften</h2>
        {!!warnings.length&&<div className="stack">
          <div><span className="pill warn"><Icon name="alert-circle" size={16}/>{warnings.length} {warnings.length===1?'linje':'linjer'} til kontrol</span></div>
          <small>{oven?'Kontrollér temperaturen mod originalen. Lad tvivlsomme tal stå åbne. ':''}Tryk på en linje for at rette den.</small>
          <div className="scanWarnings">{warnings.slice(0,40).map(i=><button key={i} className="textlink" onClick={()=>focusLine(i)}><Icon name="pencil" size={16}/>{lines[i]}</button>)}</div>
        </div>}
        {item.pages.length>0&&<small>Se også efter fejl i tal og enheder uden markering.</small>}
        <label>Ret teksten her<textarea ref={area} rows={11} value={item.current} maxLength={50000} onChange={e=>change(e.target.value)}/></label>
        <div className="row">
          <button className="btn primary" disabled={!item.current.trim()} onClick={finish}><Icon name="check"/>{sameTitle.length?'Redigér som ny kopi':'Bekræft og redigér'}</button>
          <button className="btn bare" onClick={()=>go(item.via)}>{item.pages.length?'Tilbage til sider':'Tilbage til kilde'}</button>
        </div>
      </section>
      {sameTitle.length>0&&<section className="callout stack"><h3>Samme titel i kogebogen</h3><p>Behold begge ved at redigere en ny kopi, eller åbn den eksisterende opskrift.</p>
        {sameTitle.map(r=><button key={r.id} className="btn outline" onClick={()=>go('recipe',r.id)}>{r.title}{r.archived?' · Arkiv':''}</button>)}</section>}
      <section className="card stack">
        <h2>Udkast</h2>
        <h3>{draft.title||'Titel mangler'}</h3>
        <div><div className="line"><span>Personer</span><strong>{draft.servings??'Ikke angivet'}</strong></div>
        <div className="line"><span>Tid</span><strong>{draft.minutes!=null?draft.minutes+' min.':'Ikke angivet'}</strong></div></div>
        <small>{draft.ingredients.length} ingredienser · {draft.steps.length} trin</small>
      </section>
    </div>
  </div>
}

type Item=Finding & {id:string,checked:boolean,first:boolean,place:string,date:string,remaining:string,packageText:string,target:string,targetUpdated?:number}
export const newItem=(place:string,f:Finding={name:'',pack:null,unit:'',sources:[],raw:[]}):Item=>({
  ...f,id:crypto.randomUUID(),checked:true,first:false,place,date:'',remaining:'',packageText:quantityText(f.pack),target:''
})
export type Selection={pages:Page[],texts:string[],items:Item[],place:string,model:boolean}
type ConfirmProps={value:Selection,change:(x:Item[])=>void,saveStock:(items:Stock[])=>void,go:(p:string)=>void,stock:Stock[]}
export function Confirm({value,change,saveStock,go,stock}:ConfirmProps){
  const {items,pages,texts,place}=value
  const source=useRef<HTMLDivElement>(null)
  const list=useRef<HTMLDivElement>(null)
  const [error,setError]=useState('')
  const ready=items.filter(v=>v.checked)
  const existing=(name:string)=>stock.filter(v=>normalized(v.name)===normalized(name))
  function modify(id:string,patch:Partial<Item>){
    setError('')
    change(items.map(v=>v.id===id?{...v,...patch}:v))
  }
  function confirm() {
    const out:Stock[]=[]
    for(const row of ready){
      const amount=quantityValue(row.remaining),pack=quantityValue(row.packageText)
      if(!row.name.trim()){setError('Skriv navnet på alle valgte råvarer.');return}
      if([amount,pack].some(v=>v!==null&&(!Number.isFinite(v)||v<0||v>1000000)) || pack===0){
        setError(row.name+' har en ugyldig mængde. Ret tallet, eller lad feltet stå tomt.');return
      }
      if((pack!==null||amount!==null)&&!row.unit.trim()){setError('Vælg en enhed til '+row.name+'.');return}
      if(existing(row.name).length&&!row.target){setError(row.name+' findes allerede. Vælg, om varen skal opdateres eller tilføjes separat.');return}
      const original=existing(row.name).find(s=>s.id===row.target)
      if(row.target&&row.target!=='extra'&&(!original||original.updated!==row.targetUpdated)){
        modify(row.id,{target:'',targetUpdated:undefined})
        setError('Lageret er ændret, siden du valgte '+row.name+'. Kontrollér varen og vælg handling igen.')
        return
      }
      if(original && out.some(v=>v.id===original.id)){setError('Den samme vare kan kun opdateres én gang. Fjern et flueben.');return}
      out.push({...emptyStock(),id:original?.id??row.id,name:row.name.trim(),place:row.place,date:row.date,first:row.first,amount,unit:row.unit.trim(),pack,confirmed:amount!==null,updated:Date.now()})
    }
    saveStock(out)
  }
  return <div className="split">
    <div className="card stack" ref={list} tabIndex={-1}>
      <div className="between"><h2>Dit udvalg</h2><button className="btn outline scanJump" onClick={()=>source.current?.focus()}><Icon name="image"/>Se fotos</button></div>
      <p className="muted">Vælg det, du har. Kun den rest, du selv skriver, kan trækkes fra indkøb. Lad resten stå tom, hvis du er i tvivl.</p>
      {!items.length&&<p className="callout" role="status">Ingen sikre varenavne fundet. Tilføj varer manuelt eller tag et nærbillede af etiketten.</p>}
      {items.map((v,i)=><div className="stack scanStock" key={v.id}>
        <div className="row">
          <label className="row"><input type="checkbox" checked={v.checked} onChange={e=>modify(v.id,{checked:e.target.checked})} aria-label={'Medtag vare '+(i+1)}/>{i+1}.</label>
          <input style={{flex:1}} aria-label={'Råvare '+(i+1)} value={v.name} maxLength={120} placeholder="Råvare" onChange={e=>modify(v.id,{name:e.target.value,target:''})}/>
        </div>
        {!!v.sources.length&&<small>{value.model?'Billedforslag':('Foto '+[...new Set(v.sources)].join(', '))} · {v.raw.join(' / ')}</small>}
        {v.sources.length>1&&<p className="callout">{v.sources.length} fund er samlet som én vare. Angiv den samlede rest, eller tilføj en ekstra vare.</p>}
        {v.checked&&<>
          <div className="row">
            <label>Restmængde<input inputMode="decimal" placeholder="Ukendt" value={v.remaining} onChange={e=>modify(v.id,{remaining:e.target.value})}/></label>
            <label>Enhed<input placeholder="fx g" list="scanUnits" maxLength={20} value={v.unit} onChange={e=>modify(v.id,{unit:e.target.value})}/></label>
            <label>Pakningsstørrelse<input inputMode="decimal" placeholder="Ukendt" value={v.packageText} onChange={e=>modify(v.id,{packageText:e.target.value})}/></label>
          </div>
          <div className="row">
            <label>Placering<select value={v.place} onChange={e=>modify(v.id,{place:e.target.value})}>{places.map(p=><option key={p}>{p}</option>)}</select></label>
            <label>Aflæst dato, valgfri<input type="date" value={v.date} onChange={e=>modify(v.id,{date:e.target.value})}/></label>
          </div>
          {existing(v.name).length>0&&<label>Varen findes allerede<select value={v.target} onChange={e=>modify(v.id,{target:e.target.value,targetUpdated:stock.find(s=>s.id===e.target.value)?.updated})}>
            <option value="">Vælg handling</option><option value="extra">Tilføj separat</option>
            {existing(v.name).map(s=><option key={s.id} value={s.id}>Erstat i {s.place} · {s.amount??'Ukendt'} {s.unit} {s.date}</option>)}</select></label>}
          <div className="between"><label className="row"><input type="checkbox" checked={v.first} onChange={e=>modify(v.id,{first:e.target.checked})}/>Brug først</label>
          <span className="pill">{v.remaining.trim()?'Rest angivet':'Tjek hjemme'}</span></div>
        </>}
      </div>)}
      <datalist id="scanUnits">{['stk','g','kg','ml','cl','dl','l','fed','tsk','spsk'].map(u=><option value={u} key={u}/>)}</datalist>
      {error&&<p role="alert" className="callout scanError">{error}</p>}
      <div className="row">
        <button className="btn primary" disabled={!ready.length} onClick={confirm}><Icon name="check"/>Bekræft udvalg ({ready.length})</button>
        <button className="btn outline" onClick={()=>change([...items,newItem(place)])}><Icon name="plus"/>Tilføj vare</button>
      </div>
    </div>
    <div className="card stack scanAside" ref={source} tabIndex={-1}>
      <Photos pages={pages}/>
      <button className="btn outline scanJump" onClick={()=>list.current?.focus()}><Icon name="chevron-up"/>Tilbage til udvalget</button>
      <small>Vælg en ny vinkel for at tjekke mængder. Billederne bruges kun til gennemgangen.</small>
      <details className="scanCrop"><summary>{value.model?'Forslag fra billedmodellen':'Aflæst tekst på etiketter'}</summary>
        {texts.map((text,i)=><div key={i}><strong>{!value.model?'Foto '+(i+1):'Forslag'}</strong><p style={{whiteSpace:'pre-wrap'}}>{text||'Ingen læsbar tekst'}</p></div>)}
      </details>
      <button className="btn outline" onClick={()=>go('fridgeScan')}><Icon name="camera"/>Tag nyt billede</button>
    </div>
  </div>
}

