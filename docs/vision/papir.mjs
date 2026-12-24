import {splitBand} from './opskrift.mjs'
// SPDX-License-Identifier: AGPL-3.0-only
// Only the pixel working copy is used. Rectangles refer back to the untouched image.
import {segment} from './segment.mjs'
import {liftInk,inkBands} from './ink.mjs'
export function tilt(p,w,h){
 if(p.length!==w*h*4)throw Error('Ugyldige billedmål.')
 if(Math.min(w,h)<120)return 0
 const step=Math.max(1,Math.floor(Math.sqrt(w*h/160000)))
 const rows=[],xs=[]
 for(let y=0;y<h;y+=step)for(let x=0;x<w;x+=step){
  if(p[4*(y*w+x)]>115)continue
  if(x<w*.03||x>w*.97)continue
  xs.push(x-w/2);rows.push(y)
 }
 if(rows.length<150)return 0
 const bin=Math.max(2,step*2),pad=Math.ceil(.06*w)+bin
 function energy(slope){
  const hist=new Float64Array(Math.ceil((h+2*pad)/bin)+1)
  for(let i=0;i<rows.length;i++){
   const k=(rows[i]-xs[i]*slope+pad)/bin,lo=Math.floor(k)
   hist[lo]+=1-(k-lo);hist[lo+1]+=k-lo
  }
  let sum=0
  for(let i=0;i<hist.length;i++)sum+=hist[i]*hist[i]
  return sum
 }
 const start=energy(0)
 let best=start,s=0
 for(let j=-20;j<=20;j++){
  const angle=j/200,v=energy(angle)
  if(v>best){s=angle;best=v}
 }
 return best>start*1.065?s:0
}
export function back(r,s,w,h,top=0){
 const l=Math.max(0,r.x),right=Math.min(w,r.x+r.w)
 const dy=s*((l+right-w)/2),extra=Math.abs(s)*(right-l)/2
 const a=Math.max(0,r.y-top+dy-extra),b=Math.min(h,r.y-top+r.h+dy+extra)
 if(a>=b||l>=right)return
 return {x:l/w,y:a/h,w:(right-l)/w,h:(b-a)/h}
}
export function layout(ctx){
 const {width:w,height:h}=ctx.canvas
 let pixels=ctx.getImageData(0,0,w,h)
 if(!liftInk(pixels.data,w,h))return {rects:[],note:'Ingen læsbar kontrast. Vælg et nyt foto.'}
 ctx.putImageData(pixels,0,0)
 const slope=tilt(pixels.data,w,h)
 const pad=Math.ceil(Math.abs(slope)*w/2)
 if(slope){
  const copy=new OffscreenCanvas(w,h)
  copy.getContext('2d').drawImage(ctx.canvas,0,0)
  ctx.canvas.height=h+2*pad
  ctx.fillStyle='white';ctx.fillRect(0,0,w,h+2*pad)
  ctx.setTransform(1,-slope,0,1,0,pad+slope*w/2)
  ctx.drawImage(copy,0,0);ctx.resetTransform()
  pixels=ctx.getImageData(0,0,w,h+2*pad)
 }
 const ordinary=segment(ctx,'page')
 const bands=inkBands(pixels.data,w,h+2*pad,ordinary)
 const rects=[]
 const parts=bands.length?[...splitBand(pixels.data,w,h+2*pad,bands[0]),...bands.slice(1)]:[]
 for(const r of parts){
  const original=back(r,slope,w,h,pad)
  if(original)rects.push({...r,original})
 }
 return {rects,note:'Lokal lyskorrektion'+(slope?' og opretning på '+(Math.atan(slope)*180/Math.PI).toFixed(1).replace('.',',')+'°':'')+'. '+(bands!==ordinary?'Sammenhængende tekst er delt ved hjælp af blæktæthed. ':'')+'Tjek læserækkefølgen og alle mængder.'}
}
