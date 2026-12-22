// These operations only touch a temporary copy used by the local recipe reader.
// Geometry is inferred on a bounded thumbnail; no photo is persisted here.
type Canvas=HTMLCanvasElement
type BBox={x0:number,y0:number,x1:number,y1:number}
export type Region={text:string,x:number,y:number,w:number,h:number}
export type Prepared={
  image:Canvas,notes:string[],ink:boolean,
  locate:(text:string,box:BBox)=>Region|undefined
}
function blank(width:number,height:number){
  const c=document.createElement('canvas')
  c.width=width;c.height=height
  return c
}
function percentile(counts:Uint32Array,count:number,percent:number){
  let n=Math.max(1,Math.ceil(count*percent))
  for(let i=0;i<256;i++)if((n-=counts[i])<=0)return i
  return 255
}
const luminance=(rgba:Uint8ClampedArray,i:number)=>(rgba[i]*77+rgba[i+1]*150+rgba[i+2]*29)>>8
// Estimate the paper colour locally. A bright quantile ignores most letters.
// Bilinear interpolation avoids seams between areas receiving different light.
function lighting(c:Canvas){
  const w=c.width,h=c.height,n=w*h
  const pixels=c.getContext('2d',{willReadFrequently:true})!.getImageData(0,0,w,h).data
  const gray=new Uint8Array(n),hist=new Uint32Array(256)
  for(let i=0;i<n;i++)hist[gray[i]=luminance(pixels,4*i)]++
  const negative=percentile(hist,n,.9)<118 && percentile(hist,n,.993)>150
  if(negative)for(let i=0;i<n;i++)gray[i]=255-gray[i]
  const pitch=Math.max(14,Math.round(Math.max(w,h)/38))
  const cols=Math.ceil(w/pitch),rows=Math.ceil(h/pitch)
  const tiles=new Uint8Array(cols*rows)
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
    hist.fill(0)
    const right=Math.min(w,(x+1)*pitch),bottom=Math.min(h,(y+1)*pitch)
    for(let j=y*pitch;j<bottom;j++)for(let i=x*pitch;i<right;i++)hist[gray[j*w+i]]++
    tiles[y*cols+x]=percentile(hist,(right-x*pitch)*(bottom-y*pitch),.85)
  }
  hist.fill(0)
  for(const light of tiles)hist[light]++
  const low=percentile(hist,tiles.length,.12),high=percentile(hist,tiles.length,.88)
  function darkness(p:number,x:number,y:number){
    const u=Math.min(cols-1,Math.max(0,x/pitch-.5)),v=Math.min(rows-1,Math.max(0,y/pitch-.5))
    const left=Math.floor(u),right=Math.min(cols-1,left+1)
    const top=Math.floor(v)*cols,bottom=Math.min((rows-1)*cols,top+cols)
    const a=tiles[top+left]+(u-left)*(tiles[top+right]-tiles[top+left])
    const b=tiles[bottom+left]+(u-left)*(tiles[bottom+right]-tiles[bottom+left])
    const bg=a+(v-Math.floor(v))*(b-a)
    return Math.max(0,Math.round((bg-p)*255/Math.max(55,bg)))
  }
  hist.fill(0)
  for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++)
    hist[gray[i]=darkness(gray[i],x,y)]++
  const peak=percentile(hist,n,.996),floor=percentile(hist,n,.65)
  const threshold=Math.max(24,Math.round(.45*peak+.55*floor))
  let count=0
  for(let i=threshold;i<256;i++)count+=hist[i]
  const ink=count>=90&&count<n*.26&&peak-floor>=25
  const correct=ink&&(negative||high-low>38||peak<152||high<162)
  return {gray,ink,threshold,count,negative,correct,
    adjust(target:Canvas){
      const ctx=target.getContext('2d')!
      const image=ctx.getImageData(0,0,target.width,target.height),px=image.data
      const start=Math.min(35,Math.round(peak*.26)),end=Math.max(46,peak)
      const scale=255/(end-start)
      for(let y=0,i=0;y<target.height;y++)for(let x=0;x<target.width;x++,i+=4){
        const p=luminance(px,i),d=darkness(negative?255-p:p,x*w/target.width,y*h/target.height)
        px[i]=px[i+1]=px[i+2]=255-(d-start)*scale
      }
      ctx.putImageData(image,0,0)
    }}
}
function structure(page:ReturnType<typeof lighting>,w:number,h:number){
  // Sample no more than 22,000 foreground pixels. Aligned baselines concentrate
  // ink into fewer rows. Require a clear, stable improvement over zero rotation.
  const stride=Math.ceil(page.count/22000)
  const xs:number[]=[],ys:number[]=[]
  for(let i=0,k=0;i<w*h;i++)if(page.gray[i]>=page.threshold&&k++%stride===0){
    xs.push(i%w-w/2);ys.push(Math.floor(i/w)-h/2)
  }
  const span=w+h,bins=new Float32Array(span*2+4)
  const rad=Math.PI/180
  function score(angle:number){
    bins.fill(0)
    const slope=Math.tan(angle*rad)
    for(let i=0;i<xs.length;i++){
      const y=span+ys[i]-xs[i]*slope,t=Math.floor(y)
      bins[t]+=1-(y-t);bins[t+1]+=y-t
    }
    let sum=0
    for(let i=1;i<bins.length-1;i++){
      const v=bins[i-1]+2*bins[i]+bins[i+1]
      sum+=v*v
    }
    return sum
  }
  let angle=0,best=score(0)
  const flat=best
  if(xs.length>330){
    for(let a=-7;a<=7;a+=.5){
      const v=score(a)
      if(v>best){angle=a;best=v}
    }
    if(angle&&best>flat*1.04){
      const center=angle
      for(let k=-4;k<=4;k++){
        const a=center+k/10,v=score(a)
        if(v>best){angle=a;best=v}
      }
    }
    if(Math.abs(angle)<.65||Math.abs(angle)>7||best<flat*1.04||
       best<1.035*Math.max(score(angle-1.6),score(angle+1.6)))angle=0
  }
  const r=angle*rad,s=Math.sin(r),c=Math.cos(r)
  const width=Math.ceil(Math.abs(s)*h+c*w),height=Math.ceil(Math.abs(s)*w+c*h)
  // Two independent columns must have a wide, uninterrupted white gutter
  // and at least three substantial bands of text on each side.
  const density=new Uint16Array(width)
  for(let i=0;i<xs.length;i++)density[Math.floor(width/2+c*xs[i]+s*ys[i])]++
  let gap=0,split=0
  for(let x=Math.floor(width*.24),start=x;x<width*.76;x++){
    if(density[x])start=x+1
    else if(x-start>gap){gap=x-start;split=(start+x)/2}
  }
  function column(left:boolean){
    const rows=new Uint16Array(height)
    let count=0,min=width,max=0
    for(let i=0;i<xs.length;i++){
      const x=width/2+c*xs[i]+s*ys[i]
      if((x<split)!==left)continue
      min=Math.min(min,x);max=Math.max(max,x);count++
      rows[Math.floor(height/2+c*ys[i]-s*xs[i])]++
    }
    let lines=0,last=-100
    for(let y=0;y<height;y++)if(rows[y]>2){
      if(y-last>3)lines++
      last=y
    }
    return lines>=3&&max-min>=width*.16&&count>xs.length*.19
  }
  const columns=gap>width*.063&&split>width*.32&&split<width*.68&&column(true)&&column(false)
  return {r,split:columns?split/width:0}
}
export function prepare(input:Canvas,enabled=true):Prepared{
  const w=input.width,h=input.height
  const notes:string[]=[]
  let image=input,r=0,split=0,ink=false
  if(enabled&&Math.min(w,h)>=64){
    const factor=Math.min(1,1040/Math.max(w,h))
    const sample=blank(Math.round(w*factor),Math.round(h*factor))
    const ctx=sample.getContext('2d',{willReadFrequently:true})!
    ctx.drawImage(input,0,0,sample.width,sample.height)
    const page=lighting(sample)
    ink=page.ink
    if(ink)({r,split}=structure(page,sample.width,sample.height))
    sample.width=sample.height=1
    if(page.correct){
      page.adjust(input)
      notes.push(page.negative?'Lys tekst på mørk baggrund vendt':'Lys og kontrast udjævnet')
    }
  }
  const c=Math.cos(r),s=Math.sin(r)
  const width=Math.ceil(Math.abs(s)*h+c*w),height=Math.ceil(Math.abs(s)*w+c*h)
  if(r){
    image=blank(width,height)
    const ctx=image.getContext('2d')!
    ctx.fillStyle='white';ctx.fillRect(0,0,width,height)
    ctx.translate(width/2,height/2);ctx.rotate(-r);ctx.drawImage(input,-w/2,-h/2)
    input.width=input.height=1
    notes.push('Hældning rettet')
  }
  const cut=Math.round(split*width)
  if(cut){
    const stacked=blank(Math.max(cut,width-cut),2*height)
    const ctx=stacked.getContext('2d')!
    ctx.fillStyle='white';ctx.fillRect(0,0,stacked.width,stacked.height)
    ctx.drawImage(image,0,0,cut,height,0,0,cut,height)
    ctx.drawImage(image,cut,0,width-cut,height,0,height,width-cut,height)
    image.width=image.height=1
    image=stacked
    notes.push('To spalter læst hver for sig')
  }
  return {image,notes,ink,locate(text,{x0,y0,x1,y1}){
    if(!text.trim()||x1<=x0||y1<=y0||x0<0||y0<0||x1>image.width||y1>image.height)return
    if(cut&&y0<height&&y1>height)return
    const right=cut&&y0>=height
    const u=(x0+x1-width)*.5+(right?cut:0),v=(y0+y1-height)*.5-(right?height:0)
    const cx=(u*c-v*s)/w+.5,cy=(u*s+v*c)/h+.5
    const hw=((x1-x0)*c+(y1-y0)*Math.abs(s))/(2*w)
    const hh=((y1-y0)*c+(x1-x0)*Math.abs(s))/(2*h)
    const x=Math.max(0,cx-hw),y=Math.max(0,cy-hh)
    const rw=Math.min(1,cx+hw)-x,rh=Math.min(1,cy+hh)-y
    if(rw>.001&&rh>.001)return {text:text.trim(),x,y,w:rw,h:rh}
  }}
}
