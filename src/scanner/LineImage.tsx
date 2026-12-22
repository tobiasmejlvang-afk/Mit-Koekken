import {useEffect,useRef} from 'react'
import {renderPage,type Page} from './media'
import type {PageLine} from './layout'

// Display pixels from the selected source. Never reconstruct a line from the OCR text.
export function LineImage({src,page,box}:{src?:string,page?:Page,box:PageLine}){
 const ref=useRef<HTMLCanvasElement>(null)
 useEffect(()=>{
  let active=true
  const to=ref.current!
  to.hidden=true
  async function draw(){
   const img=page?await renderPage(page,2600):new Image()
   if(img instanceof Image){img.src=src!;await img.decode()}
   if(!active)return
   const x=Math.max(0,box.x-.014),y=Math.max(0,box.y-.3*box.h)
   const w=Math.min(1-x,box.w+.028),h=Math.min(1-y,box.h*1.6)
   if(!(w>0&&h>0))return
   to.width=Math.max(1,Math.round(w*img.width))
   to.height=Math.max(1,Math.round(h*img.height))
   to.getContext('2d')!.drawImage(img,x*img.width,y*img.height,w*img.width,h*img.height,0,0,to.width,to.height)
   to.hidden=false
   if(img instanceof HTMLCanvasElement)img.width=img.height=1
  }
  void draw().catch(()=>{if(active)to.hidden=true})
  return ()=>{active=false}
 },[page,src,box])
 return <div className="scanClip"><canvas ref={ref} role="img" aria-label="Udsnit af linjen på originalen"/></div>
}
