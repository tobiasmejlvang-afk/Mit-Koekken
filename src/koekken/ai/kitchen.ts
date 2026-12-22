// Rent beslutningslag. Ingen netværkskald, lagring eller ændringer af kildedata.
export type Kind='fridge'|'print'|'handwriting'
export type Reading={image:number,text:string,alternative:string|null,reasons:string[],review:true}
export type Scan={kind:Kind,items:Reading[],warnings:string[]}
export type Choice={value:string,state:'open'|'keep'|'omit'}
export type Demand={name:string,amount:number|null,total:number|null,unit:string,check:boolean,used:number}
export type Candidate={id:string,title:string,minutes:number|null,favorite:boolean,rows:Demand[],first?:string[],unclear?:boolean}

const key=(s:string)=>s.normalize('NFC').trim().replace(/\s+/g,' ').toLocaleLowerCase('da-DK')
const problem='Uventet svar. Kontrollér billedet, eller brug den lokale funktion.'
function record(x:unknown):x is Record<string,unknown>{return !!x&&typeof x==='object'&&!Array.isArray(x)}
function line(x:unknown,max=2000):string{
 if(typeof x!=='string'||x.length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(x))throw Error(problem)
 return x
}
function list(x:unknown,max:number):string[]{
 if(!Array.isArray(x)||x.length>max)throw Error(problem)
 return x.map(v=>line(v))
}
export function parseScan(x:unknown,kind:Kind,pages:number):Scan{
 if(!record(x)||x.kind!==kind||!Array.isArray(x.items)||x.items.length>500||!Number.isInteger(pages)||pages<1||pages>3)throw Error(problem)
 const items=x.items.map((row):Reading=>{
  if(!record(row)||row.review!==true||typeof row.image!=='number'||!Number.isInteger(row.image)||row.image<0||row.image>=pages)throw Error(problem)
  return {image:row.image,text:line(row.text),alternative:row.alternative===null?null:line(row.alternative),reasons:list(row.reasons,30),review:true}
 })
 const warnings=list(x.warnings,40)
 if(!items.length)throw Error(warnings[0]||'Ingen læsbare forslag. Prøv et nærbillede.')
 for(let i=0;i<pages;i++)if(!items.some(r=>r.image===i))warnings.push('Billede '+(i+1)+' har ingen forslag. Kontrollér det særskilt.')
 return {kind,items,warnings}
}
export const risk=(s:string)=>/[\d½¼¾⅐-⅞°?]|(?:^|\s)(?:tsk|spsk|knsp|dl|ml|mg|g|kg|minutter|grader|timer)\b/i.test(s)
export function readable(s:string){
 return !!s.trim()&&!/ulæselig|\[\?+\]|\?|\uFFFD/i.test(s)&&s.length<=2000
}
export function begin(data:Scan):Choice[]{
 return data.items.map(r=>({value:(r.alternative!==null&&r.alternative!==r.text)||r.reasons.some(v=>v.startsWith('Ses kun i '))?'':r.text,state:'open'}))
}
export function decide(data:Scan,answers:Choice[]){
 if(data.items.length!==answers.length||answers.some(a=>a.state!=='omit'&&(a.state!=='keep'||!readable(a.value))))throw Error('Gennemgå alle forslag først.')
 const chosen=answers.flatMap((a,i)=>a.state==='keep'?[{value:a.value.trim(),image:data.items[i].image}]:[])
 if(!chosen.length)throw Error('Ingen valgte forslag.')
 const names=new Map<string,{name:string,sources:number[]}>()
 if(data.kind==='fridge')for(const c of chosen){
  if(c.value.length>120)throw Error('Forkort varenavnet til højst 120 tegn.')
  const k=key(c.value), known=names.get(k)
  if(known){if(!known.sources.includes(c.image+1))known.sources.push(c.image+1)}
  else names.set(k,{name:c.value,sources:[c.image+1]})
 }
 // Bevar plads til udeladte linjer, så råtekst og den rettede version følges ad.
 const current=answers.map(a=>a.state==='keep'?a.value.trim():'').join('\n')
 const original=data.items.map(i=>i.text).join('\n')
 if(Math.max(current.length,original.length)>50000)throw Error('Brug færre sider ad gangen.')
 return {original,current,pages:data.items.map(row=>row.image),names:[...names.values()],doubt:answers.flatMap((a,i)=>a.state==='keep'&&(risk(a.value)||data.items[i].reasons.length||data.items[i].alternative!==null)?[a.value]:[])}
}
export function rankDishes<T extends Candidate>(items:T[]){
 // "Tjek" kan aldrig tælle med i fuld dækning. Ubekendte mængder er ikke nul.
 const result=items.map(d=>{
  const covered=d.rows.filter(r=>!r.check&&r.amount===0&&r.total!==null&&r.total>0&&r.used>=r.total&&!!r.unit.trim())
  const check=d.rows.filter(r=>r.check||r.total===null||r.amount===null||!r.unit.trim()||(r.amount===0&&!covered.includes(r)))
  const need=d.rows.filter(r=>!check.includes(r)&&!covered.includes(r))
  const complete=!d.unclear&&covered.length>0&&covered.length===d.rows.length
  const share=covered.length/Math.max(1,d.rows.length)
  const first=new Set(d.first?.map(key)??[])
  const priority=covered.filter(r=>first.has(key(r.name))).length
  return {...d,covered,need,check,complete,share,priority}
 })
 return result.sort((a,b)=>Number(b.complete)-Number(a.complete)||Number(!!b.rows.length)-Number(!!a.rows.length)||b.share-a.share||
  Number(!!a.unclear)-Number(!!b.unclear)||a.check.length-b.check.length||a.need.length-b.need.length||
  b.priority-a.priority||Number(b.favorite)-Number(a.favorite)||(a.minutes??Infinity)-(b.minutes??Infinity)||a.title.localeCompare(b.title,'da'))
}

