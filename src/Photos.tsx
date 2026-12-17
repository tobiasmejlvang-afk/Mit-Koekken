import {asset} from './ui'
import {useRef,useState} from 'react'
import {uid,type Photo} from './types'
import {B,Icon,Modal,swap} from './ui'
type Crop={zoom:number,x:number,y:number,light:number,angle:number}
const reset:Crop={zoom:1,x:50,y:50,light:100,angle:0}
async function render(original:string,c=reset,id:string=uid()):Promise<Photo>{
 const img=new Image();img.src=asset(original);await img.decode()
 if(!img.width||img.width*img.height>56000000)throw Error('Billedet skal være under 56 megapixel.')
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')!
 function size(max:number){
 const w=img.width/c.zoom,h=img.height/c.zoom,f=Math.min(1,max/Math.max(w,h))
 const turn=c.angle%180
 canvas.width=Math.max(1,Math.round((turn?h:w)*f));canvas.height=Math.max(1,Math.round((turn?w:h)*f))
 ctx.translate(canvas.width/2,canvas.height/2);ctx.rotate(c.angle*Math.PI/180)
 ctx.filter='brightness('+c.light+'%)'
 ctx.drawImage(img,(img.width-w)*c.x/100,(img.height-h)*c.y/100,w,h,-w*f/2,-h*f/2,w*f,h*f)
 return canvas.toDataURL('image/webp',.87)
 }
 return {id,original,src:size(1800),thumb:size(600)}
}
async function photo(f:File){
 if(!/^image\/(jpeg|png|webp)$/i.test(f.type)||f.size>12*1024*1024)throw Error('Vælg JPG, PNG eller WebP op til 12 MB.')
 const data=await new Promise<string>((ok,fail)=>{const reader=new FileReader();reader.onload=()=>ok(String(reader.result));reader.onerror=fail;reader.readAsDataURL(f)})
 return render(data)
}
export function Photos({items,set,label='billede',cover=false}:{items:Photo[],set:(p:Photo[])=>void,label?:string,cover?:boolean}){
 const ref=useRef<HTMLInputElement>(null),camera=useRef<HTMLInputElement>(null),[busy,wait]=useState(false),[err,error]=useState(''),[i,choose]=useState(-1),[c,crop]=useState(reset)
 const p=items[i]
 async function pick(files:FileList|null){
 if(!files?.length||busy)return
 wait(true);error('')
 const out=[...items],issues:string[]=[]
 for(const file of Array.from(files)){try{out.push(await photo(file))}catch(e){issues.push(file.name+' kunne ikke åbnes. Vælg et gyldigt JPG-, PNG- eller WebP-billede op til 12 MB.')}}
 set(out);error(issues.join(' '));wait(false)
 if(ref.current)ref.current.value=''
 if(camera.current)camera.current.value=''
 }
 async function apply(){wait(true);try{const next=await render(p.original,c,p.id);set(items.map(a=>a.id===p.id?next:a));choose(-1)}catch{error('Udsnittet kunne ikke gemmes. Originalen er bevaret.')}finally{wait(false)}}
 return <div className="stack" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();pick(e.dataTransfer.files)}}>
 {cover&&items.length>0&&<img src={asset(items[0].src)} alt="Forside" className="crop"/>}
 {items.map((item,k)=><div className="between" key={item.id}><img className="thumb" src={asset(item.thumb)} alt={label+' '+(k+1)}/><small>{cover&&!k?'Forside':k+1}</small><div className="row">
 {k>0&&<B title={cover?'Vælg forside':'Flyt frem'} icon="chevron-up" on={()=>set(swap(items,k,cover?0:k-1))}/>}
 {k<items.length-1&&<B title="Flyt tilbage" icon="chevron-down" on={()=>set(swap(items,k,k+1))}/>}
 <B icon="pencil" title="Udsnit og lys" on={()=>{crop(reset);choose(k)}}/><B icon="trash-2" title="Fjern billede" on={()=>set(items.filter(a=>a.id!==item.id))}/></div></div>)}
 <input hidden ref={ref} type="file" aria-label={'Vælg '+label} accept="image/jpeg,image/png,image/webp" multiple onChange={e=>pick(e.target.files)}/>
 <input hidden ref={camera} type="file" accept="image/*" capture="environment" aria-label={'Fotografér '+label} onChange={e=>pick(e.target.files)}/>
 <div className={cover&&!items.length?'drop':'row'}>{cover&&!items.length&&<><Icon name="image" size={32}/><small>Træk billeder hertil. Du beholder originalerne.</small></>}
 <B icon="image" disabled={busy} on={()=>ref.current?.click()}>{busy?'Indlæser …':'Vælg foto'}</B>
 <B title={'Kamera til '+label} icon="camera" disabled={busy} on={()=>camera.current?.click()}/></div>
 {err&&<p role="alert">{err}</p>}
 {p&&<Modal title="Udsnit og lys" close={()=>choose(-1)}><div className="frame"><img src={asset(p.original)} alt="Forhåndsvisning" style={{filter:'brightness('+c.light+'%)',transform:'rotate('+c.angle+'deg) scale('+c.zoom+')',transformOrigin:c.x+'% '+c.y+'%'}}/></div>
 <small>Du arbejder på en ny kopi af originalen. Drejning vises i fuldt format efter gemning.</small>
 {([['zoom','Beskær',1,4,.05],['x','Vandret',0,100,1],['y','Lodret',0,100,1],['light','Lys',50,150,1]] as const).map(([field,title,min,max,step])=><label key={field}>{title}<input type="range" min={min} max={max} step={step} value={c[field]} onChange={e=>crop({...c,[field]:+e.target.value})}/></label>)}
 <div className="row"><B icon="rotate-cw" on={()=>crop({...c,angle:(c.angle+90)%360})}>Drej</B><B on={()=>crop(reset)}>Nulstil</B><B c="primary" icon="check" on={apply} disabled={busy}>Gem kopi</B></div></Modal>}
 </div>
}

