import {useEffect,useRef,useState} from 'react'
import {Icon} from '../ui'
import {errorText,formats,maxPages,renderPage,resetView,type Page} from './media'

function Preview({page}:{page:Page}){
  const node=useRef<HTMLDivElement>(null)
  const [failed,fail]=useState(false)
  useEffect(()=>{
    let keep=true
    const delay=setTimeout(()=>{
      renderPage(page,1200,true).then(canvas=>{
        if(!keep||!node.current) return
        canvas.setAttribute('role','img')
        canvas.setAttribute('aria-label',page.name+' · valgt udsnit')
        node.current.replaceChildren(canvas)
        fail(false)
      }).catch(()=>{if(keep)fail(true)})
    },45)
    return ()=>{keep=false;clearTimeout(delay)}
  },[page])
  return <>{failed&&<p role="alert">Udsnittet kan ikke vises. Prøv at nulstille det.</p>}<div ref={node} className="scanPreview"/></>
}

type CameraProps={add:(files:File[])=>void,close:()=>void,error:(msg:string)=>void}
function Camera({add,close,error}:CameraProps) {
  const ref=useRef<HTMLVideoElement>(null)
  const [ready,setReady]=useState(false)
  useEffect(()=>{
    let open=true
    let stream:MediaStream|undefined
    const stop=()=>stream?.getTracks().forEach(track=>track.stop())
    async function start(){
      try {
        if(!navigator.mediaDevices?.getUserMedia) throw Error()
        stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:2400},height:{ideal:1800}},audio:false})
        if(!open || !ref.current) {stop();return}
        ref.current.srcObject=stream
        await ref.current.play()
      } catch(e) {
        if(open) {
          close()
          error(e instanceof DOMException && e.name==='NotAllowedError'?'Kameraadgang blev afvist. Vælg et billede, eller skriv selv.':'Kameraet er ikke tilgængeligt. Vælg et billede, eller skriv selv.')
        }
      }
    }
    const hide=()=>{if(document.hidden){stop();close()}}
    document.addEventListener('visibilitychange',hide)
    // Defer by a task to avoid duplicate permission prompts in strict-mode development.
    const timer=setTimeout(start,0)
    return ()=>{open=false;clearTimeout(timer);stop();document.removeEventListener('visibilitychange',hide)}
  },[])
  function take(){
    const video=ref.current
    if(!video||!video.videoWidth) return
    const canvas=document.createElement('canvas')
    canvas.width=video.videoWidth
    canvas.height=video.videoHeight
    canvas.getContext('2d')!.drawImage(video,0,0)
    canvas.toBlob(blob=>{
      if(!ref.current) return
      close()
      if(!blob){error('Fotoet kunne ikke gemmes. Vælg et billede.');return}
      add([new File([blob],'Foto '+new Date().toLocaleTimeString('da-DK')+'.jpg',{type:'image/jpeg'})])
    },'image/jpeg',.98)
    setReady(false)
  }
  return <div>
    <div className="capture scanLive">
      <video muted playsInline autoPlay ref={ref} onCanPlay={()=>setReady(true)} aria-label="Direkte kameravisning"/>
      {!ready&&<span role="status">Venter på kamera …</span>}
    </div>
    <button className="shutter" disabled={!ready} onClick={take} aria-label="Tag billede"><Icon name="camera" size={32}/></button>
    <button className="btn outline" onClick={close}>Luk kamera</button>
  </div>
}