// Lokale vink til fotografen. Må aldrig bruges som sikkerhed for korrekte ord.
export function photoHint(w:number,h:number,pixels:Uint8ClampedArray):string{
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<3||h<3||w*h>1024*1024||pixels.length!==w*h*4)return 'Kontrollér udsnittet manuelt.'
 const gray=new Uint8Array(w*h)
 let total=0,detail=0,edges=0
 for(let i=0;i<gray.length;i++){
  const j=4*i
  gray[i]=Math.round(.2126*pixels[j]+.7152*pixels[j+1]+.0722*pixels[j+2])
  total+=gray[i]
 }
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
  const i=y*w+x
  detail+=Math.abs(4*gray[i]-gray[i-1]-gray[i+1]-gray[i-w]-gray[i+w])
  if(Math.abs(gray[i]-gray[i-1])>25||Math.abs(gray[i]-gray[i-w])>25)edges++
 }
 const avg=total/gray.length,n=(w-2)*(h-2)
 if(avg<45)return 'Udsnittet er mørkt. Prøv mere lys fra siden.'
 if(avg>249&&edges/n<.004)return 'Udsnittet er næsten hvidt. Se efter genskin eller manglende tekst.'
 if(Math.max(w,h)<320||detail/n<1.6||edges/n<.001)return 'Der er få synlige detaljer. Gå tættere på og tjek fokus.'
 return ''
}

