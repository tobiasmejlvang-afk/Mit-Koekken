import {asset} from './ui'
import {useEffect,useRef,useState} from 'react'
import {uid,type Photo} from './types'
import {B,Icon,Modal,swap} from './ui'
type Crop={zoom:number,x:number,y:number,light:number,angle:number}
const reset:Crop={zoom:1,x:50,y:50,light:100,angle:0}
async function decode(original:string){
 const img=new Image();img.src=asset(original);await img.decode()
 if(!img.width||img.width*img.height>56000000)throw Error('Billedet skal være under 56 megapixel.')
 return img
}
function draw(canvas:HTMLCanvasElement,img:HTMLImageElement,c:Crop,max:number){
 const ctx=canvas.getContext('2d')!
 const w=img.width/c.zoom,h=img.height/c.zoom,f=Math.min(1,max/Math.max(w,h))
 const turn=c.angle%180
 canvas.width=Math.max(1,Math.round((turn?h:w)*f));canvas.height=Math.max(1,Math.round((turn?w:h)*f))
 ctx.translate(canvas.width/2,canvas.height/2);ctx.rotate(c.angle*Math.PI/180)
 ctx.filter='brightness('+c.light+'%)'
 ctx.drawImage(img,(img.width-w)*c.x/100,(img.height-h)*c.y/100,w,h,-w*f/2,-h*f/2,w*f,h*f)
}
function CropPreview({original,crop}:{original:string,crop:Crop}){
 const ref=useRef<HTMLCanvasElement>(null)
 const [img,setImg]=useState<HTMLImageElement>()
 const [failed,fail]=useState(false)
 useEffect(()=>{
   let live=true
   decode(original).then(image=>{if(live)setImg(image)}).catch(()=>{if(live)fail(true)})
   return ()=>{live=false}
 },[original])
 useEffect(()=>{if(img&&ref.current)draw(ref.current,img,crop,760)},[img,crop])
 return failed?<p role="alert">Originalen kunne ikke åbnes.</p>:<canvas ref={ref} role="img" aria-label="Forhåndsvisning" style={{display:'block',maxHeight:'42vh',maxWidth:'100%',margin:'auto'}}/>
}
async function render(original:string,c=reset,id:string=uid()):Promise<Photo>{
 const img=await decode(original)
 const canvas=document.createElement('canvas')
 function size(max:number){
 draw(canvas,img,c,max)
 return canvas.toDataURL('image/webp',.87)
 }
 return {id,original,src:size(1800),thumb:size(600)}
}
async function photo(f:File){
 if(!/^image\/(jpeg|png|webp)$/i.test(f.type)||f.size>12*1024*1024)throw Error('Vælg JPG, PNG eller WebP op til 12 MB.')
 const data=await new Promise<string>((ok,fail)=>{const reader=new FileReader();reader.onload=()=>ok(String(reader.result));reader.onerror=fail;reader.readAsDataURL(f)})
 return render(data)
}
export function Photos({items,set,label='billede',cover=false,onBusy}:{items:Photo[],set:(p:Photo[])=>void,label?:string,cover?:boolean,onBusy?:(busy:boolean)=>void}){
 const ref=useRef<HTMLInputElement>(null),camera=useRef<HTMLInputElement>(null),[busy,wait]=useState(false),[err,error]=useState(''),[i,choose]=useState(-1),[c,crop]=useState(reset)
 const latest=useRef({items,set})
 latest.current={items,set}
 function working(state:boolean){wait(state);onBusy?.(state)}
 const p=items[i]
 async function pick(files:FileList|null){
 if(!files?.length||busy)return
 working(true);error('')
 const out=[...items],issues:string[]=[]
 for(const file of Array.from(files)){try{out.push(await photo(file))}catch(e){issues.push(file.name+' kunne ikke åbnes. Vælg et gyldigt JPG-, PNG- eller WebP-billede op til 12 MB.')}}
 if(ref.current&&out.length>items.length){
   if(latest.current.items===items)latest.current.set(out)
   else issues.push('Billedlisten er ændret. Vælg billederne igen.')
 }
 error(issues.join(' '));working(false)
 if(ref.current)ref.current.value=''
 if(camera.current)camera.current.value=''
 }
 async function apply(){
   working(true);error('')
   try {
     const next=await render(p.original,c,p.id)
     if(!ref.current)return
     if(latest.current.items!==items)throw Error()
     latest.current.set(items.map(a=>a.id===p.id?next:a))
     choose(-1)
   }catch{error('Udsnittet kunne ikke gemmes. Originalen er bevaret.')}
   finally{working(false)}
 }
 return <div className="stack" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();pick(e.dataTransfer.files)}}>
 {cover&&items.length>0&&<img src={asset(items[0].src)} alt="Forside" className="crop"/>}
 {items.map((item,k)=><div className="between" key={item.id}><img className="thumb" src={asset(item.thumb)} alt={label+' '+(k+1)}/><small>{cover&&!k?'Forside':k+1}</small><div className="row">
 {k>0&&<B disabled={busy} title={cover?'Vælg forside':'Flyt frem'} icon="chevron-up" on={()=>set(swap(items,k,cover?0:k-1))}/>}
 {k<items.length-1&&<B disabled={busy} title="Flyt tilbage" icon="chevron-down" on={()=>set(swap(items,k,k+1))}/>}
 <B disabled={busy} icon="pencil" title="Udsnit og lys" on={()=>{error('');crop(reset);choose(k)}}/><B disabled={busy} icon="trash-2" title="Fjern billede" on={()=>set(items.filter(a=>a.id!==item.id))}/></div></div>)}
 <input hidden ref={ref} type="file" aria-label={'Vælg '+label} accept="image/jpeg,image/png,image/webp" multiple onChange={e=>pick(e.target.files)}/>
 <input hidden ref={camera} type="file" accept="image/*" capture="environment" aria-label={'Fotografér '+label} onChange={e=>pick(e.target.files)}/>
 <div className={cover&&!items.length?'drop':'row'}>{cover&&!items.length&&<><Icon name="image" size={32}/><small>Træk billeder hertil. Du beholder originalerne.</small></>}
 <B icon="photo-add" disabled={busy} on={()=>ref.current?.click()}>{busy?'Indlæser …':'Vælg foto'}</B>
 <B title={'Kamera til '+label} icon="camera" disabled={busy} on={()=>camera.current?.click()}/></div>
 {err&&!p&&<p role="alert">{err}</p>}
 {p&&<Modal title="Udsnit og lys" close={()=>choose(-1)}><div className="frame"><CropPreview original={p.original} crop={c}/></div>
 <small>Du arbejder på en ny kopi af originalen.</small>
 {err&&<p role="alert">{err}</p>}
 {([['zoom','Beskær',1,4,.05],['x','Vandret',0,100,1],['y','Lodret',0,100,1],['light','Lys',50,150,1]] as const).map(([field,title,min,max,step])=><label key={field}>{title}<input type="range" min={min} max={max} step={step} value={c[field]} onChange={e=>crop({...c,[field]:+e.target.value})}/></label>)}
 <div className="row"><B icon="rotate-cw" on={()=>crop({...c,angle:(c.angle+90)%360})}>Drej</B><B on={()=>crop(reset)}>Nulstil</B><B c="primary" icon="check" on={apply} disabled={busy}>Gem kopi</B></div></Modal>}
 </div>
}

