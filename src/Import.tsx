import {useEffect,useRef,useState} from 'react'
import {normalizeLink,fromLink,sameRecipe,type DocumentFields} from './domain/link'
import {useKitchen} from './ui'
import {api,pages as web} from './api'
import {inspectPages,KitchenCheck,useKitchenFlags} from './koekken/ai/KitchenAssist'
import type {Kind,decide} from './koekken/ai/kitchen'
import {Head,Icon,Modal} from './ui'
import type {Data,Recipe,Stock} from './types'
import {handwritten} from './scanner/handwritten'
import {Capture} from './scanner/Capture'
import {Confirm,Review,newItem,type Selection,type ReviewState} from './scanner/Review'
import {Voice} from './scanner/Voice'
import {collectLabels} from './scanner/labels'
import {errorText,limitBytes,maxPages,readPages,type Page} from './scanner/media'
import {parsePageSelection} from './scanner/layout'
import {scanRecipe,type ScanDetails} from './scanner/recipeScan'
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
  return result as {text:string,url?:string,recipe?:DocumentFields,multiple?:boolean}
}
export default function Import({page,go,data,edit,saveStock}:Props){
  const fridge=page==='fridgeScan'||page==='confirm'
  const mode=fridge?'fridge':'recipe'
  const [images,showImages]=useState({recipe:staging.recipe,fridge:staging.fridge})
  const [selection,showSelection]=useState(staging.selection)
  const [review,showReview]=useState(staging.review)
  const [place,showPlace]=useState(staging.place)
  const [text,changeText]=useState(savedText)
  const {id,save:saveRecipe}=useKitchen()
  const current=useRef(data)
  current.current=data
  const [url,setUrl]=useState(id||staging.url)
  const [auto,automatic]=useState(true)
  const [existing,duplicate]=useState<{old:Recipe,copy:Recipe}>()
  const [manualLink,setManualLink]=useState(false)
  const [picker,choose]=useState<{count:number,max:number,resolve:(pages:number[])=>void}>()
  const [numbers,selectNumbers]=useState(''),[pageError,showError]=useState('')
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
    choose(undefined)
    if(link){setUrl(id||staging.url);duplicate(undefined);setManualLink(false)}
    return ()=>{
      job.current?.abort()
      job.current=null
    }
  },[page,id])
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
          const loaded=await readPages(file,maxPages-next.length,fridge,(count,max)=>new Promise(resolve=>{
            if(signal.aborted){resolve([]);return}
            selectNumbers('');showError('')
            const stop=()=>resolve([])
            signal.addEventListener('abort',stop,{once:true})
            choose({count,max,resolve:value=>{signal.removeEventListener('abort',stop);choose(undefined);resolve(value)}})
          }),signal)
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
  function draft(original:string,source:string,doubt:string[]=[],sourcePages:Page[]=[],current=original,details?:ScanDetails){
    if(!original.trim())throw Error('Der mangler tekst. Indsæt opskriften eller vælg en anden kilde.')
    if(original.length>50000)throw Error('Vælg en kortere tekst på højst 50.000 tegn.')
    setReview({original,current,source,doubt,pages:sourcePages,via:page,details})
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
      draft(result.original,(picked.data.kind==='handwriting'?'Håndskrift · to aflæsninger':'Tryk · tekstlæsning')+(picked.onPC?' · pc':' · denne enhed'),result.doubt,pages,result.current,{notes:[],locations:result.pages.map(page=>({page}))})
    }
    inspectResult(undefined)
  }
  function handwriting(variant:string){
    run('Læser håndskrift …',async signal=>{
      const result=await handwritten(pages,variant,progress,signal)
      signal.throwIfAborted()
      draft(result.original,result.source,result.doubt,pages,result.current,result.details)
    })
  }
  function read(raw=false){
    run('Gennemgår siderne …',async signal=>{
      if(!fridge){
        const result=await scanRecipe(pages,progress,signal,raw)
        if(signal.aborted)return
        draft(result.original,pages.map(p=>p.name).join(' · '),result.doubt,pages,result.current,{notes:result.notes,locations:result.locations})
        return
      }
      const {texts}=await readLocal(pages,progress,signal,true)
      if(signal.aborted)return
      setSelection({place,pages,texts,items:collectLabels(texts,false).map(f=>({...newItem(place,f),checked:false})),model:false})
      go('confirm')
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
    if(!link||manualLink){try{draft(text.trim(),voice?'Diktering':link&&url.trim()?normalizeLink(url,web):'Indsat tekst')}catch(e){warn(errorText(e))}return}
    run('Henter ingredienser og fremgangsmåde …',async signal=>{
      const address=normalizeLink(url,web)
      const result=await request('link',{url:address},signal)
      signal.throwIfAborted()
      const source=result.url||address
      if(!result.recipe)return draft(result.text,source)
      const recipe=fromLink(result.recipe,source,result.text)
      const old=sameRecipe(current.current.recipes,recipe)
      if(old){duplicate({old,copy:recipe});return}
      staging.url=''
      if(!auto||result.multiple){
        if(result.multiple)recipe.notes=[recipe.notes,'Siden indeholdt flere opskrifter. Tjek den valgte opskrift mod kilden.'].filter(Boolean).join('\n')
        edit(recipe)
      }else saveRecipe(recipe,'Opskriften er føjet til din kogebog')
    })
  }
  const fallback=fridge?'fridgeScan':'add'
  const acceptRecipe=(r:Recipe)=>{
    edit(r)
    staging.review=undefined
    if(review?.pages.length)staging.recipe=[]
    if(['voice','text'].includes(review?.via||'')||(review?.via==='link'&&review.original===text.trim())){try{sessionStorage.removeItem(sessionKey)}catch{}}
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
    {picker&&<Modal title="Vælg sider fra PDF" close={()=>picker.resolve([])}>
      <p>Dokumentet har {picker.count} sider. Du kan vælge op til {picker.max} sider til opskriften.</p>
      <form className="stack" onSubmit={e=>{e.preventDefault()
        try{picker.resolve(parsePageSelection(numbers,picker.count,picker.max))}catch(err){showError(errorText(err))}
      }}>
       <label>Sidetal<input autoFocus maxLength={100} value={numbers} placeholder="Fx 3, 5–6" onChange={e=>{selectNumbers(e.target.value);showError('')}}/></label>
       {pageError&&<p role="alert">{pageError}</p>}
       <div className="row"><button className="btn primary" disabled={!numbers.trim()}>Hent valgte sider</button>
       <button className="btn outline" type="button" onClick={()=>picker.resolve([])}>Spring filen over</button></div>
      </form>
    </Modal>}
    <fieldset disabled={!!busy}>
      {capture&&picked?<KitchenCheck value={picked} finish={finishSmart} cancel={()=>inspectResult(undefined)}/>:
      capture?<Capture handwriting={handwriting} smart={smart} pc={flags.scan} key={page} pages={pages} setPages={setPages} page={page} files={add} place={place} setPlace={v=>{staging.place=v;showPlace(v)}} read={read} resume={review&&review.pages.length&&review.pages.every((p,i)=>pages[i]===p)&&review.pages.length===pages.length?()=>go('review'):undefined} recognize={recognize} busy={busy} error={warn} go={go}/>:
      page==='confirm'||page==='review'?
        page==='confirm'&&selection?<Confirm value={selection} change={items=>setSelection({...selection,items})} saveStock={save} stock={data.stock} go={go}/>:
        page==='review'&&review?<Review item={review} change={(current,checked)=>setReview({...review,current,checked})} edit={acceptRecipe} go={go} recipes={data.recipes}/>:
        <div className="card stack"><h2>Vælg en kilde først</h2><p>En gennemgang ligger kun i den åbne fane. Efter bekræftelse gemmes en opskrift som kladde.</p><div><button className="btn primary" onClick={()=>go(fallback)}>{fridge?'Scan køleskab':'Tilføj opskrift'}</button></div></div>:
      <div className="split">
        <form className="card stack" onSubmit={e=>{e.preventDefault();loadText()}}>
          <h2>{link?'Webadresse':voice?'Min diktering':'Fra en note eller besked'}</h2>
          {link&&<><label>Link til opskrift<input value={url} placeholder="Indsæt et link til en opskrift" type="text" inputMode="url" autoCapitalize="none" spellCheck={false} maxLength={4096} onChange={e=>{staging.url=e.target.value;setUrl(e.target.value);warn('');duplicate(undefined)}}/></label>
            {!manualLink&&<><small>{web?'Kun adressen uden søgeparametre sendes til Mit Køkkens linktjeneste. Du behøver ingen køkkenkode.':'Din pc henter opskriften direkte fra den valgte hjemmeside.'}</small>
            <label className="row"><input type="checkbox" checked={auto} onChange={e=>automatic(e.target.checked)}/>Gem direkte i kogebogen</label>
            <small>{auto?'Du kan redigere opskriften bagefter. Ved en mulig dublet vælger du selv.':'Du kan gennemgå og rette opskriften som kladde, før du gemmer.'}</small></>}
            {existing&&<div className="callout stack" role="status"><strong>Mulig dublet i kogebogen</strong><span>Du har allerede “{existing.old.title}”. Den bevares uændret.</span><div className="row"><button className="btn primary" type="button" onClick={()=>go('recipe',existing.old.id)}>Åbn eksisterende</button><button type="button" className="btn outline" onClick={()=>edit(existing.copy)}>Redigér som ny kopi</button></div></div>}</>}
          {(!link||manualLink)&&<label>Opskriftstekst<textarea rows={voice?7:11} maxLength={50000} value={text} placeholder="Skriv titel, personer, tid, ingredienser og fremgangsmåde …" onChange={e=>changeText(e.target.value)}/></label>}
          <div className="row"><button className="btn primary" disabled={listening||link&&!manualLink&&(!url.trim()||!!existing)} type="submit"><Icon name={link&&!manualLink?'link':'arrow-right'}/>{link&&!manualLink?'Hent opskrift':'Gennemgå udkast'}</button>{link&&<button className="btn outline" type="button" onClick={()=>{setManualLink(!manualLink);warn('');duplicate(undefined)}}>{manualLink?'Hent fra link i stedet':'Indsæt tekst med kilde'}</button>}</div>
        </form>
        {voice?<Voice append={s=>changeText(prev=>(prev?prev+'\n':'')+s)} active={active} go={()=>go('text')}/>:
          <aside className="callout stack">
            <strong><Icon name="info"/> {link?'Brug et direkte opskriftslink':'Skriv, som du plejer'}</strong>
            <p>{link?(web?'Prøv fx Arla, Valdemarsro, Madens Verden, Mummum, Spis Bedre, DK-Kogebogen eller Opskrifter.dk. Flere sider kan hentes med Windows-udgaven.':'Brug en offentlig hjemmeside med opskriftsdata. Nogle sider spærrer automatisk hentning eller kræver login.'):'Skriv gerne hver ingrediens og hvert trin på en ny linje. Tjek mængder og tid i udkastet bagefter.'}</p>
            {link&&<small>Hvis siden ikke kan åbnes, kan du indsætte teksten med kilde eller bruge et skærmbillede.</small>}<div className="row">{link?<><button className="btn bare" onClick={()=>go('file')}><Icon name="image"/>Vælg billede</button></>:<button className="btn outline" onClick={()=>go('new')}><Icon name="pencil"/>Skriv fra bunden</button>}</div>
          </aside>}
      </div>}
    </fieldset>
  </section>
}

