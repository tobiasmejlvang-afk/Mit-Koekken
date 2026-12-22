// PDF objects can be stored in drawing order, independently of their reading order.
export type Fragment={s:string,x:number,y:number,w:number,h:number}
export type PageLine={text:string,x:number,y:number,w:number,h:number}
type Row={y:number,h:number,tokens:Fragment[]}
const listHead=/^(?:ingredienser|råvarer|det skal du bruge|du skal bruge|til suppen)\b/i
const methodHead=/^(?:fremgangsmåde|tilberedning|sådan(?:\s+gør du)?|metode|vejledning)\b/i

export function pageOrder(input:Fragment[],width:number,height:number){
 const rows:Row[]=[]
 for(const t of input.filter(t=>t.s.trim()&&[t.x,t.y,t.w,t.h].every(Number.isFinite)).sort((a,b)=>a.y-b.y||a.x-b.x)){
  const prev=rows.at(-1)
  if(prev&&Math.abs(prev.y-t.y)<.45*Math.max(prev.h,t.h,2)){
   prev.tokens.push(t)
   prev.h=Math.max(prev.h,t.h)
  }else rows.push({y:t.y,h:t.h,tokens:[t]})
 }
 const line=(parts:Fragment[]):PageLine=>{
  let end=parts[0].x,left=end,top=Infinity,bottom=-Infinity,text=''
  for(const {x,y,w,h,s} of parts){
   if(text&&x-end>Math.max(.5,h*.1)&&!text.endsWith(' ')&&!s.startsWith(' '))text+=' '
   text+=s
   end=Math.max(end,x+w)
   top=Math.min(top,y-h)
   bottom=Math.max(bottom,y+h*.22)
  }
  return {text:text.trim(),x:left/width,y:Math.max(0,top/height),w:(end-left)/width,h:(bottom-top)/height}
 }
 const groups=rows.map(({tokens})=>{
  const groups:Fragment[][]=[]
  let end=0
  for(const t of tokens.sort((a,b)=>a.x-b.x)){
   if(!groups.length||t.x-end>Math.max(width*.047,t.h*1.9))groups.push([])
   groups.at(-1)!.push(t)
   end=t.x+t.w
  }
  return groups.map(line)
 })
 // Only split an actual ingredients/method spread. A quantity and name set
 // far apart in the same list must remain on the same line.
 const starts=groups.flat().filter(p=>p.x>.28&&p.x<.75&&methodHead.test(p.text))
 const header=starts.find(h=>groups.flat().some(p=>p.x<h.x-.15&&listHead.test(p.text)&&Math.abs(p.y-h.y)<.15))
 let columns=false,lines:PageLine[]=[]
 if(header){
  const cut=header.x-.025
  const spread=groups.findIndex(row=>row.some(p=>listHead.test(p.text)&&p.x<cut||p===header))
  const left:PageLine[]=[],right:PageLine[]=[],lead:PageLine[]=[],tail:PageLine[]=[]
  let finished=false
  for(const [i,row] of groups.entries()){
   if(i<spread){lead.push(line(rows[i].tokens));continue}
   if(row.some(p=>p.x<cut&&p.x+p.w>cut+.025))finished=true
   if(finished){tail.push(line(rows[i].tokens));continue}
   const l=rows[i].tokens.filter(t=>t.x/width<cut),r=rows[i].tokens.filter(t=>t.x/width>=cut)
   if(l.length)left.push(line(l))
   if(r.length)right.push(line(r))
  }
  if(left.length>1&&right.length>1&&right.some(r=>methodHead.test(r.text))){
   lines=[...lead,...left,...right,...tail];columns=true
  }
 }
 if(!columns)lines=rows.map(r=>line(r.tokens))
 const text=lines.map(r=>r.text).join('\n')
 const sparse=!!text&&(text.replace(/[^\p{L}]/gu,'').length<8||(text.match(/[\uFFFD\u0000]/g)?.length||0)>Math.max(1,text.length/50))
 return {text,lines,columns,sparse}
}

export function parsePageSelection(value:string,count:number,limit:number){
 const result=new Set<number>()
 for(const part of value.split(',')){
  const match=part.trim().match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/)
  if(!match)throw Error('Skriv sidetal, fx 3 eller 4–5, 7.')
  const start=Number(match[1]),end=Number(match[2]||match[1])
  if(start<1||start>end||end>count)throw Error('Vælg sider fra 1 til '+count+' i stigende intervaller.')
  for(let n=start;n<=end;n++){
   result.add(n)
   if(result.size>limit)throw Error('Der er plads til '+limit+' sider. Vælg kun siderne med opskriften.')
  }
 }
 return [...result]
}
