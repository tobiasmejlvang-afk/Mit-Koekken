import {pageOrder,type Fragment} from './layout'
import * as pdf from 'pdfjs-dist'
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import {jpeg,makePage,limitBytes,type Page} from './media'

pdf.GlobalWorkerOptions.workerSrc=worker

export async function readPdf(file:File,max:number,choose?:(count:number,max:number)=>Promise<number[]>,signal?:AbortSignal):Promise<Page[]> {
  const task=pdf.getDocument({
    data:new Uint8Array(await file.arrayBuffer()),
    isOffscreenCanvasSupported:false,
    useSystemFonts:true,useWasm:false,maxImageSize:36e6,verbosity:0
  })
  const pages:Page[]=[]
  let bytes=0
  try {
    const doc=await task.promise
    if(doc.numPages>max&&!choose) throw Error('PDF-filen har '+doc.numPages+' sider. Der er plads til '+max+' sider mere.')
    const selected=doc.numPages>max&&choose?await choose(doc.numPages,max):Array.from({length:doc.numPages},(_,i)=>i+1)
    for(const i of selected) {
      signal?.throwIfAborted()
      const page=await doc.getPage(i)
      const layer=await page.getTextContent().catch(()=>({items:[]}))
      const base=page.getViewport({scale:1})
      const fragments:Fragment[]=[]
      let size=0
      for(const token of layer.items){
        if(!('str' in token))continue
        size+=token.str.length
        if(size>80000||fragments.length>20000)throw Error('PDF-filen indeholder for meget tekst. Vælg en enkelt opskrift.')
        const [x,y]=base.convertToViewportPoint(token.transform[4],token.transform[5])
        fragments.push({s:token.str,x,y,w:token.width,h:token.height||10})
      }
      const result=pageOrder(fragments,base.width,base.height)
      const viewport=page.getViewport({scale:Math.min(4,2400/Math.max(base.width,base.height))})
      const canvas=document.createElement('canvas')
      canvas.width=Math.ceil(viewport.width)
      canvas.height=Math.ceil(viewport.height)
      await page.render({canvas,viewport}).promise
      const src=jpeg(canvas)
      bytes+=src.length*.75
      if(bytes>limitBytes) throw Error('PDF-billederne fylder over 32 MB. Vælg færre sider.')
      const p=await makePage(file.name+' · '+i,src,result.text)
      p.layerLines=result.lines
      if(result.sparse){p.forceImage=true;p.layerNote='PDF-teksten virker ufuldstændig. Billedlæsning er valgt.'}
      else if(result.columns)p.layerNote='Ingredienser og fremgangsmåde læses spaltevis.'
      pages.push(p)
      page.cleanup()
    }
    return pages
  } catch(e) {
    if(e instanceof Error && e.name==='PasswordException') throw Error('PDF-filen kræver adgangskode. Eksportér en ulåst kopi.')
    if(e instanceof Error && e.message.startsWith('PDF-')) throw e
    throw Error('PDF-filen kunne ikke åbnes. Vælg en anden fil eller indsæt teksten.')
  } finally { await task.destroy() }
}
