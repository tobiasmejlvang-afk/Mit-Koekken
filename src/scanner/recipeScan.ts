import {readLocal,type Progress} from './ocr'
import {canUseLayer,type Page} from './media'
import type {PageLine} from './layout'

export type Location={page:number,box?:PageLine}
export type ScanDetails={notes:string[],locations:Location[]}
type Sheet={first:string,current:string,doubt:string[],notes:string[],boxes:PageLine[]}
const recent=new WeakMap<Page,Sheet>()
export function regionFor(parts:PageLine[],text:string){
 const key=text.trim()
 if(!key)return
 let match:PageLine|undefined
 for(const part of parts)if(part.text.trim()===key){
  if(match)return // Never point a repeated instruction at a guessed position.
  match=part
 }
 return match
}

// Pages are immutable. Reordering the same page reuses its local reading.
// Cropping, rotation, brightness or changing the PDF source create a new page object.
export async function scanRecipe(pages:Page[],update:Progress,signal:AbortSignal,raw:boolean){
 const sheets:Sheet[]=[],notes:string[]=[]
 let reused=0
 for(const [i,page] of pages.entries()){
  signal.throwIfAborted()
  let sheet=raw?undefined:recent.get(page)
  if(sheet)reused++
  else{
   const msg=(s:string)=>update('Side '+(i+1)+' af '+pages.length+' · '+s.replace(/Aflæser 1 af 1 · /,''))
   const p=raw?{...page,forceImage:true}:page
   const result=await readLocal([p],msg,signal,false,raw?'raw':'auto')
   signal.throwIfAborted()
   sheet={first:result.texts[0]||'',current:result.revised[0]||'',doubt:result.doubt,
    notes:result.notes,boxes:canUseLayer(p)?p.layerLines||[]:result.regions[0]||[]}
   if(!raw&&sheet.first.trim())recent.set(page,sheet)
  }
  if(!sheet.first.trim())notes.push('Side '+(i+1)+' gav ingen tekst. Kontrollér billedet, eller tilføj linjerne selv.')
  for(const s of sheet.notes)notes.push('Side '+(i+1)+' · '+s.replace(/^Side \d+ · /i,''))
  if(!raw&&canUseLayer(page)&&page.layerNote)notes.push('Side '+(i+1)+' · '+page.layerNote)
  sheets.push(sheet)
 }
 if(reused)notes.push('Genbrugte '+reused+(reused===1?' uændret side.':' uændrede sider.'))
 const locations:Location[]=[],first:string[]=[],current:string[]=[]
 for(const [i,s] of sheets.entries()){
  if(!s.first.trim())continue
  if(first.length){first.push('');current.push('');locations.push({page:i})}
  const a=s.first.replace(/\r/g,'').trim().split('\n'),b=s.current.replace(/\r/g,'').trim().split('\n')
  for(const [j,text] of a.entries()){
   first.push(text)
   current.push(a.length===b.length?b[j]:text)
   locations.push({page:i,box:regionFor(s.boxes,text)})
  }
 }
 if(!first.length)throw Error('Ingen læsbar tekst. Prøv et nærmere udsnit, mere lys eller billedet uden forbedring.')
 return {original:first.join('\n'),current:current.join('\n'),doubt:sheets.flatMap(s=>s.doubt),notes,locations}
}
