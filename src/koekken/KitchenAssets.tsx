import {badges,foodIcon,stepIcons,type ArtId,type BadgeId,type KitchenIconName} from './design'
export type {ArtId, BadgeId, KitchenIconName} from './design'

const prefix=import.meta.env.BASE_URL
export function Icon({name,size=20,label}:{name:string,size?:number,label?:string}){
 return <svg className="i" width={size} height={size} data-icon={name}
   role={label?'img':undefined} aria-label={label} aria-hidden={label?undefined:true} focusable="false">
   <use href={prefix+'icons/sprite.svg#i-'+name}/>
 </svg>
}
export function KitchenIcon(props:{name:KitchenIconName,size?:number,label?:string}){
 return <Icon {...props}/>
}
export function KitchenArt({name,size=144,alt=''}:{name:ArtId,size?:number,alt?:string}){
 return <img className="mk-art" data-art={name} width={size} height={size} style={{'width':size}}
   decoding="async" alt={alt} src={prefix+'koekken/'+name+'.webp'}/>
}
export function KitchenBadge({name,size=150,decorative=false}:{name:BadgeId,size?:number,decorative?:boolean}){
 return <img className="mk-badge" data-badge={name} width={size} height={Math.round(size*240/846)}
   style={{width:size}} alt={decorative?'':badges[name]} src={prefix+'koekken/maerker/'+name+'.svg'}/>
}
export function FoodIcon({name,size=22}:{name:string,size?:number}){
 const food=foodIcon(name)
 return <span className="mk-food"><Icon name={food||'package'} size={size}/></span>
}
export function StepTools({text}:{text:string}){
 const list=stepIcons(text)
 return list.length?<span className="mk-tools" aria-hidden="true">{list.map(name=><KitchenIcon key={name} name={name}/>)}</span>:null
}
