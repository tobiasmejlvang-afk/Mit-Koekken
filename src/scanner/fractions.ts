// Danish Tesseract often reads a printed fraction as a percent sign. Compare the
// actual foreground of the entire token against rendered alternatives. The source
// OCR is kept separately. A poor or ambiguous comparison yields no replacement.
type Rect={x0:number,y0:number,x1:number,y1:number}
const cols=36,rows=22
type Shape={cells:Float32Array,ratio:number}
function descriptor(canvas:HTMLCanvasElement,{x0,y0,x1,y1}:Rect):Shape|undefined{
  const w=x1-x0,h=y1-y0
  if(w<6||h<8||w>600||h>420)return
  const pixels=canvas.getContext('2d',{willReadFrequently:true})!.getImageData(x0,y0,w,h).data
  let low=255,high=0
  const gray=new Uint8Array(w*h)
  for(let i=0;i<gray.length;i++) {
    gray[i]=(pixels[4*i]+2*pixels[4*i+1]+pixels[4*i+2])>>2
    low=Math.min(low,gray[i]);high=Math.max(high,gray[i])
  }
  if(high-low<50)return
  const cut=(high+low)/2
  let left=w,right=-1,top=h,bottom=-1
  for(let i=0;i<gray.length;i++)if(gray[i]<cut) {
    const x=i%w,y=Math.floor(i/w)
    left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y)
  }
  if(right-left<5||bottom-top<6)return
  // Average four samples in each cell to reduce dependence on resolution and antialiasing.
  const cells=new Float32Array(rows*cols)
  for(let y=0;y<2*rows;y++)for(let x=0;x<2*cols;x++){
    const sx=left+Math.floor((x+.5)*(right-left+1)/(2*cols))
    const sy=top+Math.floor((y+.5)*(bottom-top+1)/(2*rows))
    if(gray[sy*w+sx]<cut)cells[Math.floor(y/2)*cols+Math.floor(x/2)]+=.25
  }
  return {cells,ratio:(right-left+1)/(bottom-top+1)}
}
const templates=new Map<string,Shape[]>()
function samples(token:string) {
  const saved=templates.get(token)
  if(saved)return saved
  const img=document.createElement('canvas')
  img.width=460;img.height=92
  const ctx=img.getContext('2d',{willReadFrequently:true})!
  const variants:Shape[]=[]
  for(const name of ['Arial','Times New Roman','Segoe UI','Georgia','sans-serif','serif']) {
    ctx.fillStyle='white'
    ctx.fillRect(0,0,img.width,img.height)
    ctx.fillStyle='black'
    ctx.font='68px "'+name+'"'
    ctx.fillText(token,8,74)
    const shape=descriptor(img,{x0:0,y0:0,x1:Math.min(img.width,Math.ceil(ctx.measureText(token).width)+18),y1:img.height})
    if(shape)variants.push(shape)
  }
  if(templates.size>100)templates.clear()
  templates.set(token,variants)
  return variants
}
function distance(shape:Shape,candidate:Shape){
  let sum=0
  for(let k=0;k<shape.cells.length;k++)sum+=Math.pow(shape.cells[k]-candidate.cells[k],2)
  return sum/shape.cells.length+.06*Math.abs(Math.log(shape.ratio/candidate.ratio))
}
export function fraction(canvas:HTMLCanvasElement,word:{text:string,bbox:Rect}){
  // A diagonal can produce an extra digit or a percent sign. Neither is
  // sufficient evidence for correction. Compare the entire original bitmap
  // with both the literal token and plausible fractions in several fonts.
  const pct=word.text.match(/^(\d{0,3})%[24]?$/)
  const numeric=word.text.match(/^(\d{0,2})(?:[17]2|[137]4)$/)
  const digits=pct?.[1]??numeric?.[1]
  if(digits===undefined)return
  const shape=descriptor(canvas,word.bbox)
  if(!shape)return
  const prefixes=[digits]
  if(pct&&/[17]$/.test(digits))prefixes.push(digits.slice(0,-1))
  const candidates=new Set([word.text,...prefixes.flatMap(prefix=>['%','½','¼','¾'].map(glyph=>prefix+glyph))])
  const scores=Array.from(candidates,value=>({
    value,score:Math.min(...samples(value).map(candidate=>distance(shape,candidate)))
  })).sort((a,b)=>a.score-b.score)
  const best=scores[0]
  if(!/[½¼¾]$/.test(best.value))return
  const strict=numeric||best.value.length<digits.length+1
  if(best.score<(strict ? .100 : .14)&&best.score<(strict ? .68 : .83)*scores[1].score)return best.value
}