// Sammenlign to lokale OCR-kørsler med fuld adskillelse mellem siderne.
export function compareDevice(kind:'handwriting'|'print',first:string[],second:string[]|null,doubts:string[]):Scan{
 if(first.length>3||!first.length||(second&&second.length!==first.length))throw Error('Vælg 1–3 sider.')
 const rows:Reading[]=[]
 const warnings=['Den lokale tekstlæser kan overse hele linjer. Tjek den færdige tekst mod originalen.']
 for(let image=0;image<first.length;image++){
  const split=(s:string)=>s.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)
  const left=split(first[image]),right=second?split(second[image]):[]
  if(left.length>200||right.length>200)throw Error('Vælg et mindre udsnit af siden.')
  const add=(text:string,alt:string|null,only?:string)=>{
   const reasons:string[]=[]
   if(only)reasons.push('Ses kun i '+only+' aflæsning. Tjek for en manglende eller gentaget linje.')
   if(alt!==null&&alt!==text)reasons.push('Aflæsningerne er forskellige.')
   if(doubts.some(d=>d.trim()===text||d.trim()===alt))reasons.push('Tjek stavningen.')
   if(risk(text)||risk(alt||''))reasons.push('Kontrollér tal, tid og enheder.')
   rows.push({image,text,alternative:alt===text?null:alt,reasons,review:true})
  }
  if(!second){for(const s of left)add(s,null);continue}
  // Match similar lines across omissions. Numbers stay in the original strings
  // for review, even when text similarity puts two readings on the same row.
  const signature=(s:string)=>s.toLowerCase().replace(/[\d½¼¾⅐-⅞.,\s]/g,'').slice(0,96)
  const shape=(s:string)=>{
   const key=signature(s),pairs=new Set<string>()
   for(let i=1;i<key.length;i++)pairs.add(key.slice(i-1,i+1))
   return {key,pairs}
  }
  const l=left.map(shape),r=right.map(shape)
  function distance(i:number,j:number){
   if(left[i]===right[j])return 0
   if(l[i].key===r[j].key)return .32
   const x=l[i].pairs,y=r[j].pairs
   if(!x.size||!y.size)return 1.65
   let common=0
   for(const pair of x)if(y.has(pair))common++
   return 1.78-1.42*(2*common/(x.size+y.size))
  }
  const table=Array.from({length:left.length+1},()=>new Float64Array(right.length+1))
  const path=Array.from({length:left.length},()=>new Uint8Array(right.length))
  for(let i=left.length;i>=0;i--)table[i][right.length]=left.length-i
  for(let j=right.length;j>=0;j--)table[left.length][j]=right.length-j
  for(let i=left.length-1;i>=0;i--)for(let j=right.length-1;j>=0;j--){
   const pair=table[i+1][j+1]+distance(i,j),skipL=1+table[i+1][j],skipR=1+table[i][j+1]
   table[i][j]=Math.min(pair,skipL,skipR)
   path[i][j]=table[i][j]===pair?0:skipL<=skipR?1:2
  }
  let a=0,b=0
  while(a<left.length||b<right.length){
   if(b===right.length||path[a]?.[b]===1)add(left[a++],null,'første')
   else if(a===left.length||path[a][b]===2)add(right[b++],null,'anden')
   else add(left[a++],right[b++])
  }
 }
 return parseScan({kind,items:rows,warnings},kind,first.length)
}

export type RecipeLink={title:string,url:string,minutes:number|null,tags:string[]}
export function localLinks(index:RecipeLink[],terms:string[]){
 const tests=terms.map(key).filter(Boolean)
 // Et kort søgeindeks beviser aldrig fravær af en ingrediens.
 if(tests.some(t=>t.startsWith('uden ')||t.startsWith('-')))return []
 return index.flatMap(item=>{
  try{const u=new URL(item.url);if(u.protocol!=='https:'||u.username||u.password||u.port)return []}catch{return []}
  const name=key(item.title),summary=[name,...item.tags.map(key)].join(' ')
  let score=0
  for(const term of tests){
   const t=term.match(/^(under|højst) (\d+) min/)
   if(t){
    if(item.minutes===null||item.minutes>Number(t[2])||(t[1]==='under'&&item.minutes===Number(t[2])))return []
    continue
   }
   const choices=term.split(' eller ')
   const match=(s:string,t:string)=>s==='løg'?t.split(/[^\p{L}]+/u).includes(s):t.includes(s)
   if(!choices.some(s=>match(s,summary)))return []
   score+=choices.some(s=>match(s,name))?3:1
  }
  return [{...item,score}]
 }).sort((a,b)=>b.score-a.score||(a.minutes??Infinity)-(b.minutes??Infinity)||a.title.localeCompare(b.title,'da'))
}
export function sourceSearch(query:string){
 const q=query.trim()
 if(!q||q.length>160)return []
 return [
  ['Alletiders Kogebog · råvare','https://www.dk-kogebogen.dk/soeg/ingrediens.php','singred'],
  ['Alletiders Kogebog · navn','https://www.dk-kogebogen.dk/soeg/navn.php','snavn'],
  ['Kogebog.dk','https://www.kogebog.dk/result.aspx','q'],
  ['MadABC','https://www.madabc.dk/result.aspx','q']
 ].map(([title,address,param])=>{
  const u=new URL(address)
  u.searchParams.set(param,q)
  return {title,url:u.href}
 })
}
