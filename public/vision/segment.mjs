// Lokale sideudsnit via projektion. Ingen træning, skabeloner, facit eller filnavne.
export function segment(ctx,mode){
  const {width:w,height:h}=ctx.canvas
  const p=ctx.getImageData(0,0,w,h).data
  const y=new Uint8Array(w*h),hist=new Uint32Array(256)
  let sum=0
  for(let i=0;i<y.length;i++){
    const v=y[i]=(p[i*4]*77+p[i*4+1]*150+p[i*4+2]*29)>>8
    hist[v]++
    sum+=v
  }
  let threshold=0,low=0,lowSum=0,score=0
  for(let i=0;i<255;i++){
    low+=hist[i];lowSum+=hist[i]*i
    if(!low||low>=w*h)continue
    const high=w*h-low
    const diff=lowSum/low-(sum-lowSum)/high
    const candidate=high*low*diff*diff
    if(candidate>score){score=candidate;threshold=i}
  }
  // Uden tydelig kontrast kan decoderne gætte på usynlig tekst.
  if(score/(w*h)**2<1)return []
  const invert=hist.slice(0,threshold+1).reduce((a,b)=>a+b,0)>w*h*.66
  const columns=new Uint32Array(w)
  for(let i=0;i<y.length;i++){
    y[i]=invert?+(y[i]>threshold):+(y[i]<=threshold)
    columns[i%w]+=y[i]
  }
  function runs(a,start,end,min,gap){
    const out=[]
    let current
    for(let i=start;i<end;i++){
      if(a[i]<min)continue
      if(!current||i-current[1]>gap){current=[i,i+1];out.push(current)}
      else current[1]=i+1
    }
    return out
  }
  function regions(from,to){
    const rows=new Uint32Array(h)
    for(let row=0;row<h;row++){
      for(let x=from;x<to;x++)rows[row]+=y[row*w+x]
      if(rows[row]>(to-from)*.92)rows[row]=0
    }
    const ink=runs(rows,0,h,Math.max(1,Math.floor((to-from)*.002)),Math.max(2,Math.round(h*.0025)))
    if(!ink.length)return []
    const all=mode==='line'?[[ink[0][0],ink.at(-1)[1]]]:ink
    const out=[]
    for(const [a,b] of all){
      if(b-a<Math.max(3,Math.floor(.003*h)))continue
      let left=to,right=from,weight=0
      for(let j=a;j<b;j++)for(let x=from;x<to;x++){
        if(y[j*w+x]){weight++;left=Math.min(left,x);right=Math.max(right,x+1)}
      }
      if(weight<12||right<=left||weight/((right-left)*(b-a))>.90)continue
      const pad=Math.max(2,Math.round((b-a)*.10))
      const x=Math.max(from,left-pad),r=Math.min(to,right+pad),t=Math.max(0,a-pad),d=Math.min(h,b+pad)
      out.push({x,y:t,w:r-x,h:d-t,invert})
    }
    return out
  }
  if(mode==='page'){
    let cut=0,max=w*.06
    const groups=runs(columns,0,w,Math.max(1,h*.001),1)
    for(let i=1;i<groups.length;i++){
      const gap=groups[i][0]-groups[i-1][1],middle=groups[i][0]-gap/2
      if(gap>max&&middle>w*.28&&middle<w*.72){cut=Math.round(middle);max=gap}
    }
    if(cut){
      const a=regions(0,cut),b=regions(cut,w)
      if(a.length>=2&&b.length>=2&&a.some(v=>v.w>w*.15)&&b.some(v=>v.w>w*.15))return [...a,...b]
    }
  }
  return regions(0,w)
}
