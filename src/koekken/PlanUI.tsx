import type {Meal,Need,Recipe} from '../types'
import {fmt} from '../domain'
import {B,Icon,Pic} from '../ui'
import {KitchenBadge,KitchenIcon} from './KitchenAssets'
import './plan.css'

type SlotProps = {
 date:string, day:string, short:string, current:boolean, tomorrow:boolean,
 meal?:Meal, recipe?:Recipe, active:boolean,
 onOpen:()=>void, onSwap:()=>void, onLock:(locked:boolean)=>void, onAdd?:()=>void
}

// Navigation, replacement, locking and adding another meal are independent controls.
export function MealSlot({date,day,short,current,tomorrow,meal,recipe,active,onOpen,onSwap,onLock,onAdd}:SlotProps) {
 const editable=meal&&!meal.done&&!active
 const title=recipe?.title||'Tilføj en ret'
 const label=title+' '+day
 const status=[
  current?'I dag':'',meal?.done?'Tilberedt':active?'I gang':meal?.locked?'Låst':'',
  recipe?.minutes?recipe.minutes+' min.':'',meal?meal.servings+' pers.':'Ingen planer endnu',
  recipe?.demo?'Eksempel':''
 ].filter(Boolean).join(' · ')
 const lockLabel=(meal?.locked?'Lås op for ':'Lås ')+label
 return <div data-mk="MealSlot" className="line w-row mk-meal" role="group" aria-label={day}>
  <button type="button" className="w-day" onClick={onOpen} aria-label={label+' · '+(!meal&&tomorrow?'I morgen · ':'')+status}>
   <time dateTime={date} className={'w-date '+(current?'now':'')}>
    <small>{short}</small><b>{Number(date.slice(-2))}</b>
   </time>
   {recipe?<Pic r={recipe} cls="w-thumb"/>:<span className="tileIcon"><Icon name="plus"/></span>}
   <span className="w-copy"><strong>{title}</strong><small>{status}</small></span>
   {!meal&&tomorrow&&<span className="mk-next-day"><KitchenBadge name="box"/></span>}
   {meal?.done&&<Icon name="check-circle"/>}
  </button>
  {(editable||onAdd)&&<span className="w-actions">
   {editable&&<>
    {!meal.locked&&<B c="bare" title={'Byt '+label} icon="swap-meal" on={onSwap}/>}
    <button type="button" className={'iconbtn '+(meal.locked?'soft':'bare')}
     aria-pressed={!!meal.locked} aria-label={lockLabel} title={lockLabel} onClick={()=>onLock(!meal.locked)}>
     {meal.locked?<KitchenIcon name="lock-meal"/>:<Icon name="unlock" size={18}/>}
    </button>
   </>}
   {onAdd&&<B c="bare" title={'Tilføj endnu en ret '+day} icon="plus" on={onAdd}/>}
  </span>}
 </div>
}

const item=(n:Need)=>[fmt(n.amount,n.unit),n.name].filter(Boolean).join(' ')

// A partly covered requirement remains outstanding even when some stock was found.
export function MatchBar({all,missing,first,title,review}:{all:Need[],missing:Need[],first:string[],title:string,review:Set<string>}) {
 const total=all.length
 const covered=all.filter(n=>n.amount===0&&n.total!==null&&!n.check&&!review.has(n.key)).length
 const pending=all.filter(n=>review.has(n.key))
 const check=missing.filter(n=>n.check)
 const required=missing.filter(n=>!n.check)
 const partial=missing.filter(n=>n.used>0)
 const availability=covered+' af '+total+' råvarer dækket'
 return <div data-mk="MatchBar" className="mk-match">
  {!total?<small>Ingen råvarer. Tilføj ingredienser, så vi kan sammenligne med dit lager.</small>:<>
   <div className="mk-match-heading">
    {check.length>0?<span className="pill warn"><KitchenIcon name="check-home" size={17}/>Tjek hjemme</span>
      :pending.length?<span className="pill warn">Tjek opskriften</span>
      :required.length?<span className="pill warn">Mangler {required.length} {required.length===1?'vare':'varer'}</span>
      :<span className="pill"><KitchenIcon name="match-recipe" size={17}/>Kan laves nu</span>}
    <strong>{availability}</strong>
   </div>
   <progress aria-label={'Råvarer på lager til '+title} max={total} value={covered} aria-valuetext={availability}/>
   {pending.length>0&&<small>Kontrollér mængden i kilden for {pending.map(n=>n.name).join(', ')}.</small>}
   {first.length>0&&<small className="mk-use"><KitchenIcon name="use-first" size={17}/>Brug først {first.join(', ')}.</small>}
   {required.length>0&&<small>Mangler {required.map(item).join(', ')}.</small>}
   {check.length>0&&<small>Tjek hjemme – {check.map(item).join(', ')}.</small>}
   {!!partial.length&&<small>Delvist dækket – {partial.map(n=>n.name+' ('+fmt(n.used,n.unit)+' af '+fmt(n.total,n.unit)+')').join(', ')}.</small>}
   {covered===total&&!first.length&&<small>På lager – {all.map(n=>fmt(n.used,n.unit)+' '+n.name).join(', ')}.</small>}
  </>}
 </div>
}
