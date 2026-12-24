// Lokal skyggekorrektion med glidende baggrund. Billedets dimensioner bevares.
export function liftInk(p,w,h){
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||p.length!==4*w*h)throw Error('Ugyldige billedmål.')
 const gray=new Uint8Array(w*h),stride=w+1,integral=new Uint32Array(stride*(h+1))
 const radius=Math.min(70,Math.max(14,Math.round(Math.min(w,h)*.08)))
 const hist=new Uint32Array(256)
 for(let y=0;y<h;y++){
  let sum=0
  for(let x=0;x<w;x++){
   const k=y*w+x,i=k*4
   // Vægt på den mørke kanal bevarer blå og rød pen på gulnet papir.
   const v=gray[k]=Math.round((p[i]+p[i+1]+p[i+2]+Math.min(p[i],p[i+1],p[i+2]))/4)
   hist[v]++
   sum+=v
   integral[(y+1)*stride+x+1]=sum+integral[y*stride+x+1]
  }
 }
 let count=0,median=0
 while(median<255&&(count+=hist[median])<gray.length*.5)median++
 const inv=median<95
 const diff=new Int16Array(gray.length),counts=new Uint32Array(256)
 for(let y=0;y<h;y++){
  const t=Math.max(0,y-radius),b=Math.min(h,y+radius+1)
  for(let x=0;x<w;x++){
   const l=Math.max(0,x-radius),r=Math.min(w,x+radius+1),k=y*w+x
   const total=integral[b*stride+r]-integral[b*stride+l]-integral[t*stride+r]+integral[t*stride+l]
   const d=diff[k]=Math.round((total/((b-t)*(r-l))-gray[k])*(inv?-1:1))
   counts[Math.max(0,d)]++
  }
 }
 let strong=255,n=0
 while(strong>0&&(n+=counts[strong])<gray.length*.012)strong--
 if(strong<7)return false
 // Lange, svage tern og linjer på hele arket må ikke binde linjerne sammen.
 const xs=new Uint32Array(w),ys=new Uint32Array(h)
 for(let k=0;k<diff.length;k++)if(diff[k]>strong*.10){xs[k%w]++;ys[(k/w)|0]++}
 function repeated(counts,length){
  let n=0,last=-4
  for(let i=0;i<counts.length;i++)if(counts[i]>length*.57){
   if(i-last>3)n++
   last=i
  }
  return n>=3
 }
 const vertical=repeated(xs,h),horizontal=repeated(ys,w)
 const lo=Math.max(6,Math.round(strong*.24)),span=Math.max(22,strong*.64)
 for(let k=0;k<diff.length;k++){
  const rule=(vertical&&xs[k%w]>h*.57)||(horizontal&&ys[(k/w)|0]>w*.65)
  const filter=rule?Math.max(lo,strong*.43):lo
  const v=255-Math.round(255*Math.min(1,Math.max(0,(diff[k]-filter)/span)))
  p[4*k]=p[4*k+1]=p[4*k+2]=v
 }
 return true
}

// Separate joined rows by the prominence of the dark handwriting. Only used
// as a fallback for page boxes that already span several likely lines.
export function inkBands(p,w,h,old){
 if(p.length!==w*h*4)throw Error('Ugyldige billedmål.')
 if(w<100||h<100||old.some((r,i)=>i&&r.y<old[i-1].y)||old.length>0&&!old.some(r=>r.h>Math.min(h*.18,w*.14)))return old
 const W=Math.min(w,h),rad=Math.max(2,Math.round(W*.005)),edge=Math.round(.018*w)
 const row=new Float64Array(h),col=new Uint32Array(w)
 for(let i=0;i<w*h;i++)if(p[4*i]<120)col[i%w]++
 for(let y=0;y<h;y++){
  let amount=0
  for(let x=edge;x<w-edge;x++)if(col[x]<h*.55)amount+=Math.max(0,175-p[4*(y*w+x)])
  row[y]=amount>w*145?0:amount
 }
 const band=new Float64Array(h)
 for(let i=0;i<h;i++){
  const a=Math.max(0,i-rad),b=Math.min(h,i+rad+1)
  for(let j=a;j<b;j++)band[i]+=row[j]
  band[i]/=b-a
 }
 const sorted=band.slice().sort(),low=sorted[Math.floor(h*.12)],high=sorted[Math.floor(h*.95)]
 if(high-low<Math.max(100,w*.6))return old
 const peaks=[],swing=.24*(high-low)
 let seek=true,hi=0,lo=0
 function peak(){
  const last=peaks.at(-1)
  if(band[hi]<low+swing)return
  if(last===undefined||hi-last>rad*4)peaks.push(hi)
  else if(band[hi]>band[last])peaks[peaks.length-1]=hi
 }
 for(let i=1;i<h;i++){
  if(seek){
   if(band[i]>band[hi])hi=i
   if(band[i]<band[hi]-swing){peak();seek=false;lo=i}
  }else{
   if(band[i]<band[lo])lo=i
   if(band[i]>band[lo]+swing){seek=true;hi=i}
  }
 }
 if(seek)peak()
 if(peaks.length<4||peaks.length<=old.length||peaks.length>60)return old
 const gaps=peaks.slice(1).map((v,i)=>v-peaks[i]).sort((a,b)=>a-b)
 const step=gaps[gaps.length>>1]
 if(step<4*rad||gaps.filter(d=>d>=.55*step&&d<=1.7*step).length<gaps.length*.6)return old
 const boxes=[]
 for(const [i,y] of peaks.entries()){
  const a=peaks[i-1]??y-step,b=peaks[i+1]??y+step
  const t=Math.max(0,Math.round(y-.6*Math.min(y-a,step))),d=Math.min(h,Math.round(y+.6*Math.min(b-y,step)))
  let x0=w,x1=0
  for(let x=0;x<w;x++){
   if(col[x]>h*.55)continue
   let mass=0
   for(let j=t;j<d;j++)if(p[4*(j*w+x)]<145)mass++
   if(mass>=Math.max(2,(d-t)*.035)){x0=Math.min(x0,x);x1=x+1}
  }
  if(x1-x0<w*.035)continue
  const x=Math.max(0,x0-rad),end=Math.min(w,x1+rad)
  boxes.push({x,y:t,w:end-x,h:d-t,invert:false})
 }
 return boxes.length>old.length&&boxes.length>=4?boxes:old
}
