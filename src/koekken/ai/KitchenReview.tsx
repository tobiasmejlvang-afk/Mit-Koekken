import {useEffect,useRef,useState,type ReactNode} from 'react'
import {begin,decide,readable,risk,type Scan,type Choice} from './kitchen.ts'
import './kitchen.css'

export function ChefIcon({name}:{name:string}){
 const sprite=import.meta.env.BASE_URL+'koekken/ai.svg'
 return <svg aria-hidden="true" focusable="false" width="22" height="22" viewBox="0 0 24 24"><use href={sprite+'#mk-ai-'+name}/></svg>
}

type Props={
 data:Scan,excerpt?:(row:Scan['items'][number])=>ReactNode,source:(photo:number,zoom:boolean)=>ReactNode,
 finish:(result:ReturnType<typeof decide>)=>void, cancel:()=>void
}
/** Mount with a new key for every scan. No optimistic commits to storage. */
export function KitchenReview({data:scan,source,excerpt,finish,cancel}:Props){
 const root=useRef<HTMLElement>(null)
 useEffect(()=>{
  root.current?.focus({preventScroll:true})
  root.current?.scrollIntoView({block:'start'})
 },[])
 const [data,update]=useState(scan)
 const fridge=data.kind==='fridge'
 const [answers,set]=useState<Choice[]>(()=>begin(data))
 const [index,show]=useState(0),[zoom,enlarge]=useState(false),[error,warn]=useState('')
 const row=data.items[index], a=answers[index]
 const open=answers.filter(v=>v.state==='open').length
 const count=answers.filter(v=>v.state==='keep').length
 const other=row.alternative!==null&&row.alternative!==row.text
 const line=fridge?'Vare':'Linje'
 const selected=(n:number)=>{show(n);warn('')}
 function insert(after:boolean){
  if(data.items.length>=500){warn('Der er plads til højst 500 linjer.');return}
  const items=data.items.slice(),next=answers.slice(),at=index+Number(after)
  items.splice(at,0,{image:row.image,text:'',alternative:null,review:true,reasons:['Tilføjet linje. Tjek den mod billedet.']})
  next.splice(at,0,{state:'open',value:''})
  update({...data,items});set(next);selected(at)
 }
 function change(value:string,state:Choice['state']='open'){
  const updated=answers.map((answer,i)=>index===i?{value,state}:answer)
  set(updated)
  warn('')
  if(state!=='open'){
   const next=updated.findIndex((v,i)=>i>index&&v.state==='open')
   const first=updated.findIndex(v=>v.state==='open')
   if(first>=0)selected(next>=0?next:first)
  }
 }
 return <section ref={root} tabIndex={-1} aria-label="Gennemgå forslag" className="mkai mkai-review">
  <div className="mkai-original">
   <div className="mkai-bar">
    <strong>Billede {row.image+1}</strong>
    <button className="mkai-sub" type="button" aria-pressed={zoom} onClick={()=>enlarge(!zoom)}><ChefIcon name="zoom-line"/>{zoom?'Vis hele':'Forstør'}</button>
   </div>
   <div className={'mkai-source'+(zoom?' mkai-zoom':'')} tabIndex={zoom?0:undefined}>{source(row.image,zoom)}</div>
   {data.warnings.length>0&&<div className="mkai-note">{data.warnings.map((w,i)=><div key={i}>{w}</div>)}</div>}
   {fridge&&<div className="mkai-note">Ens navne samles. Tjek den faktiske restmængde i næste trin.</div>}
  </div>
  <div className="mkai-work">
   <div className="mkai-bar">
    <span className="mkai-label"><ChefIcon name={fridge?'shelf':data.kind}/>{line} {index+1} af {answers.length}</span>
    <span role="status">{open?open+' tilbage':count+' valgt'}</span>
   </div>
   <progress value={answers.length-open} max={answers.length} aria-label="Gennemgået" />
   {excerpt?.(row)}
   <h3 aria-live="polite">{fridge?'Hvilken vare ser du?':other?'Hvad står der på linjen?':'Stemmer teksten?'}</h3>
   {row.reasons.length>0?<p className="mkai-warn"><ChefIcon name={other?'compare':'review'}/> {row.reasons.join(' ')}</p>:!fridge&&risk(row.text)?<p className="mkai-warn"><ChefIcon name="review"/> Tjek tal og enheder.</p>:null}
   {other?<div className="mkai-choices">{[row.text,row.alternative!].map((s,i)=>
    <button key={i} type="button" aria-pressed={a.value===s} onClick={()=>change(s)}>{s||'Ingen tekst'}</button>)}</div>:
    row.text?<div className="mkai-example">{row.text}</div>:null}
   <label>{fridge?'Varenavn':'Din aflæsning'}
    <input maxLength={fridge?120:2000} value={a.value} placeholder={other?'Vælg ovenfor eller skriv selv':'Skriv her'} onChange={e=>change(e.target.value)} onKeyDown={e=>{
     if(e.key==='Enter'&&!e.nativeEvent.isComposing&&!e.repeat&&readable(a.value)&&(!fridge||a.value.length<=120)){
      e.preventDefault();change(a.value,'keep')
     }
    }}/>
   </label>
   {a.state!=='open'&&<small>{a.state==='keep'?<><ChefIcon name="confirm"/> Godkendt</>:'Udeladt'} · <button type="button" className="mkai-link" onClick={()=>change(a.value)}>Fortryd</button></small>}
   {fridge&&a.value.length>120&&<small>Forkort navnet til højst 120 tegn.</small>}
   {a.value&&!readable(a.value)&&<small>Ret den ulæselige tekst, eller udelad forslaget.</small>}
   <div className="mkai-choices">
    <button type="button" onClick={()=>change(a.value,'omit')}>Udelad</button>
    <button className="mkai-main" type="button" disabled={!readable(a.value)||(fridge&&a.value.length>120)} onClick={()=>change(a.value,'keep')}>Godkend</button>
   </div>
   <div className="mkai-bar">
    <button className="mkai-sub" type="button" disabled={!index} onClick={()=>selected(index-1)}>← Forrige</button>
    <button className="mkai-sub" type="button" disabled={index>=answers.length-1} onClick={()=>selected(index+1)}>Næste →</button>
   </div>
   {!fridge&&<div className="mkai-choices">
    <button className="mkai-link" type="button" onClick={()=>insert(false)}>Indsæt linje før</button>
    <button className="mkai-link" type="button" onClick={()=>insert(true)}>Indsæt linje efter</button>
   </div>}
   {open===0&&(count?<button className="mkai-main" type="button" onClick={()=>{
    try{finish(decide(data,answers))}catch(e){warn(e instanceof Error?e.message:'Kontrollér valget.')}
   }}>{fridge?'Tjek mængder':'Gennemgå opskriften'} →</button>:<p>Du har udeladt alt. Vælg et forslag igen, eller gå tilbage.</p>)}
   {error&&<p role="alert">{error}</p>}
   <button type="button" className="mkai-link" onClick={cancel}>Tilbage uden at gemme</button>
  </div>
 </section>
}
