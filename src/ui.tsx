import {createContext,useContext,useEffect,useRef,useState} from 'react'
import type {ReactNode} from 'react'
import type {Data,Recipe,Ingredient} from './types'
import {fmt} from './domain'
export const Kitchen=createContext<{
 d:Data,page:string,id:string,go:(page:string,id?:string)=>void,back:(fallback:string,id?:string)=>void,
 put:(changes:Partial<Data>,message?:string,reason?:string,extra?:Data)=>Promise<boolean>,
 toast:(s:string)=>void,edit:(r:Recipe)=>void,save:(r:Recipe,msg?:string)=>void,undo:()=>void,canUndo:boolean
}>(null!)
export const useKitchen=()=>useContext(Kitchen)
export function Icon({name,size=20}:{name:string,size?:number}){return <svg className="i" width={size} height={size} aria-hidden="true" focusable="false"><use href={import.meta.env.BASE_URL+'icons/sprite.svg#i-'+name}/></svg>}
type Kids={children?:ReactNode}
export function B({children,icon,c='outline',on,to,id,disabled,title}:{icon?:string,c?:string,on?:()=>void,to?:string,id?:string,disabled?:boolean,title?:string}&Kids){
 const {go}=useKitchen()
 return <button type="button" className={(children?'btn ':'iconbtn ')+c} onClick={on||(()=>to&&go(to,id))} disabled={disabled} title={title} aria-label={title}>{icon&&<Icon name={icon}/>}{children}</button>
}
export function Head({title,over,children,parent,rid}:{title:string,over?:string,parent?:string,rid?:string}&Kids){
 const {back}=useKitchen()
 return <>{parent&&<button className="textlink crumb" onClick={()=>back(parent,rid)}><Icon name="chevron-left" size={17}/>Tilbage</button>}<div className="pagehead between"><div>{over&&<span className="eyebrow">{over}</span>}<h1>{title}</h1></div>{children}</div></>
}
export function Tile({icon,title,sub,on}:{icon:string,title:string,sub?:string,on:()=>void}){return <button className="action" onClick={on}><span className="tileIcon"><Icon name={icon} size={24}/></span><span><strong>{title}</strong>{sub&&<small>{sub}</small>}</span><Icon name="chevron-right" size={18}/></button>}
export function Box({title,tools,children,cls=''}:{title?:string,tools?:ReactNode,cls?:string}&Kids){return <section className={'card '+cls}>{(title||tools)&&<div className="between cardhead"><h2>{title}</h2>{tools}</div>}{children}</section>}
export function Modal({title,close,children}:{title:string,close:()=>void}&Kids){
 const ref=useRef<HTMLDialogElement>(null)
 useEffect(()=>{const el=ref.current!;el.showModal();return ()=>el.close()},[])
 return <dialog ref={ref} aria-label={title} onCancel={close}><div className="between cardhead"><h2>{title}</h2><B title="Luk" on={close} icon="x"/></div><div className="stack">{children}</div></dialog>
}
export function Empty({icon='book-open',title,children}:{icon?:string,title:string}&Kids){return <div className="card empty"><span className="tileIcon"><Icon name={icon} size={32}/></span><h2>{title}</h2>{children}</div>}
export function Count({value,set}:{value:number,set:(n:number)=>void}){return <div className="count"><B title="Færre personer" icon="minus" disabled={value<=1} c="bare" on={()=>set(value-1)}/><span aria-live="polite">{value} pers.</span><B title="Flere personer" icon="plus" c="bare" on={()=>set(value+1)}/></div>}
export function Field({label,value,set,holder='',type='text',required=false}:{label:string,value:string,set:(s:string)=>void,holder?:string,type?:string,required?:boolean}){return <label>{label}<input type={type} required={required} value={value} onChange={e=>set(e.target.value)} placeholder={holder}/></label>}
export function Num({label,value,set,whole=false}:{label:string,value:number|null,set:(v:number|null)=>void,whole?:boolean}){
 const [raw,show]=useState(value==null?'':String(value).replace('.',','))
 useEffect(()=>{if(value!==Number(raw.replace(',','.'))&&!(raw===''&&value==null))show(value==null?'':String(value).replace('.',','))},[value])
 return <label>{label}<input inputMode={whole?'numeric':'decimal'} value={raw} onChange={e=>{const s=e.target.value;if((whole?/^\d{0,6}$/:/^\d{0,8}([.,]\d{0,5})?$/).test(s)){show(s);const v=Number(s.replace(',','.'));set(!s||!Number.isFinite(v)||whole&&v===0?null:v)}}} onBlur={()=>show(value==null?'':String(value).replace('.',','))}/></label>
}
export function Select({label,value,set,options}:{label:string,value:string,set:(s:string)=>void,options:string[]}){return <label>{label}<select value={value} onChange={e=>set(e.target.value)}>{options.map(x=><option key={x} value={x}>{x||'Ikke valgt'}</option>)}</select></label>}
export function Check({value,set,children}:{value:boolean,set:(b:boolean)=>void}&Kids){return <label className="row tick"><input type="checkbox" checked={value} onChange={e=>set(e.target.checked)}/>{children}</label>}
export const today=(date=new Date())=>new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,10)
export const stamp=(n:number)=>new Date(n).toLocaleString('da-DK',{dateStyle:'short',timeStyle:'short'})
export function Pic({r,cls='',big=false}:{r:Recipe,cls?:string,big?:boolean}){const p=r.photos[0];return p?<img src={asset(big?p.src:p.thumb)} className={cls} alt={r.title}/>:<div role="img" aria-label="Uden foto" className={'noPic '+cls}><Icon name="cooking-pot" size={60}/></div>}
export function Meta({r}:{r:Recipe}){return <div className="meta">{r.minutes!=null&&<span><Icon name="clock" size={17}/>{r.minutes} min.</span>}{r.servings&&<span><Icon name="users" size={17}/>{r.servings} pers.</span>}{r.difficulty&&<span>{r.difficulty}</span>}{r.demo&&<span>Eksempel</span>}</div>}
export function amount(i:Ingredient){if(i.pack)return fmt(i.amount,i.unit)+' à '+fmt(i.pack,i.packUnit);return i.max!=null?fmt(i.amount)+'–'+fmt(i.max,i.unit):i.amount==null?i.unit:fmt(i.amount,i.unit)}
export function Ingredients({list}:{list:Ingredient[]}){return <>{list.map((i,k)=><div key={k}>{i.group&&i.group!==list[k-1]?.group&&<h3 className="sectionLabel">{i.group}</h3>}<div className="line"><span>{i.name}{i.note&&<small> · {i.note}</small>}</span><b>{amount(i)}</b></div></div>)}</>}
export function swap<T>(list:T[],i:number,j:number){const a=[...list];[a[i],a[j]]=[a[j],a[i]];return a}
export function upsert<T extends {id:string}>(list:T[],item:T){return list.some(x=>x.id===item.id)?list.map(x=>x.id===item.id?item:x):[item,...list]}


export function asset(s:string){return s.startsWith('/photos/')?import.meta.env.BASE_URL+s.slice(1):s}
