import {CloudPanel} from './Cloud'
import {api,pages} from './api'
import { useEffect, useRef, useState } from 'react'
import { asset, B, Box, Head, Modal, stamp, useKitchen } from './ui'
import { download, validate } from './store'
import type { Data, Photo, Recipe } from './types'

type Status={sync:boolean,ai:boolean,provider:string}
type Remote={revision:number,data:Data|null}
const lastKey='bk-last-sync'
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b)

function parseRemote(value:Remote):Remote {
  if(!Number.isSafeInteger(value?.revision)||value.revision<0||(value.data===null)!==(value.revision===0))throw Error('Ugyldig revision.')
  if(!value.data)return value
  try {return { revision:value.revision, data:validate(value.data) }}
  catch {throw Error('Serverens kopi er ugyldig. Hverken lokale eller delte data er ændret.')}
}

function PhotoDiff({photo,peer,kind,label,side}:{photo:Photo|string,peer?:Photo|string,kind:'step'|'cover'|'source',label:string,side:string}){
  const [showFull,toggle]=useState(false)
  const original=typeof photo==='string'?photo:photo.original
  const thumb=typeof photo==='string'?photo:photo.thumb
  const changes=[]
  if(!peer)changes.push('Kun i denne kopi')
  else if(typeof photo==='string'||typeof peer==='string'){
    if(photo!==peer)changes.push('Kildebilledet er forskelligt')
  }else{
    if(photo.original!==peer.original)changes.push('Anden original')
    if(photo.src!==peer.src)changes.push('Anden visning')
    if(photo.thumb!==peer.thumb)changes.push('Anden miniature')
    if(!changes.length&&photo.id!==peer.id)changes.push('Andet billed-id')
  }
  return <figure className="sync-photo">
    <img data-sync-photo={kind} className="thumb" src={asset(thumb)} loading="lazy" alt={label+' · '+side}/>
    <figcaption>{label}{changes.length>0&&<strong>{changes.join(' · ')}</strong>}</figcaption>
    <details onToggle={e=>toggle(e.currentTarget.open)}>
      <summary>Vis original</summary>
      {showFull&&<img src={asset(original)} alt={label+' · original · '+side}/>}
    </details>
  </figure>
}

function DiffRecipes({local,remote}:{local:Recipe[],remote:Recipe[]}) {
  const localMap=new Map(local.map(r=>[r.id,r]))
  const remoteMap=new Map(remote.map(r=>[r.id,r]))
  const keys=new Set([...localMap.keys(),...remoteMap.keys()])
  return <>{Array.from(keys).map(id=>{
    const a=localMap.get(id), b=remoteMap.get(id)
    if(same(a,b))return null
    return <article className="sync-difference" key={id}>
      <strong>{a?.title||b?.title||'Uden titel'}</strong>
      {(!a||!b)&&<p>{a?'Findes kun på enheden.':'Findes kun på serveren.'}</p>}
      {a&&b&&(!same(a.photos,b.photos)||!same(a.sourceImages,b.sourceImages)||!same(a.steps.map(s=>s.photos),b.steps.map(s=>s.photos)))&&<p>Billederne er forskellige. Fold indholdet ud for at sammenligne.</p>}
      <div className={a&&b?'half':''}>{[a,b].map((r,i)=>{
        if(!r)return null
        const peer=i?a:b,side=i?'Server':'Enhed'
        const total=r.photos.length+(r.sourceImages?.length||0)+r.steps.reduce((n,s)=>n+s.photos.length,0)
        return <div key={i}>
          <small>{side} · {stamp(r.updated)}</small>
          {peer&&peer.title!==r.title&&<p>{r.title}</p>}
          <p>{r.notes||'Ingen note'}</p>
          <small>{r.ingredients.length} ingredienser · {r.steps.length} trin · {total} {total===1?'billede':'billeder'}</small>
          <details><summary>Vis indhold</summary>
            {r.photos.map((p,j)=><PhotoDiff key={j} photo={p} peer={peer?.photos[j]} kind="cover" label={'Opskriftsbillede '+(j+1)} side={side}/>)}
            {r.ingredients.map((ing,j)=><p key={j}>{[ing.amount,ing.unit,ing.name,ing.note].join(' ')}</p>)}
            {r.steps.map((s,j)=><div key={j}>
              <p>{j+1}. {s.text}</p>
              {s.photos.map((p,k)=><PhotoDiff key={k} photo={p} peer={peer?.steps[j]?.photos[k]} kind="step" label={'Trin '+(j+1)+' · billede '+(k+1)} side={side}/>)}
            </div>)}
            {r.sourceImages?.map((p,j)=><PhotoDiff key={j} photo={p} peer={peer?.sourceImages?.[j]} kind="source" label={'Kildebillede '+(j+1)} side={side}/>)}
          </details>
        </div>
      })}</div>
    </article>
  })}</>
}

