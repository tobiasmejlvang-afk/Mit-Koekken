import type { Worker } from 'tesseract.js'
import {canUseLayer,renderPage,type Page} from './media'
import {fraction} from './fractions'

export type Reading={texts:string[],revised:string[],doubt:string[]}
export type Progress=(status:string)=>void

// Keep at most one *idle* language engine. A second caller never borrows a busy
// worker or sees another job's progress, abort handler or page segmentation mode.
type Engine={worker?:Worker,progress?:(value:number)=>void,failed?:()=>void,expiry?:number}
let idle:Engine|undefined
function close(engine:Engine){
  if(idle===engine)idle=undefined
  clearTimeout(engine.expiry)
  engine.progress=engine.failed=undefined
  if(engine.worker)void engine.worker.terminate().catch(()=>{})
  engine.worker=undefined
}
function release(engine:Engine){
  if(idle)close(idle)
  engine.progress=engine.failed=undefined
  if(document.hidden){close(engine);return}
  idle=engine
  engine.expiry=window.setTimeout(()=>close(engine),30000)
}
function clearIdle(){if(idle)close(idle)}
window.addEventListener('pagehide',clearIdle)
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearIdle()})

async function open(engine:Engine,labels:boolean,finished:()=>boolean){
  const {createWorker,PSM}=await import('tesseract.js')
  if(finished())return
  if(!engine.worker){
    const base=new URL('ocr/',new URL(import.meta.env.BASE_URL,document.baseURI)).href
    const worker=await createWorker('dan',1,{
      langPath:base.slice(0,-1),gzip:false,cacheMethod:'none',
      workerPath:base+'worker.min.js',corePath:base+'tesseract-core-lstm.wasm.js',workerBlobURL:false,
      logger:m=>{if(m.status==='recognizing text')engine.progress?.(m.progress)},
      errorHandler:()=>engine.failed?.()
    })
    // createWorker resolves asynchronously, also after the caller has cancelled.
    if(finished()){await worker.terminate();return}
    engine.worker=worker
  }
  await engine.worker.setParameters({tessedit_pageseg_mode:labels?PSM.SPARSE_TEXT:PSM.SINGLE_BLOCK})
}

// Give small crops enough pixels for Danish diacritics, commas and fractions.
// Only change the temporary OCR raster. Never resample a stored source page.
async function recognitionCanvas(p:Page){
  const canvas=await renderPage(p)
  const longest=Math.max(canvas.width,canvas.height)
  if(longest>=800)return canvas
  const scale=Math.min(3,1100/longest)
  const enlarged=document.createElement('canvas')
  enlarged.width=Math.round(canvas.width*scale)
  enlarged.height=Math.round(canvas.height*scale)
  const context=enlarged.getContext('2d')!
  context.imageSmoothingQuality='high'
  context.drawImage(canvas,0,0,enlarged.width,enlarged.height)
  canvas.width=canvas.height=1
  return enlarged
}

export async function readLocal(pages:Page[],update:Progress,signal:AbortSignal,labels=false):Promise<Reading> {
  const texts:string[]=[],revised:string[]=[],doubt:string[]=[]
  const cancelled=()=>Error('Aflæsning afbrudt. Dine billeder er her stadig.')
  if(signal.aborted)throw cancelled()
  let engine:Engine|undefined
  let stop:(error:Error)=>void
  const interrupted=new Promise<never>((_,reject)=>{stop=reject})
  const cancel=()=>stop(cancelled())
  const timer=setTimeout(()=>stop(Error('Aflæsningen tog for lang tid. Prøv en enkelt side eller skriv teksten.')),180000)
  signal.addEventListener('abort',cancel,{once:true})
  window.addEventListener('pagehide',cancel,{once:true})
  let done=false,success=false
  const finished=()=>done||signal.aborted
  const read=async()=>{
    let n=0
    for(const p of pages) {
      if(finished())throw cancelled()
      n++
      if(canUseLayer(p)) { texts.push(p.layer); revised.push(p.layer); continue }
      if(!engine) {
        engine=idle||{}
        idle=undefined
        clearTimeout(engine.expiry)
        update('Åbner dansk tekstgenkendelse …')
        engine.progress=value=>{if(!finished())update('Aflæser '+n+' af '+pages.length+' · '+Math.round(100*value)+' %')}
        engine.failed=()=>stop(Error('Kunne ikke åbne den lokale scanner. Prøv at genindlæse med internet, eller skriv selv.'))
        await open(engine,labels,finished)
      }
      const worker=engine.worker
      if(finished()||!worker)throw cancelled()
      const canvas=await recognitionCanvas(p)
      try {
        if(finished())throw cancelled()
        // Encode before handing the input to Tesseract. Its canvas path would
        // continue posting to an already terminated worker on a mid-encode abort.
        const blob=await new Promise<Blob>((ok,fail)=>canvas.toBlob(
          value=>value?ok(value):fail(Error('Billedet kunne ikke klargøres. Vælg et mindre udsnit.')),'image/png'))
        if(finished())throw cancelled()
        const bytes=new Uint8Array(await blob.arrayBuffer())
        if(finished())throw cancelled()
        // The browser implementation accepts byte arrays, typed as Buffer by tesseract.js.
        const {data}=await worker.recognize(bytes as Buffer,{}, {text:true,blocks:!labels})
        if(finished())throw cancelled()
        const text=data.text.trim()
        texts.push(text)
        const lines=text.split('\n')
        let next=0
        if(!labels && data.confidence<65 && !data.blocks?.length) doubt.push(...text.split('\n'))
        for(const block of data.blocks||[]) for(const para of block.paragraphs) for(const line of para.lines) {
          if(line.confidence<85 || line.words.some(word=>word.confidence<72)) doubt.push(line.text.trim())
          if(!labels && line.text.includes('%')){
            const index=lines.findIndex((value,i)=>i>=next && value.trim()===line.text.trim())
            if(index<0)continue
            next=index+1
            for(const word of line.words) {
              const suggested=fraction(canvas,word)
              if(!suggested)continue
              doubt.push(lines[index])
              lines[index]=lines[index].replace(word.text,suggested)
              doubt.push(lines[index])
            }
          }
        }
        revised.push(lines.join('\n'))
      } finally { canvas.width=canvas.height=1 }
    }
    // Tesseract writes the last source into its worker's in-memory filesystem.
    // Unlink that file before keeping the engine warm between jobs.
    if(engine?.worker)await engine.worker.FS('unlink',['/input'])
    return {texts,doubt,revised}
  }
  try {
    const result=await Promise.race([read(),interrupted])
    success=true
    return result
  } finally {
    done=true
    clearTimeout(timer)
    signal.removeEventListener('abort',cancel)
    window.removeEventListener('pagehide',cancel)
    if(engine){if(success&&!signal.aborted)release(engine);else close(engine)}
  }
}

