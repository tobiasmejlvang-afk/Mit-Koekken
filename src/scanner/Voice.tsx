import {useEffect,useRef,useState} from 'react'
import {Icon} from '../ui'
type Recognition={
  lang:string,continuous:boolean,interimResults:boolean,
  onresult:(e:{resultIndex:number,results:ArrayLike<{isFinal:boolean,0:{transcript:string}}>})=>void,
  onend:()=>void,onerror:(e:{error:string})=>void,start:()=>void,abort:()=>void,stop:()=>void
}
type SpeechApi={SpeechRecognition?:new()=>Recognition,webkitSpeechRecognition?:new()=>Recognition}
export function Voice({append,go,active}:{append:(s:string)=>void,go:()=>void,active:(v:boolean)=>void}){
  const api=window as SpeechApi
  const Speech=api.SpeechRecognition||api.webkitSpeechRecognition
  const [consent,setConsent]=useState(false)
  const [listening,listen]=useState(false)
  const [error,warn]=useState('')
  const mic=useRef<Recognition|null>(null)
  function stop(){
    mic.current?.stop()
    listen(false)
    active(false)
    setConsent(false)
  }
  useEffect(()=>{
    const hide=()=>{if(document.hidden)stop()}
    document.addEventListener('visibilitychange',hide)
    return ()=>{
      document.removeEventListener('visibilitychange',hide)
      const session=mic.current
      mic.current=null
      session?.abort()
      active(false)
    }
  },[])
  function start(){
    if(!Speech||!consent||mic.current)return
    warn('')
    try {
      const session=new Speech()
      session.lang='da-DK'
      session.continuous=true
      session.interimResults=false
      session.onresult=e=>{
        if(mic.current!==session)return
        for(let i=e.resultIndex;i<e.results.length;i++) if(e.results[i].isFinal) append(e.results[i][0].transcript.trim())
      }
      session.onerror=e=>{
        if(mic.current!==session)return
        warn(e.error==='not-allowed'||e.error==='service-not-allowed'?'Mikrofonen blev afvist. Skriv videre i tekstfeltet.':'Diktering kunne ikke gennemføres. Prøv igen, eller skriv videre.')
      }
      session.onend=()=>{
        if(mic.current!==session)return
        mic.current=null
        listen(false)
        active(false)
        setConsent(false)
      }
      mic.current=session
      session.start()
      listen(true)
      active(true)
    } catch {
      mic.current=null
      warn('Kunne ikke åbne mikrofonen. Fortsæt med tekst.')
    }
  }
  return <section className="card stack">
    <h2>Din stemme</h2>
    <p className="pill" role="status"><Icon name="mic" size={16}/>{listening?'Lytter på dansk':'Mikrofon slukket'}</p>
    {Speech?<><p>Browserens talegenkendelse kan sende din stemme til browserleverandøren. Du kan også skrive direkte.</p>
      {!listening&&<label className="row"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/><span>Tillad ekstern talegenkendelse denne gang</span></label>}
      <button className="btn primary" onClick={listening?stop:start} disabled={!listening&&!consent}><Icon name={listening?'pause':'mic'}/>{listening?'Stop diktering':'Start diktering'}</button>
    </>:<p>Denne browser understøtter ikke diktering. Brug feltet til at skrive eller indsætte tekst.</p>}
    {error&&<div className="callout scanError" role="alert">{error}</div>}
    <button className="btn outline" onClick={go}><Icon name="pencil"/>Skriv i stedet</button>
  </section>
}

