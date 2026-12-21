import {useEffect,useRef,useState} from 'react'
import {api} from './api'
import {inspectPages,KitchenCheck,useKitchenFlags} from './koekken/ai/KitchenAssist'
import type {Kind,decide} from './koekken/ai/kitchen'
import {Head,Icon} from './ui'
import type {Data,Recipe,Stock} from './types'
import {Capture} from './scanner/Capture'
import {Confirm,Review,newItem,type Selection,type ReviewState} from './scanner/Review'
import {Voice} from './scanner/Voice'
import {collectLabels} from './scanner/labels'
import {errorText,limitBytes,maxPages,readPages,type Page} from './scanner/media'
import {readLocal} from './scanner/ocr'
import {clearVision,combine,inspect,type Mode} from './scanner/vision'
import './scanner/scan.css'

type Props={page:string,go:(page:string,id?:string)=>void,data:Data,edit:(r:Recipe)=>void,saveStock:(s:Stock[])=>void}
const titles:Record<string,string>={scan:'Scan opskrift',file:'Billeder og PDF',text:'Indsæt tekst',voice:'Indtal opskrift',link:'Importér fra link',review:'Gennemgå scanning',fridgeScan:'Scan køleskab',confirm:'Bekræft råvarer'}
const sessionKey='bisse:import:tekst'
function savedText(){
  try{return sessionStorage.getItem(sessionKey)||''}catch{return ''}
}
// Keep unsubmitted images in tab memory only. Saved recipe drafts include their original source pages.
const staging:{recipe:Page[],fridge:Page[],selection?:Selection,review?:ReviewState,place:string,url:string}={
  recipe:[],fridge:[],place:'Køleskab',url:''
}
async function request(path:string,body:unknown,signal:AbortSignal){
  if(!navigator.onLine)throw Error('Enheden er offline. Indsæt tekst eller brug lokal billedlæsning.')
  let response:Response
  try {
    response=await api('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.any([signal,AbortSignal.timeout(90000)])})
  } catch {throw Error('Tjenesten svarede ikke. Prøv igen, eller fortsæt manuelt.')}
  const result=await response.json().catch(()=>null)
  if(!response.ok||!result||typeof result.text!=='string'||!result.text.trim())throw Error(typeof result?.error==='string'?result.error:'Ingen brugbar opskrift eller aflæsning. Prøv at indsætte tekst eller bruge et billede.')
  return result as {text:string,url?:string}
}
export default function Import({page,go,data,edit,saveStock}:Props){
  const fridge=page==='fridgeScan'||page==='confirm'
  const mode=fridge?'fridge':'recipe'
  const [images,showImages]=useState({recipe:staging.recipe,fridge:staging.fridge})
  const [selection,showSelection]=useState(staging.selection)
  const [review,showReview]=useState(staging.review)
  const [place,showPlace]=useState(staging.place)
  const [text,changeText]=useState(savedText)
  const [url,setUrl]=useState(staging.url)
  const [manualLink,setManualLink]=useState(false)
  const [busy,progress]=useState('')
  const [listening,active]=useState(false)
  const [error,warn]=useState('')
  const job=useRef<AbortController|null>(null)
  const pages=images[mode]
  const flags=useKitchenFlags()
  const [picked,inspectResult]=useState<Awaited<ReturnType<typeof inspectPages>>>()
  const capture=['scan','file','fridgeScan'].includes(page)
  const link=page==='link',voice=page==='voice'
  function setPages(next:Page[]){
    staging[mode]=next
    showImages(img=>({...img,[mode]:next}))
  }
  function setReview(item:ReviewState){
    staging.review=item
    showReview(item)
  }
  function setSelection(item:Selection){
    staging.selection=item
    showSelection(item)
  }
  useEffect(()=>{
    try{
      if(text)sessionStorage.setItem(sessionKey,text)
      else sessionStorage.removeItem(sessionKey)
    }catch{ /* The current page still retains the user's text. */ }
  },[text])
  useEffect(()=>{
    warn('')
    progress('')
    inspectResult(undefined)
    const controller=new AbortController()
    if(link)api('/api/status',{cache:'no-store',signal:controller.signal})
      .then(r=>r.ok?r.json():null).then(v=>{
        if(controller.signal.aborted)return
        if(link)setManualLink(v?.link!==true)
      }).catch(()=>{if(!controller.signal.aborted){if(link)setManualLink(true)}})
    return ()=>{
      controller.abort()
      job.current?.abort()
      job.current=null
    }
  },[page])
  async function run(status:string,action:(s:AbortSignal)=>Promise<void>){
    if(job.current)return
    const id=new AbortController()
    job.current=id
    warn('')
    progress(status)
    try {await action(id.signal)}catch(e){if(!id.signal.aborted)warn(errorText(e))}
    finally{if(job.current===id){job.current=null;progress('')}}
  }
  function add(files:File[]){
    run('Åbner filer …',async signal=>{
      const next=[...pages],issues:string[]=[]
      for(const file of files.slice(0,maxPages)){
        if(signal.aborted)return
        try {
          const loaded=await readPages(file,maxPages-next.length,fridge)
          if(signal.aborted)return
          if([...next,...loaded].reduce((sum,p)=>sum+p.src.length*.75,0)>limitBytes)throw Error('Vælg færre eller mindre billeder. Grænsen er 32 MB i alt.')
          next.push(...loaded)
          setPages([...next])
        }catch(e){issues.push(file.name+' · '+errorText(e))}
      }
      if(!signal.aborted){
        if(files.length>maxPages)issues.push('Der er plads til højst otte filer ad gangen.')
        warn(issues.join(' '))
      }
    })
  }
  function draft(original:string,source:string,doubt:string[]=[],sourcePages:Page[]=[],current=original){
    if(!original.trim())throw Error('Der mangler tekst. Indsæt opskriften eller vælg en anden kilde.')
    if(original.length>50000)throw Error('Vælg en kortere tekst på højst 50.000 tegn.')
    setReview({original,current,source,doubt,pages:sourcePages,via:page})
    go('review')
  }
  function smart(kind:Kind,onPC:boolean){
    run(kind==='handwriting'?'Sammenligner to aflæsninger …':'Gennemgår billederne …',async signal=>{
      const result=await inspectPages(kind,pages,signal,onPC,progress)
      if(!signal.aborted)inspectResult(result)
    })
  }
  function finishSmart(result:ReturnType<typeof decide>){
    if(!picked)return
    if(fridge){
      const items=result.names.map(({name,sources})=>({
        ...newItem(place,{name,sources,raw:[name],pack:null,unit:''}),checked:false
      }))
      setSelection({place,pages,items,texts:pages.map((_,i)=>picked.data.items.filter(it=>it.image===i).map(it=>it.text).join('\n')),model:true})
      go('confirm')
    }else{
      draft(result.original,(picked.data.kind==='handwriting'?'Håndskrift · to aflæsninger':'Tryk · tekstlæsning')+(picked.onPC?' · pc':' · denne enhed'),result.doubt,pages,result.current)
    }
    inspectResult(undefined)
  }
  function read(){
    run('Gennemgår siderne …',async signal=>{
      const results=await readLocal(pages,progress,signal,fridge)
      if(signal.aborted)return
      const {texts,doubt}=results
      if(fridge){
        setSelection({place,pages,texts,items:collectLabels(texts,false).map(f=>({...newItem(place,f),checked:false})),model:false})
        go('confirm')
      } else {
        const original=texts.join('\n\n').trim()
        if(!original)throw Error('Der blev ikke fundet læsbar tekst. Prøv et nærmere udsnit eller indsæt teksten selv.')
        const current=results.revised.join('\n\n').trim()
        draft(original,pages.map(p=>p.name).join(' · '),doubt,pages,current)
      }
    })
  }
  function recognize(mode:Mode,labels:boolean){
    run('Starter lokal billedgenkendelse …',async signal=>{
      const vision=await inspect(pages,mode,progress,signal)
      signal.throwIfAborted()
      let texts:string[]=[]
      if(labels){
        try{ texts=(await readLocal(pages,progress,signal,true)).texts }
        catch{ vision.warning='Etiketterne kunne ikke læses. Du kan stadig gennemgå billedforslagene.' }
      }
      signal.throwIfAborted()
      const captured=combine(vision.hits,collectLabels(texts)).map(f=>({
        ...newItem(place,f),hits:f.hits,checked:false
      }))
      setSelection({place,pages,texts,items:captured,model:false,vision})
      go('confirm')
    })
  }
  function loadText(){
    if(!link||manualLink){try{draft(text.trim(),voice?'Diktering':link&&url.trim()?url.trim():'Indsat tekst')}catch(e){warn(errorText(e))}return}
    run('Henter opskriftsdata …',async signal=>{
      if(!/^https?:\/\//i.test(url.trim()))throw Error('Indsæt en fuld webadresse, der begynder med https:// eller http://.')
      const result=await request('link',{url:url.trim()},signal)
      if(!signal.aborted)draft(result.text,typeof result.url==='string'?result.url:url.trim())
    })
  }
  const fallback=fridge?'fridgeScan':'add'
  const acceptRecipe=(r:Recipe)=>{
    edit(r)
    staging.review=undefined
    if(review?.pages.length)staging.recipe=[]
    if(['voice','text'].includes(review?.via||'')||(manualLink&&review?.via==='link')){try{sessionStorage.removeItem(sessionKey)}catch{}}
    staging.url=''
  }
  const save=(rows:Stock[])=>{
    saveStock(rows)
    clearVision()
    staging.selection=undefined
    staging.fridge=[]
  }
  return <section className="scanRoot">
    <Head title={titles[page]||'Tilføj opskrift'} parent={page==='review'?review?.via||'add':page==='confirm'?'fridgeScan':fridge?'fridge':'add'}/>
    {error&&<div className="callout scanError" role="alert">{error}</div>}
    {busy&&<div role="status" className="callout between scanBusy"><strong>{busy}</strong>
      <button className="btn outline" onClick={()=>{job.current?.abort();job.current=null;progress('')}}>Afbryd</button>
    </div>}
    <fieldset disabled={!!busy}>
      {capture&&picked?<KitchenCheck value={picked} finish={finishSmart} cancel={()=>inspectResult(undefined)}/>:
      capture?<Capture smart={smart} pc={flags.scan} key={page} pages={pages} setPages={setPages} page={page} files={add} place={place} setPlace={v=>{staging.place=v;showPlace(v)}} read={read} recognize={recognize} busy={busy} error={warn} go={go}/>:
      page==='confirm'||page==='review'?
        page==='confirm'&&selection?<Confirm value={selection} change={items=>setSelection({...selection,items})} saveStock={save} stock={data.stock} go={go}/>:
        page==='review'&&review?<Review item={review} change={current=>setReview({...review,current})} edit={acceptRecipe} go={go} recipes={data.recipes}/>:
        <div className="card stack"><h2>Vælg en kilde først</h2><p>En gennemgang ligger kun i den åbne fane. Efter bekræftelse gemmes en opskrift som kladde.</p><div><button className="btn primary" onClick={()=>go(fallback)}>{fridge?'Scan køleskab':'Tilføj opskrift'}</button></div></div>:
      <div className="split">
        <form className="card stack" onSubmit={e=>{e.preventDefault();loadText()}}>
          <h2>{link?'Webadresse':voice?'Min diktering':'Fra en note eller besked'}</h2>
          {link&&<><label>Link til opskrift<input value={url} placeholder="https://…" type="url" maxLength={2000} onChange={e=>{staging.url=e.target.value;setUrl(e.target.value)}}/></label>
            {manualLink?<p className="callout">Automatisk linkhentning er ikke tilgængelig. Indsæt opskriften her, så gemmes adressen som kilde. <button type="button" className="textlink" onClick={()=>go('connection')}>Se forbindelser og login</button></p>:<small>Serveren henter siden og leder efter opskriftsdata. Adressen gemmes som kilde. Du kan rette ingredienserne, før du gemmer.</small>}</>}
          {(!link||manualLink)&&<label>Opskriftstekst<textarea rows={voice?7:11} maxLength={50000} value={text} placeholder="Skriv titel, personer, tid, ingredienser og fremgangsmåde …" onChange={e=>changeText(e.target.value)}/></label>}
          <div className="row"><button className="btn primary" disabled={listening} type="submit"><Icon name={link&&!manualLink?'link':'arrow-right'}/>{link&&!manualLink?'Hent opskrift':'Gennemgå udkast'}</button></div>
        </form>
        {voice?<Voice append={s=>changeText(prev=>(prev?prev+'\n':'')+s)} active={active} go={()=>go('text')}/>:
          <aside className="callout stack">
            <strong><Icon name="info"/> {link?'Hvis siden ikke kan åbnes':'Skriv, som du plejer'}</strong>
            <p>{link?'Kopiér opskriftens tekst, eller brug et skærmbillede.':'Skriv gerne hver ingrediens og hvert trin på en ny linje. Tjek mængder og tid i udkastet bagefter.'}</p>
            <div className="row">{link?<><button className="btn outline" onClick={()=>go('text')}><Icon name="file-text"/>Indsæt tekst</button><button className="btn bare" onClick={()=>go('file')}><Icon name="image"/>Vælg billede</button></>:<button className="btn outline" onClick={()=>go('new')}><Icon name="pencil"/>Skriv fra bunden</button>}</div>
          </aside>}
      </div>}
    </fieldset>
  </section>
}

