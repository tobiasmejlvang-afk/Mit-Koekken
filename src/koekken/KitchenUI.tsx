import type {ReactNode} from 'react'
import {FoodIcon,Icon,KitchenArt,KitchenBadge,KitchenIcon,type ArtId} from './KitchenAssets'
import type {Stock} from '../types'
import {fmt} from '../domain'
import {stockBadge} from './design'
import './KitchenUI.css'

export function PortionStepper({value,onChange,label='Antal personer'}:{
 value:number,onChange:(persons:number)=>void,label?:string
}){
 return <div data-mk="PortionStepper" className="mk-ui mk-step count" role="group" aria-label={label}>
  <button type="button" className="iconbtn bare" aria-label="Færre personer" disabled={value<=1}
   onClick={()=>onChange(value-1)}><Icon name="minus"/></button>
  <span aria-live="polite"><KitchenIcon name="portion" size={18}/>{value} pers.</span>
  <button type="button" className="iconbtn bare" aria-label="Flere personer"
   onClick={()=>onChange(value+1)}><Icon name="plus"/></button>
 </div>
}
type Row={name:string,note?:string,amount?:ReactNode,checked?:boolean,
 onChange?:(value:boolean)=>void,children?:ReactNode}
export function IngredientRow({name,note,amount,checked,onChange,children}:Row){
 const label=<><FoodIcon name={name}/><span>{name}{note&&<small> · {note}</small>}{children}</span></>
 return <div data-mk="IngredientRow" className="mk-ui mk-ingredient line">
  {onChange?<label className={'row tick grow '+(checked?'checked':'')}>
   <input type="checkbox" checked={!!checked} onChange={event=>onChange(event.target.checked)}/>{label}
  </label>:<span className="mk-read">{label}</span>}
  {amount}
 </div>
}
export function IllustratedEmpty({art,title,children,actions}:{
 art:ArtId,title:string,children?:ReactNode,actions?:ReactNode
}){
 return <section data-mk="IllustratedEmpty" className="mk-ui mk-empty">
  <KitchenArt name={art}/>
  <div><h2>{title}</h2>{children&&<p>{children}</p>}{actions&&<div className="row">{actions}</div>}</div>
 </section>
}

type PantryProps={item:Stock,edit?:()=>void,toggle?:()=>void,preview?:boolean}
export function PantryItem({item:x,edit,toggle,preview=false}:PantryProps){
 const badge=stockBadge(x)
 const info=<><FoodIcon name={x.name}/>
  <span className="mk-stock-label"><b>{x.name}</b>
   <small>{x.place}{x.date&&<> · <KitchenIcon name="best-before" size={16}/> {new Date(x.date+'T12:00').toLocaleDateString('da-DK')}</>}</small>
   {!preview&&x.confirmed&&x.amount!==null&&<small>Bekræftet {new Date(x.updated).toLocaleString('da-DK',{dateStyle:'short',timeStyle:'short'})}</small>}
  </span>
  <span className="mk-quantity"><b>{x.amount!=null?fmt(x.amount,x.unit):'Ukendt'}</b>
   {x.amount===0?<small>Opbrugt</small>:<>
    {badge==='check-home'&&<small className="pill warn">Tjek hjemme</small>}
    {x.first&&<small>Brug først</small>}
    {badge==='stock'&&<small>På lager</small>}
   </>}
  </span>
  {badge&&!preview&&<KitchenBadge name={badge}/>}
 </>
 return <div data-mk="PantryItem" className="mk-ui mk-pantry line">
  {edit?<button type="button" className="stock mk-stock" onClick={edit}>{info}</button>
   :<div className="mk-stock">{info}</div>}
  {toggle&&<button type="button" className={'iconbtn '+(x.first?'soft':'outline')}
   aria-pressed={x.first} title={'Brug først · '+x.name} aria-label={'Brug først · '+x.name}
   onClick={toggle}><KitchenIcon name="use-first"/></button>}
 </div>
}
