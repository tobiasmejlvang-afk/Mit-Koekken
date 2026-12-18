// SPDX-License-Identifier: AGPL-3.0-only
// Propose crops around connected colour regions. Only a trained model may name them.
import {intersection} from './detector.mjs'
function group(r,g,b){
 const hi=Math.max(r,g,b),delta=hi-Math.min(r,g,b)
 if(hi<45||delta<35||delta/hi<.34)return 0
 if(g>r*1.04&&g>b*1.1)return 1
 if(b>r&&b>g)return 0
 if(r>=g&&r>b){
   const t=(g-b)/delta
   if(t<.24)return 2
   if(t<.60)return 3
   return 4
 }
 return 1
}
export function regions(rgb,n=224){
 const stride=n+2,pixels=new Uint8Array(stride*stride)
 for(let row=0;row<n;row++)for(let col=0;col<n;col++){
   const k=4*(row*n+col)
   pixels[(row+1)*stride+1+col]=group(rgb[k],rgb[k+1],rgb[k+2])
 }
 const candidates=[],queue=new Int32Array(n*n)
 for(let i=stride;i<pixels.length-stride;i++){
   const id=pixels[i]
   if(!id)continue
   let start=0,end=1,l=n,r=0,t=n,b=0
   queue[0]=i;pixels[i]=0
   while(start<end){
     const p=queue[start++],x=p%stride-1,y=Math.floor(p/stride)-1
     l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)
     for(const q of [p-1,p+1,p-stride,p+stride]){
       if(pixels[q]===id){queue[end++]=q;pixels[q]=0}
     }
   }
   const w=(r-l+1)/n,h=(b-t+1)/n,density=end/((r-l+1)*(b-t+1))
   if(end<n*n*.0022||w*h>.44||Math.min(w,h)<.045||density<.2)continue
   const pad=.14*Math.max(w,h)
   const x=Math.max(0,l/n-pad),y=Math.max(0,t/n-pad)
   const crop={x,y,w:Math.min(1,(r+1)/n+pad)-x,h:Math.min(1,(b+1)/n+pad)-y}
   const rank=density*Math.sqrt(Math.min(.055,w*h))*Math.sqrt(Math.min(w,h)/Math.max(w,h))
   candidates.push({crop,id,rank})
 }
 const chosen=[],used=new Set()
 for(const fresh of [true,false]){
   for(const c of candidates.sort((a,b)=>b.rank-a.rank)){
     if((fresh&&used.has(c.id))||chosen.some(s=>intersection(c.crop,s)>.4))continue
     chosen.push(c.crop);used.add(c.id)
     if(chosen.length>=7)return chosen
   }
 }
 return chosen
}
