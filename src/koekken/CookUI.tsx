import {useId, useState} from 'react'
import {B, Modal, Num} from '../ui'
import {uid, type Timer} from '../types'
import {KitchenArt, KitchenIcon} from './KitchenAssets'
import './cook.css'

function displayTime(ms:number) {
  const seconds=Math.max(0, Math.ceil(ms/1000))
  const parts=[Math.floor(seconds/60)%60,seconds%60]
  if(seconds>=3600)parts.unshift(Math.floor(seconds/3600))
  return parts.map(n=>String(n).padStart(2,'0')).join(':')
}

// The app clock in main.tsx owns expiration and alarms. All cards share a single display clock.
export function KitchenTimer({timer,now,onChange,onRemove}:{
  timer:Timer,now:number,onChange:(timer:Timer)=>void,onRemove:()=>void
}) {
  const [reset,ask]=useState(false)
  const [minutes,set]=useState<number|null>(null)
  const {name,end,left,notified}=timer
  const paused=left!==undefined
  const remaining=notified?0:left??end-now
  const done=remaining<=0
  function toggle() {
    const current=Date.now()
    if(paused)onChange({...timer,end:current+left,left:undefined})
    else if(end>current)onChange({...timer,left:end-current})
  }
  function restart() {
    if(!minutes)return
    // v1 stores no original duration. Ask instead of guessing, and give the new alarm a fresh id.
    onChange({id:uid(),name,end:Date.now()+minutes*60000})
    ask(false)
  }
  return <section className={'mk-timer'+(done?' mk-timer-done':'')} aria-label={name} data-mk="KitchenTimer">
    <div className="mk-clock">
      <KitchenArt name="timer" size={66}/>
      <div>
        <h3>{name}</h3>
        <p className="mk-digits" role="timer" aria-label={name}>{displayTime(remaining)}</p>
      </div>
    </div>
    <div className="between">
      <strong className="mk-timer-state">{done?'Udløbet':paused?'På pause':'Tæller ned'}</strong>
      <div className="row tight">
        {done?<B c="primary" icon="refresh-cw" title={'Start igen · '+name} on={()=>{set(null);ask(true)}}>Start igen</B>:
        <B c="primary" icon={paused?'play':'pause'} title={(paused?'Fortsæt · ':'Sæt på pause · ')+name} on={toggle}>
          {paused?'Fortsæt':'Pause'}
        </B>}
        <B icon="x" title={'Fjern timer · '+name} on={onRemove}/>
      </div>
    </div>
    {reset&&<Modal title="Start timeren igen" close={()=>ask(false)}>
      <b>{name}</b>
      <Num label="Minutter til genstart" value={minutes} set={set}/>
      <B c="primary" icon="play" disabled={!minutes} on={restart}>Start igen</B>
    </Modal>}
  </section>
}

export function TasteNote({dish,previous,value,onChange}:{
  dish:string,previous:string,value:string,onChange:(value:string)=>void
}) {
  const id=useId()
  return <div className="mk-note" data-mk="TasteNote">
    <label htmlFor={id}><KitchenIcon name="taste-note" size={22}/>Smagsnote</label>
    <small id={id+'-dish'}>{dish}</small>
    <textarea id={id} rows={4} maxLength={250000} value={value} aria-describedby={id+'-dish'}
      placeholder="Hvad vil du ændre næste gang?"
      onChange={event=>onChange(event.target.value)} />
    {previous&&<details><summary>Tidligere noter</summary><p className="pre">{previous}</p></details>}
  </div>
}