export type CaptureProps={
  page:string,pages:Page[],setPages:(pages:Page[])=>void,files:(files:File[])=>void,
  place:string,setPlace:(v:string)=>void,provider:string,read:(external:boolean)=>void,
  busy:string,error:(msg:string)=>void,go:(page:string)=>void,recognize:(mode:'shelf'|'close',labels:boolean)=>void
}
export function Capture({page,pages,setPages,files,place,setPlace,provider,read,recognize,busy,error,go}:CaptureProps) {
  const [detail,chooseDetail]=useState(false)
  const [labels,includeLabels]=useState(false)
  const input=useRef<HTMLInputElement>(null)
  const [index,select]=useState(0)
  const [camera,openCamera]=useState(false)
  const [optIn,choose]=useState(false)
  const pos=Math.min(index,pages.length-1)
  const selected=pages[pos]
  const fridge=page==='fridgeScan'
  const onlyFile=page==='file'
  const full=pages.length>=maxPages
  const hint=fridge?'Tag ét billede pr. hylde i godt lys. Gå tættere på små varer, eller beskær billedet, før du scanner.':'Hold kameraet lige over opskriften i godt lys. Få alle fire hjørner med.'
  function update(patch:Partial<Page>) {
    setPages(pages.map((p,i)=>i===pos?{...p,...patch}:p))
    choose(false)
  }
  function move(by:number){
    const changed=[...pages]
    const [item]=changed.splice(pos,1)
    changed.splice(pos+by,0,item)
    setPages(changed)
    select(pos+by)
    choose(false)
  }
  function add(filesIn:File[]){
    if(!filesIn.length || busy) return
    choose(false)
    select(pages.length)
    files(filesIn)
  }
  const browse=<button className="btn outline" disabled={full||camera} onClick={()=>input.current?.click()}><Icon name="image"/>{pages.length?'Tilføj filer':'Vælg filer'}</button>
  const startCamera=()=>{error('');openCamera(true)}
  const cameraButton=<button className="btn primary" disabled={full} onClick={startCamera}><Icon name="camera"/>{pages.length?'Tag endnu et foto':'Åbn kamera'}</button>
  const manual=<button className="btn outline" onClick={()=>go(fridge?'ingredient':'text')}><Icon name="pencil"/>{fridge?'Tilføj manuelt':'Indsæt tekst'}</button>
  const sliders=[['left','Venstre'],['right','Højre'],['top','Top'],['bottom','Bund']] as const
  return <div className="split">
    <div className="stack" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(!camera)add(Array.from(e.dataTransfer.files))}}>
      <input hidden ref={input} type="file" multiple accept={formats+(fridge?'':',application/pdf')} onChange={e=>{add(Array.from(e.target.files||[]));e.target.value=''}}/>
      {camera?<Camera close={()=>openCamera(false)} add={add} error={error}/>:selected?
        <div className="card stack">
          <div className="between">
            <h2>{fridge?'Foto':'Side'} {pos+1} af {pages.length}</h2>
            <button className="btn outline" onClick={()=>{const {left,right,top,bottom}=selected.crop;update({rot:(selected.rot+90)%360,crop:{top:left,left:bottom,bottom:right,right:top}})}}><Icon name="rotate-cw"/>Rotér</button>
          </div>
          <Preview page={selected}/>
          {selected.layer&&<label className="row"><input type="checkbox" checked={!!selected.forceImage} onChange={e=>update({forceImage:e.target.checked})}/><span>Læs siden som billede, hvis PDF-teksten er mangelfuld</span></label>}
          <details className="scanCrop">
            <summary>Beskær eller ret lyset</summary>
            <div className="stack">
              <small>Træk ind fra kanterne. Originalen bevares.</small>
              <div className="half">{sliders.map(([key,title])=><label key={key}>{title} · {selected.crop[key]} %
                <input type="range" min={0} max={90-selected.crop[({left:'right',top:'bottom',right:'left',bottom:'top'} as const)[key]]} value={selected.crop[key]} onChange={e=>update({crop:{...selected.crop,[key]:Number(e.target.value)}})}/>
              </label>)}</div>
              <label>Lysstyrke · {selected.brightness} %<input type="range" min={60} max={160} value={selected.brightness} onChange={e=>update({brightness:Number(e.target.value)})}/></label>
              <button className="btn outline" onClick={()=>update(resetView())}><Icon name="undo-2"/>Nulstil udsnit og lys</button>
              {selected.layer&&<small>Hele PDF-siden bruger tekstlaget. Et udsnit eller en rotation bruger billedlæsning.</small>}
            </div>
          </details>
          <div className="row">{cameraButton}{browse}</div>
        </div>:onlyFile?
        <div className="card stack"><h2>Vælg dine sider</h2><div className="drop"><Icon name="upload" size={36}/><h3>Slip billeder eller en PDF her</h3><small>JPG, PNG, WebP eller PDF · Flere sider kan samles</small>{browse}</div></div>:
        <div className={'capture scanStart'+(fridge?' fridgeWelcome':'')} style={fridge?{backgroundImage:'linear-gradient(180deg,rgba(8,33,25,.6),rgba(8,33,25,.88)),url('+import.meta.env.BASE_URL+'photos/fridge.webp)'}:undefined}><div className="stack">
          <Icon name={fridge?'scan-fridge':'scan-recipe'} size={58}/>
          <h2>{fridge?'Fra hylde til lager':'Fra side til opskrift'}</h2>
          <p>{fridge?'Genkend råvarer uden etiketter. Dine fotos bliver på enheden.':'Du vælger selv, hvornår kameraet tændes.'}</p>
          <div className="row">{cameraButton}{browse}</div>
        </div></div>}
      <small>JPG, PNG eller WebP{fridge?'':' og PDF'} · Højst 8 sider, 16 MB pr. fil og 32 MB i alt.</small>
    </div>
    <div className="stack">
      <div className="card stack">
        <h2>{fridge?'Find råvarer':pages.length||onlyFile?'Rækkefølge':'Få hele siden med'}</h2>
        {!pages.length&&<p className="muted">{onlyFile?'Her kan du flytte siderne, når du har valgt dem.':hint}</p>}
        {fridge&&<label>Placering<select value={place} onChange={e=>setPlace(e.target.value)}>{places.map(v=><option key={v}>{v}</option>)}</select></label>}
        <div>
          <div className="between"><strong>{fridge?'Fotos':'Sider'} i scanningen</strong><span className="pill" aria-live="polite">{pages.length}</span></div>
          {pages.map((p,i)=><div className="line" key={p.id}>
            <button className={'row scanPage'+(i===pos?' chosen':'')} aria-pressed={i===pos} disabled={camera} onClick={()=>select(i)}>
              <img src={p.preview} alt=""/><span><strong>{i+1}. {p.name}</strong><br/><small>{p.layer?'PDF med tekst':'Billede'}</small></span>
            </button>
            <button className="iconbtn outline" aria-label={'Fjern side '+(i+1)} disabled={camera} onClick={()=>{setPages(pages.filter(x=>x!==p));choose(false);select(i)}}><Icon name="trash-2"/></button>
          </div>)}
        </div>
        {pages.length>1&&<div className="row">
          <button className="btn outline" disabled={pos<1||camera} onClick={()=>move(-1)}><Icon name="chevron-up"/>Flyt op</button>
          <button className="btn outline" disabled={pos===pages.length-1||camera} onClick={()=>move(1)}><Icon name="chevron-down"/>Flyt ned</button>
        </div>}
        {fridge?<div className="stack visionChoice">
          <div className="between"><strong>Motiv</strong><span className="pill"><Icon name="shield-check" size={16}/>Lokal AI</span></div>
          <div className="visionModes" role="group" aria-label="Vælg motiv">
            <button type="button" aria-pressed={!detail} onClick={()=>chooseDetail(false)}><Icon name="refrigerator"/>Flere varer</button>
            <button type="button" aria-pressed={detail} onClick={()=>chooseDetail(true)}><Icon name="scan-focus"/>Nærbillede</button>
          </div>
          <small>{detail?'Én vare pr. foto. Hurtigst til frugt, grønt og mejeri.':'Til en hylde eller skuffe. Tjek forslagene på billedet, før du gemmer.'}</small>
          <label className="row"><input type="checkbox" checked={labels} onChange={e=>includeLabels(e.target.checked)}/><Icon name="check-label"/>Læs også etiketter</label>
          <small><Icon name="scan-barcode" size={18}/> Vis varenavnet på emballagen. Scanneren læser tekst, ikke stregkoder.</small>
          <button type="button" className="btn primary" disabled={!pages.length||camera} onClick={()=>recognize(detail?'close':'shelf',labels)}><Icon name="sparkles"/>Genkend råvarer</button>
        </div>:<p className="callout">Siderne læses her på enheden. Håndskrift og svage tal kan være svære at læse. Sammenlign med originalen, før du gemmer.</p>}
        <button className={fridge?'btn outline':'btn primary'} disabled={!pages.length||camera} onClick={()=>read(false)}><Icon name="scan-text"/>{fridge?'Læs etiketter lokalt':'Læs og gennemgå'}</button>
        <details className="scanCrop"><summary>Valgfri ekstern billedanalyse</summary>
          {provider?<div className="stack">
            <p>{fridge?'Du kan bruge din egen servermodel. ':'En billedmodel kan forsøge at tyde håndskrift. '}Vælg kun dette, hvis du vil sende de viste udsnit til {provider}.</p>
            <label className="row"><input type="checkbox" checked={optIn} onChange={e=>choose(e.target.checked)}/><span>Send {pages.length} udsnit uden billedmetadata denne gang</span></label>
            <button className="btn outline" disabled={!optIn||!pages.length||camera} onClick={()=>{choose(false);read(true)}}>Send og gennemgå</button>
          </div>:<div className="stack"><p>Ingen ekstern model er tilsluttet. Den lokale analyse fungerer uden konto og nøgle.</p><button className="btn outline" onClick={()=>go('connection')}>Se forbindelser</button></div>}
        </details>
      </div>
      <div className="callout stack"><strong>Andre muligheder</strong><div className="row">{!selected&&onlyFile&&!camera&&cameraButton}{manual}</div></div>
    </div>
  </div>
}
export const places=['Køleskab','Fryser','Skab']