function Differences({other}:{other:Data}) {
  const {d}=useKitchen()
  const areas=[
    ['stock','Lager'],['meals','Madplan'],['manual','Egne indkøb'],['checks','Kryds på listen'],
    ['collections','Samlinger'],['preferences','Smagsprofil'],['mode','Automatik'],['theme','Tema'],
    ['cook','Madlavning'],['consumed','Forbrug'],
  ] as const
  const changed=areas.filter(([key])=>!same(d[key],other[key])).map(([,name])=>name)
  return <>
    <div className="half">{[d,other].map((data,i)=><div key={i} className="callout">
      <b>{i?'Server':'Denne enhed'}</b>
      <p>{data.recipes.length} opskrifter · {data.stock.length} varer · {data.drafts.length} kladder</p>
      <p>{data.updated?stamp(data.updated):'Ingen gemte ændringer'}</p>
      {data.cook&&<p>I gang · {data.cook.recipe.title}</p>}
    </div>)}</div>
    {!!changed.length&&<p>Forskelle i {changed.join(', ').toLocaleLowerCase('da-DK')}.</p>}
    {!same(d.recipes,other.recipes)&&<><strong>Opskrifter med forskelle</strong><DiffRecipes local={d.recipes} remote={other.recipes}/></>}
    {!same(d.cook?.recipe,other.cook?.recipe)&&<><strong>Aktiv madlavning</strong><DiffRecipes local={d.cook?[d.cook.recipe]:[]} remote={other.cook?[other.cook.recipe]:[]}/></>}
    {!same(d.drafts,other.drafts)&&<><strong>Kladder med forskelle</strong><DiffRecipes local={d.drafts} remote={other.drafts}/></>}
  </>
}

