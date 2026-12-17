import type { Worker } from 'tesseract.js'
import {canUseLayer,renderPage,type Page} from './media'
import {fraction} from './fractions'

export type Reading={texts:string[],revised:string[],doubt:string[]}
export type Progress=(status:string)=>void

export async function readLocal(pages:Page[],update:Progress,signal:AbortSignal,labels=false):Promise<Reading> {
  const texts:string[]=[],revised:string[]=[],doubt:string[]=[]
  let worker:Worker|undefined
  let stop:(error:Error)=>void
  const interrupted=new Promise<never>((_,reject)=>{stop=reject})
  const cancel=()=>stop(Error('Aflæsning afbrudt. Dine billeder er her stadig.'))
  const timer=setTimeout(()=>stop(Error('Aflæsningen tog for lang tid. Prøv en enkelt side eller skriv teksten.')),180000)
  signal.addEventListener('abort',cancel,{once:true})
  let done=false
  const read=async()=>{
    let n=0
    for(const p of pages) {
      if(done||signal.aborted) throw Error('Aflæsning afbrudt.')
      n++
      if(canUseLayer(p)) { texts.push(p.layer); revised.push(p.layer); continue }
      if(!worker) {
        update('Åbner dansk tekstgenkendelse …')
        const {createWorker,PSM}=await import('tesseract.js')
        const base=new URL('ocr/',new URL(import.meta.env.BASE_URL,document.baseURI)).href
        worker=await createWorker('dan',1,{
          langPath:base.slice(0,-1),gzip:false,cacheMethod:'none',
          workerPath:base+'worker.min.js',corePath:base+'tesseract-core-lstm.wasm.js',workerBlobURL:false,
          logger:m=>{
            if(!done && m.status==='recognizing text') update('Aflæser '+n+' af '+pages.length+' · '+Math.round(100*m.progress)+' %')
          },
          errorHandler:()=>stop(Error('Kunne ikke åbne den lokale scanner. Prøv at genindlæse med internet, eller skriv selv.'))
        })
        if(done || signal.aborted) {await worker.terminate();throw Error('Aflæsning afbrudt.')}
        if(labels) await worker.setParameters({tessedit_pageseg_mode:PSM.SPARSE_TEXT})
      }
      const canvas=await renderPage(p)
      try {
        const {data}=await worker.recognize(canvas,{}, {text:true,blocks:true})
        const text=data.text.trim()
        texts.push(text)
        const lines=text.split('\n')
        let next=0
        if(data.confidence<65 && !data.blocks?.length) doubt.push(...text.split('\n'))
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
    return {texts,doubt,revised}
  }
  try {
    return await Promise.race([read(),interrupted])
  } finally {
    done=true
    clearTimeout(timer)
    signal.removeEventListener('abort',cancel)
    if(worker) await worker.terminate()
  }
}

