import {KitchenArt} from '../koekken/KitchenAssets'
import {useEffect,useRef,useState} from 'react'
import {Icon} from '../ui'
import {methods} from './handwritten'
import {KitchenChoice} from '../koekken/ai/KitchenAssist'
import {ChefIcon} from '../koekken/ai/KitchenReview'
import type {Kind} from '../koekken/ai/kitchen'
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
  handwriting:(variant:string)=>void,
  smart?:(kind:Kind,onPC:boolean)=>void,pc?:boolean,
  page:string,pages:Page[],setPages:(pages:Page[])=>void,files:(files:File[])=>void,
  place:string,setPlace:(v:string)=>void,read:(raw?:boolean)=>void,resume?:()=>void,
  busy:string,error:(msg:string)=>void,go:(page:string)=>void,recognize:(mode:'shelf'|'close'|'fast'|'zoom',labels:boolean)=>void
}
export function Capture({handwriting,smart,pc,page,pages,setPages,files,place,setPlace,read,resume,recognize,busy,error,go}:CaptureProps) {
  const [method,chooseMethod]=useState<string>('htr-pagep')
  const [detail,chooseDetail]=useState(false)
  const [labels,includeLabels]=useState(false)
  const input=useRef<HTMLInputElement>(null)
  const [index,select]=useState(0)
  const [camera,openCamera]=useState(false)
  const pos=Math.min(index,pages.length-1)
  const selected=pages[pos]
  const fridge=page==='fridgeScan'
  const onlyFile=page==='file'
  useEffect(()=>{
    function paste(e:ClipboardEvent){
      if(camera||busy||e.defaultPrevented||!e.clipboardData?.files.length||
        (e.target instanceof Element&&e.target.closest('input,textarea,[contenteditable]')))return
      const images=Array.from(e.clipboardData.files).filter(f=>f.type.startsWith('image/'))
      if(images.length){e.preventDefault();add(images)}
    }
    window.addEventListener('paste',paste)
    return ()=>window.removeEventListener('paste',paste)
  },[camera,busy,pages])
  const full=pages.length>=maxPages
  const hint=fridge?'Tag ét billede pr. hylde i godt lys. Gå tættere på små varer, eller beskær billedet, før du scanner.':'Hold kameraet lige over opskriften i godt lys. Få alle fire hjørner med.'
  function update(patch:Partial<Page>) {
    setPages(pages.map((p,i)=>i===pos?{...p,...patch}:p))
  }
  function move(by:number){
    const changed=[...pages]
    const [item]=changed.splice(pos,1)
    changed.splice(pos+by,0,item)
    setPages(changed)
    select(pos+by)
  }
  function add(filesIn:File[]){
    if(!filesIn.length || busy) return
    select(pages.length)
    files(filesIn)
  }
  const browse=<button className="btn outline" disabled={full||camera} onClick={()=>input.current?.click()}><Icon name="import-file"/>{pages.length?'Tilføj filer':'Vælg filer'}</button>
  const startCamera=()=>{error('');openCamera(true)}
  const phone=useRef<HTMLInputElement>(null)
  const nativeCamera=!fridge&&/Android|iPhone|iPad/i.test(navigator.userAgent)&&!camera&&<button type="button" className="btn outline" disabled={full} onClick={()=>phone.current?.click()}><Icon name="camera"/>Brug enhedens kameraapp</button>
  const cameraButton=<button className="btn primary" disabled={full} onClick={startCamera}>{pages.length?<ChefIcon name="retake"/>:<Icon name="camera"/>}{pages.length?'Tag endnu et foto':'Åbn kamera'}</button>
  const manual=<button className="btn outline" onClick={()=>go(fridge?'ingredient':'text')}><Icon name={fridge?'pencil':'paste-text'}/>{fridge?'Tilføj manuelt':'Indsæt tekst'}</button>
  const actions=selected&&!camera&&!fridge&&<div className="scanActions">
    <div className="row">
      {resume&&<button type="button" className="btn primary" onClick={resume}><Icon name="pencil"/>Fortsæt gennemgang</button>}
      <button type="button" className={resume?'btn outline':'btn primary'} onClick={()=>read()}><Icon name="scan-text"/>Læs og gennemgå</button>
    </div>
    <small>{resume?'En ny læsning starter forfra. Fortsæt for at beholde dine rettelser.':'Trykt opskrift · Lyset og skæve linjer kontrolleres automatisk.'}</small>
  </div>
  const sliders=[['left','Venstre'],['right','Højre'],['top','Top'],['bottom','Bund']] as const
  return <div className="split">
    <div className="stack" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(!camera)add(Array.from(e.dataTransfer.files))}}>
      <input hidden ref={input} type="file" multiple accept={formats+(fridge?'':',application/pdf')} onChange={e=>{add(Array.from(e.target.files||[]));e.target.value=''}}/>
      {nativeCamera&&<input hidden ref={phone} type="file" capture="environment" accept="image/*" onChange={e=>{add(Array.from(e.target.files||[]));e.target.value=''}}/>}
      {camera?<Camera close={()=>openCamera(false)} add={add} error={error}/>:selected?
        <div className="card stack">
          <div className="between">
            <h2>{fridge?'Foto':'Side'} {pos+1} af {pages.length}</h2>
            <button className="btn outline" onClick={()=>{const {left,right,top,bottom}=selected.crop;update({rot:(selected.rot+90)%360,crop:{top:left,left:bottom,bottom:right,right:top}})}}><Icon name="rotate-cw"/>Rotér</button>
          </div>
          <Preview page={selected}/>
          {actions}
          {selected.layerNote&&<small>{selected.layerNote}</small>}
          {selected.layer&&<label className="row"><input type="checkbox" checked={!!selected.forceImage} onChange={e=>update({forceImage:e.target.checked})}/><span>Læs siden som billede, hvis PDF-teksten er mangelfuld</span></label>}
          <details className="scanCrop">
            <summary>Beskær eller ret lyset</summary>
            <div className="stack">
              <small>Træk ind fra kanterne. Originalen bevares.</small>
              <div className="half">{sliders.map(([key,title])=><label key={key}>{title} · {selected.crop[key]} %
                <input type="range" min={0} max={90-selected.crop[({left:'right',top:'bottom',right:'left',bottom:'top'} as const)[key]]} value={selected.crop[key]} onChange={e=>update({crop:{...selected.crop,[key]:Number(e.target.value)}})}/>
              </label>)}</div>
              <label>Lysstyrke · {selected.brightness} %<input type="range" min={60} max={160} value={selected.brightness} onChange={e=>update({brightness:Number(e.target.value)})}/></label>
              {!fridge&&<button type="button" className="btn outline" onClick={()=>read(true)}><Icon name="rotate-cw"/>Læs billederne uden automatisk forbedring</button>}
              <button className="btn outline" onClick={()=>update(resetView())}><Icon name="undo-2"/>Nulstil udsnit og lys</button>
              {selected.layer&&<small>Hele PDF-siden bruger tekstlaget. Et udsnit eller en rotation bruger billedlæsning.</small>}
            </div>
          </details>
          <div className="row">{cameraButton}{browse}</div>
        </div>:onlyFile?
        <div className="card stack"><h2>Vælg dine sider</h2><div className="drop"><KitchenArt name="recipe-camera" size={108}/><h3>Slip billeder eller en PDF her</h3><small>Du kan også indsætte et skærmbillede med Ctrl + V.</small>{browse}</div></div>:
        <div className={'capture scanStart'+(fridge?' fridgeWelcome':'')} style={fridge?{backgroundImage:'linear-gradient(180deg,rgba(8,33,25,.6),rgba(8,33,25,.88)),url('+import.meta.env.BASE_URL+'photos/fridge.webp)'}:undefined}><div className="stack">
          <Icon name={fridge?'scan-fridge':'scan-recipe'} size={58}/>
          <h2>{fridge?'Fra hylde til lager':'Fra side til opskrift'}</h2>
          <p>{fridge?'Genkend råvarer uden etiketter. Lokal læsning holder dine fotos på enheden.':'Du vælger selv, hvornår kameraet tændes.'}</p>
          <div className="row">{cameraButton}{browse}</div>
          {!fridge&&<small>Har du et skærmbillede? Indsæt med Ctrl + V.</small>}
        </div></div>}
      <small>JPG, PNG eller WebP{fridge?'':' og PDF'} · Op til 8 sider pr. opskrift, 16 MB pr. fil og 32 MB i alt.</small>
    </div>
    <div className="stack">
      {!fridge&&!camera&&pages.length>0&&<div className="card stack">
        <h2>Læs håndskrift</h2>
        <label>Lokal model<select value={method} onChange={e=>chooseMethod(e.target.value)}>{methods.map(([id,label,size])=><option key={id} value={id}>{label} · {size}</option>)}</select></label>
        <small>Billederne bliver på enheden. På nettet hentes modellen første gang. Tjek alle tal og brøker.</small>
        <button type="button" className="btn outline" onClick={()=>handwriting(method)}><Icon name="scan-text"/>Læs hele opskriften</button>
      </div>}
      {smart&&!fridge&&!camera&&pages.length>0&&<KitchenChoice pc={!!pc} key={JSON.stringify(pages.map(p=>[p.id,p.rot,p.crop,p.brightness,p.forceImage]))} fridge={false} pages={pages} send={smart}/>}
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
            <button className="iconbtn outline" aria-label={'Fjern side '+(i+1)} disabled={camera} onClick={()=>{setPages(pages.filter(x=>x!==p));select(i)}}><Icon name="trash-2"/></button>
          </div>)}
        </div>
        {pages.length>1&&<div className="row">
          <button className="btn outline" disabled={pos<1||camera} onClick={()=>move(-1)}><Icon name="chevron-up"/>Flyt op</button>
          <button className="btn outline" disabled={pos===pages.length-1||camera} onClick={()=>move(1)}><Icon name="chevron-down"/>Flyt ned</button>
        </div>}
        {fridge?<div className="stack visionChoice">
          <div className="between"><strong>Motiv</strong><span className="pill"><Icon name="shield-check" size={16}/>Lokal AI</span></div>
          <div className="visionModes" role="group" aria-label="Vælg motiv">
            <button type="button" aria-pressed={!detail} onClick={()=>chooseDetail(false)}><ChefIcon name="shelf"/>Flere varer</button>
            <button type="button" aria-pressed={detail} onClick={()=>chooseDetail(true)}><Icon name="scan-focus"/>Nærbillede</button>
          </div>
          <small>{detail?'Én vare pr. foto. Hurtigst til frugt, grønt og mejeri.':'Til en hylde eller skuffe. Tjek forslagene på billedet, før du gemmer.'}</small>
          <label className="row"><input type="checkbox" checked={labels} onChange={e=>includeLabels(e.target.checked)}/><Icon name="check-label"/>Læs også etiketter</label>
          <small><Icon name="scan-barcode" size={18}/> Stregkode · Vis varenavnet på emballagen. Scanneren læser kun teksten.</small>
          <button type="button" className="btn primary" disabled={!pages.length||camera} onClick={()=>recognize(detail?'close':'shelf',labels)}><Icon name="sparkles"/>Genkend råvarer</button>
          {!detail&&pages.length>0&&<><div className="row">
            <button type="button" className="btn outline" disabled={camera} onClick={()=>recognize('fast',labels)}>Lynscan</button>
            <button type="button" className="btn outline" disabled={camera} onClick={()=>recognize('zoom',labels)}>Lynscan med lup</button>
          </div><small>Lynscan undersøger hele hylden. Med lup undersøges også fire udsnit. Modellen fylder 38 MB og hentes første gang.</small></>}
        </div>:<small>Læsningen sker på enheden. Sammenlign især mængder med originalen.</small>}
        {fridge&&<button className="btn outline" disabled={!pages.length||camera} onClick={()=>read()}><Icon name="scan-text"/>Læs etiketter lokalt</button>}
        {smart&&fridge&&!camera&&pages.length>0&&<KitchenChoice pc={!!pc} key={JSON.stringify(pages.map(p=>[p.id,p.rot,p.crop,p.brightness]))} fridge={fridge} pages={pages} send={smart}/>}

      </div>
      <div className="callout stack"><strong>Andre muligheder</strong><div className="row">{!selected&&onlyFile&&!camera&&cameraButton}{nativeCamera}{manual}</div></div>
    </div>
  </div>
}
export const places=['Køleskab','Fryser','Skab']