export default function Connection(){
  const {d,put}=useKitchen()
  const [status,setStatus]=useState<Status>()
  const [secret,setSecret]=useState('')
  const [remote,setRemote]=useState<Remote>()
  const [last,setLast]=useState(()=>Number(localStorage.getItem(lastKey))||0)
  const [busy,working]=useState('')
  const [message,setMessage]=useState('')
  const [modelText,setModelText]=useState('')
  const [error,setError]=useState('')
  const lifecycle=useRef(new AbortController())
  const current=useRef(d)
  current.current=d

  async function request(path:string, options:RequestInit={}) {
    const response=await api('/api/'+path,{...options,cache:'no-store',redirect:'error',
      signal:AbortSignal.any([lifecycle.current.signal,AbortSignal.timeout(105000)])})
    const data=await response.json()
    if(!response.ok&&response.status!==409)throw Error(data.error||'Serveren afviste anmodningen.')
    return data
  }
  async function run(task:string,job:()=>Promise<void>){
    if(busy)return
    working(task)
    setMessage('')
    setError('')
    try {await job()}
    catch(e){
      setError(e instanceof Error&&e.name==='Error'?e.message:'Serveren svarer ikke. Kontrollér forbindelsen, og prøv igen. Du kan fortsætte lokalt.')
    }finally{working('')}
  }
  async function check(){
    const value=await request('status')
    if(typeof value.ai!=='boolean'||typeof value.sync!=='boolean')throw Error('Serverens status kunne ikke læses.')
    setStatus(value)
  }
  useEffect(()=>{
    const controller=new AbortController()
    lifecycle.current=controller
    void run('Kontrollerer serveren…',check)
    return ()=>controller.abort()
  },[])
  const headers={Authorization:'Bearer '+secret.trim(),'Content-Type':'application/json'}
  function complete(){
    const now=Date.now()
    localStorage.setItem(lastKey,String(now))
    setLast(now)
    setMessage('Synkronisering gennemført. Begge kopier er ens.')
    setRemote(undefined)
  }
  function compare(){
    void run('Henter serverens kopi…',async()=>{
      const snapshot=parseRemote(await request('sync',{headers}))
      if(snapshot.data&&same({...validate(current.current),updated:0},{...snapshot.data,updated:0})) complete()
      else setRemote(snapshot)
    })
  }
  async function synchronize(side:'local'|'server') {
    if(!remote)return
    const base=remote
    await run('Synkroniserer…',async()=>{
      const latest=parseRemote(await request('sync',{headers}))
      if(latest.revision!==base.revision||!same(latest.data,base.data)) {
        setRemote(latest)
        throw Error('En anden enhed har ændret serverens kopi. Sammenlign igen.')
      }
      if(current.current.updated!==d.updated)throw Error('Din lokale kopi er ændret. Gennemgå forskellene igen.')
      if(side==='server'&&latest.data) {
        const saved=await put({...latest.data,cook:latest.data.cook},'Serverens kopi er hentet.','Før synkronisering')
        if(!saved)throw Error('Kopien kunne ikke gemmes lokalt. Kontrollér ledig plads.')
      } else {
        const clean=validate(d)
        const payload=JSON.stringify({revision:base.revision,data:clean})
        if(new Blob([payload]).size>192*1024*1024)throw Error('Kopien er over 192 MiB. Brug eksport til fil i stedet.')
        if(latest.data&&!await put({},'','Synkronisering',latest.data))throw Error('Der er ikke plads til at bevare begge kopier.')
        const result=await request('sync',{headers,method:'PUT',body:payload})
        if(result.error) {
          setRemote(parseRemote(result))
          throw Error('Der er nye ændringer på serveren. Intet er overskrevet. Sammenlign igen.')
        }
        if(result.revision!==base.revision+1)throw Error('Synkronisering kunne ikke bekræftes. Sammenlign igen.')
      }
      complete()
    })
  }
  function testAI(){
    setModelText('')
    void run('Tester modellen…',async()=>{
      const result=await request('ai',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:'test'})})
      if(result.ok!==true)throw Error('Modellen gav et uventet svar.')
      setModelText('Modellen svarede korrekt på teksttesten. Billeder er ikke afprøvet.')
    })
  }
  const alert=<>{busy&&<p role="status">{busy}</p>}{error&&<div role="alert" className="callout warn">{error}</div>}</>
  return <>
    <Head title="Forbindelser" parent="settings"/>
    <div className="split">
      <div className="stack">
        <CloudPanel differences={other=><Differences other={other}/>}/>{!pages&&<Box title="Manuel synkronisering"><div className="stack">
          <div className="between"><strong>Egen server</strong>
            <span className={'pill '+(!status?.sync?'warn':'')}>{status?.sync?'Manuel':'Lokal lagring'}</span>
          </div>
          {status?.sync?<>
            <p>Indtast nøglen til din server på {location.host}. Sammenlign først, og vælg derefter, hvilken kopi der skal bruges. Nøglen gemmes ikke.</p>
            <label>Synkroniseringsnøgle<input type="password" autoComplete="off" value={secret} onChange={e=>setSecret(e.target.value)}/></label>
            <div className="row"><B c="primary" icon="cloud" disabled={!secret.trim()||!!busy} on={compare}>Sammenlign kopier</B>
              {secret&&<B c="bare" on={()=>{setSecret('');setRemote(undefined);setError('')}}>Fjern nøgle</B>}
            </div>
          </>:<p>{status?'Den valgfrie lokale server bruger BK_SYNC_TOKEN. Den er uafhængig af automatisk synkronisering med Supabase.':'Start appens lokale server for at bruge denne mulighed.'}</p>}
          <small>Seneste synkronisering · {last?stamp(last):'Aldrig'}</small>
          {message&&<div role="status" className="callout">{message}</div>}
          {!remote&&alert}
        </div></Box>}
        <Box title="AI og billedanalyse"><div className="stack">
          <span className="pill"><strong>På enheden</strong></span>
          <p>Find råvarer med eller uden etiketter. De indbyggede billedmodeller og dansk tekstgenkendelse kører lokalt uden abonnement. Dine køleskabsfotos bliver i browseren.</p>
          <B to="fridgeScan" icon="scan-line">Scan køleskab</B>
          <details><summary>Om genkendelsen</summary><p>Vælg Nærbillede til én vare eller Flere varer til en hel hylde. Modellerne kan tage fejl, især ved emballage og delvist skjulte varer. Du vælger, hvad der gemmes. Et foto kan ikke afgøre restmængde eller holdbarhed.</p><a href={import.meta.env.BASE_URL+'vision/info.html'} target="_blank" rel="noreferrer">Modeller og licenser</a></details>
          {pages?<p>En ekstern model er valgfri og kræver en separat server.</p>:<>
          <div className="between"><strong>Ekstern AI-tjeneste</strong><span className="pill">{status?.ai?'Konfigureret':'Ikke tilsluttet'}</span></div>
          {status?.ai?<><p>Modellen på {status.provider} modtager kun det, du aktivt vælger at analysere. En test sender en kort tekst uden personlige oplysninger. Din udbyder kan tage betaling.</p>
            <div><B icon="sparkles" disabled={!!busy} on={testAI}>Test AI-forbindelse</B></div>
            {modelText&&<div role="status" className="callout">{modelText}</div>}</>:
            <p>Tilføj modeladresse, modelnavn og eventuel nøgle på serveren. Du kan bruge lokal tekstgenkendelse og manuel indtastning imens.</p>}
          <div><B icon="refresh-cw" disabled={!!busy} on={()=>run('Kontrollerer…',async()=>{await check();setMessage('Serveren svarer. Indstillingerne er opdateret.')})}>Test forbindelse</B></div>
        </>}</div></Box>
      </div>
      <Box title="Mit privatliv"><div className="stack">
        <div className="callout"><strong>Du bestemmer</strong><p>Synkronisering kan overføre hele kogebogen med originalfotos og kladder til din server. Intet sendes til en model uden dit valg.</p></div>
        <div><strong>Kamera</strong><p>Giv adgang ved scanning, eller vælg et billede fra enheden.</p></div>
        <div><strong>Mikrofon</strong><p>Talegenkendelse kan sende lyd til browserens udbyder. Vælg tekst, hvis du vil undgå det.</p></div>
        <details><summary>Skift tilladelser</summary><p>Åbn webstedsindstillingerne ved siden af adressen i Chrome eller Edge. Vælg Kamera eller Mikrofon, og tillad eller blokér adgang.</p></details>
        <div><B icon="archive" to="backup">Data og backup</B></div>
      </div></Box>
    </div>
    {remote&&<Modal title="Sammenlign kopier" close={()=>{if(!busy){setRemote(undefined);setError('')}}}>
      {remote.data?<Differences other={remote.data}/>:<p>Serveren er tom. Du kan sende din første kopi.</p>}
      <p>Du vælger én samlet kopi, inklusive billeder, noter, indstillinger og aktive timere. Den fravalgte kopi gemmes lokalt i historikken.</p>
      {alert}
      <div className="row">
        <B icon="upload" c="primary" disabled={!!busy} on={()=>synchronize('local')}>Send enhedens kopi til serveren</B>
        {remote.data&&<>
          <B icon="download" disabled={!!busy} on={()=>synchronize('server')}>Brug serverens kopi her</B>
          <B c="bare" disabled={!!busy} on={()=>remote.data&&download(remote.data)}>Hent serverkopi som fil</B>
        </>}
        <B c="bare" disabled={!!busy} on={()=>{setRemote(undefined);setError('')}}>Annuller</B>
      </div>
    </Modal>}
  </>
}
