// Originals remain unchanged. Only derived canvases are cropped or submitted for recognition.
export type Crop = {left:number,top:number,right:number,bottom:number}
export type Page = {
  id:string
  name:string
  src:string
  preview:string
  layer:string
  forceImage?:boolean
  rot:number
  crop:Crop
  brightness:number
}
export const resetView = () => ({rot:0,crop:{left:0,top:0,right:0,bottom:0},brightness:100})
export const maxPages = 8
export const limitBytes = 32 * 1024 * 1024
export const formats = 'image/jpeg,image/png,image/webp'
export const errorText = (e:unknown) => e instanceof Error ? e.message : 'Prøv igen, eller skriv selv.'

function dataURL(file:Blob):Promise<string> {
  return new Promise((resolve,reject) => {
    const reader=new FileReader()
    reader.onerror=()=>reject(Error('Filen kunne ikke læses.'))
    reader.onload=()=>resolve(String(reader.result))
    reader.readAsDataURL(file)
  })
}

export function jpeg(canvas:HTMLCanvasElement, q=0.93):string {
  const url=canvas.toDataURL('image/jpeg',q)
  canvas.width=canvas.height=1
  if(!url.startsWith('data:image/jpeg;base64,')) throw Error('Billedet er for stort. Vælg et mindre udsnit.')
  return url
}

function load(src:string):Promise<HTMLImageElement> {
  return new Promise((resolve,reject) => {
    const img=new Image()
    img.onerror=()=>reject(Error('Billedet er beskadiget. Vælg en anden fil.'))
    img.onload=()=>{
      if(!img.naturalWidth || img.naturalWidth*img.naturalHeight>36e6)
        return reject(Error('Vælg et billede på højst 36 megapixel.'))
      resolve(img)
    }
    img.src=src
  })
}

function resize(img:HTMLImageElement,max:number) {
  const scale=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight))
  const canvas=document.createElement('canvas')
  canvas.width=Math.max(1,Math.round(img.naturalWidth*scale))
  canvas.height=Math.max(1,Math.round(img.naturalHeight*scale))
  const ctx=canvas.getContext('2d')!
  ctx.fillStyle='white'
  ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.drawImage(img,0,0,canvas.width,canvas.height)
  return canvas
}
export async function makePage(name:string,src:string,layer=''):Promise<Page> {
  const img=await load(src)
  const preview=jpeg(resize(img,1200),.88)
  return {id:crypto.randomUUID(),name,src,preview,layer,...resetView()}
}

export async function readPages(file:File,max:number,fridge:boolean):Promise<Page[]> {
  if(!max) throw Error('Der er plads til højst otte sider eller billeder ad gangen.')
  if(!file.size || file.size>16*1024*1024) throw Error('Filen er tom eller over 16 MB.')
  const signature=String.fromCharCode(...new Uint8Array(await file.slice(0,12).arrayBuffer()))
  if(!fridge && signature.startsWith('%PDF-') && (!file.type || file.type==='application/pdf')) {
    return (await import('./pdf')).readPdf(file,max)
  }
  const mime=signature.startsWith('\x89PNG\r\n\x1a\n')?'image/png':
    signature.startsWith('\xff\xd8\xff')?'image/jpeg':
    signature.startsWith('RIFF') && signature.slice(8)==='WEBP'?'image/webp':''
  if(!mime || (file.type && file.type!==mime)) throw Error('Vælg JPG, PNG, WebP'+(fridge?'':' eller PDF')+'. Filindholdet skal passe til typen.')
  return [await makePage(file.name,await dataURL(file.slice(0,file.size,mime)))]
}

export function canUseLayer(p:Page) {
  return p.layer && !p.forceImage && !p.rot && !Object.values(p.crop).some(Boolean)
}

export async function renderPage(p:Page, max=2600, preview=false):Promise<HTMLCanvasElement> {
  const img=await load(preview?p.preview:p.src)
  const {left,top,right,bottom}=p.crop
  const swap=p.rot%180!==0
  const w=swap?img.naturalHeight:img.naturalWidth
  const h=swap?img.naturalWidth:img.naturalHeight
  const sampleWidth=w*(100-left-right)/100,sampleHeight=h*(100-top-bottom)/100
  const scale=Math.min(1,max/Math.max(sampleWidth,sampleHeight))
  const canvas=document.createElement('canvas')
  canvas.width=Math.max(1,Math.round(sampleWidth*scale))
  canvas.height=Math.max(1,Math.round(sampleHeight*scale))
  const ctx=canvas.getContext('2d')!
  ctx.fillStyle='white'
  ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.scale(scale,scale)
  ctx.translate(w*(50-left)/100,h*(50-top)/100)
  ctx.rotate(p.rot*Math.PI/180)
  ctx.filter='brightness('+p.brightness+'%)'
  ctx.drawImage(img,-img.naturalWidth/2,-img.naturalHeight/2)
  return canvas
}
export async function externalImages(pages:Page[]) {
  const images:string[]=[]
  for(const p of pages) images.push(jpeg(await renderPage(p,1664),.84))
  if(images.reduce((total,x)=>total+x.length,0)>23*1024*1024)
    throw Error('Billedserien er for stor. Vælg færre billeder, eller læs dem lokalt.')
  return images
}

