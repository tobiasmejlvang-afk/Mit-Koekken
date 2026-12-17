import * as pdf from 'pdfjs-dist'
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import {jpeg,makePage,limitBytes,type Page} from './media'

pdf.GlobalWorkerOptions.workerSrc=worker

export async function readPdf(file:File,max:number):Promise<Page[]> {
  const task=pdf.getDocument({
    data:new Uint8Array(await file.arrayBuffer()),
    isOffscreenCanvasSupported:false,
    useSystemFonts:true,useWasm:false,maxImageSize:36e6,verbosity:0
  })
  const pages:Page[]=[]
  let bytes=0
  try {
    const doc=await task.promise
    if(doc.numPages>max) throw Error('PDF-filen har '+doc.numPages+' sider. Der er plads til '+max+' sider mere.')
    for(let i=1;i<=doc.numPages;i++) {
      const page=await doc.getPage(i)
      const layer=await page.getTextContent().catch(()=>({items:[]}))
      let text='',x=0,y=0
      for(const token of layer.items) {
        if(!('str' in token)) continue
        const [,,,,a,b]=token.transform
        if(text && !text.endsWith('\n')) {
          if(Math.abs(y-b)>Math.max(token.height*.5,3)) text+='\n'
          else if(a-x>1 && !text.endsWith(' ')) text+=' '
        }
        text+=token.str+(token.hasEOL?'\n':'')
        y=b
        x=a+token.width
        if(text.length>80000) throw Error('PDF-filen indeholder for meget tekst. Vælg en enkelt opskrift.')
      }
      const base=page.getViewport({scale:1})
      const viewport=page.getViewport({scale:Math.min(4,2400/Math.max(base.width,base.height))})
      const canvas=document.createElement('canvas')
      canvas.width=Math.ceil(viewport.width)
      canvas.height=Math.ceil(viewport.height)
      await page.render({canvas,viewport}).promise
      const src=jpeg(canvas)
      bytes+=src.length*.75
      if(bytes>limitBytes) throw Error('PDF-billederne fylder over 32 MB. Vælg færre sider.')
      pages.push(await makePage(file.name+' · '+i,src,text.trim()))
      page.cleanup()
    }
    return pages
  } catch(e) {
    if(e instanceof Error && e.name==='PasswordException') throw Error('PDF-filen kræver adgangskode. Eksportér en ulåst kopi.')
    if(e instanceof Error && e.message.startsWith('PDF-')) throw e
    throw Error('PDF-filen kunne ikke åbnes. Vælg en anden fil eller indsæt teksten.')
  } finally { await task.destroy() }
}
