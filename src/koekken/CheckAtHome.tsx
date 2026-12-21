import type {Data,Need} from '../types'
import {needs} from '../domain'
import {foodKey,fmt} from '../domain/units'
import {B,useKitchen} from '../ui'
import {KitchenIcon} from './KitchenAssets'
import './checkHome.css'

// Household decisions share the existing list/undo snapshot. They are never
// stock amounts or purchase credits. A new demand or changed stock needs a new answer.
const prefix=(item:Need)=>'home:'+JSON.stringify(item.key)+':'
const sameFood=(item:Need,d:Data)=>d.stock.filter(s=>foodKey(s.name)===foodKey(item.name))
function key(item:Need,d:Data){
 return prefix(item)+JSON.stringify([item.total,item.used,item.amount,
   item.sources.map(s=>[s.id,s.amount,d.meals.find(m=>m.id===s.id)?.servings]),
   sameFood(item,d).map(s=>[s.id,s.amount,s.unit,s.confirmed,s.updated])])
}
// Match the shopping list's active plan and keep answers only for identical needs.
export function currentHomeKeys(d:Data){
 const include=d.mode['Indkøb']!=='Manuel'||d.mode.planList==='yes'
 const meals=d.meals.filter(m=>!m.done&&(!m.date||include))
 return new Set(needs(d.recipes,meals,d.stock).filter(x=>x.check&&x.amount!==0).map(x=>key(x,d)))
}
export function homeAnswer(item:Need,d:Data){
 if(!item.check)return null
 const v=d.checks[key(item,d)]
 return v===1?true:v===0?false:null
}
export function CheckAtHome({item}:{item:Need}){
 const {d,put}=useKitchen()
 const answer=homeAnswer(item,d),stock=sameFood(item,d)
 function select(next:boolean){
  const checks=Object.fromEntries(Object.entries(d.checks).filter(([k])=>!k.startsWith(prefix(item))))
  if(answer!==next)checks[key(item,d)]=Number(next)
  put({checks},answer===next?'Svar nulstillet':'Vurderingen er gemt')
 }
 return <div data-mk="CheckAtHome" className="mk-home-check" role="group" aria-label={'Tjek hjemme · '+item.name}>
  <span><KitchenIcon name="check-home" size={18}/><strong>{answer===null?'Tjek hjemme':answer?'Nok hjemme':'Mangler'}</strong> · {item.name} {fmt(item.amount,item.unit)||'efter behov'}</span>
  <small>{answer===true?'Uden for indkøbstallet. Dit lager er uændret.':answer===false?'Bliver på listen. Ret lageret, hvis du har noget af mængden.':'Har du nok til resten? Kun bekræftede mængder er trukket fra.'}</small>
  <div className="row">
   <button type="button" className="btn outline" aria-pressed={answer===true} onClick={()=>select(true)}>Nok hjemme</button>
   <button type="button" className="btn outline" aria-pressed={answer===false} onClick={()=>select(false)}>Mangler</button>
   {stock.length===1?<B c="bare" to="ingredient" id={stock[0].id}>Ret mængde</B>:<B c="bare" to="fridge">Se lager</B>}
  </div>
  {answer!==null&&<small>Tryk på dit svar igen for at fortryde.</small>}
 </div>
}
