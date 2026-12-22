import type {Recipe,Stock} from '../types.ts'
import {allocate,inventory,requirements} from './kitchen.ts'
import {foodKey,lower,upperFirst} from './units.ts'
import {numberValue} from './parse.ts'

const count=String.raw`(?:\d{1,4}|en|et|to|tre|fire|fem|seks|syv|otte|ni|ti|elleve|tolv)`
const number=String.raw`(?:\d{1,4}(?:[.,]\d+)?|\d?½|en|to|tre|halvanden)`
const family=new RegExp(String.raw`(?<!\p{L})(?:til |for |vi er )?(${count}) *(?:voksne|voksen) *(?:og|\+|,|samt|plus) *(${count}) *(?:barn|børn)(?!\p{L})`,'gu')
const serving=new RegExp(String.raw`\b(?:til |for |vi er )?(${count}) *(?:person(?:er)?|pers|portion(?:er)?|mand|voksne|voksen|barn|børn)\b|\b(?:til|for|vi er) (?:os )?(${count})(?=$|[.,;?!]| (?:på|i|under|uden|med|og|højst|om|maks|max)(?!\p{L}))`,'gu')
const duration=new RegExp(String.raw`\b(?:(under|mindre end|på|maks\.?|max\.?|højst) *)?(${count}) *(?:min(?:ut(?:ter)?)?)\b`,'gu')
const hours=new RegExp(String.raw`(?<![\p{L}\d])(${number}) *(?:timer?|t|h)\b\.?(?: *(?:og *)?(\d+) *min(?:ut(?:ter)?)?\b)?`,'gu')
const few=new RegExp(String.raw`\b(?:højst|maks\.?|max\.?|kun) *(${count}) (?:ingredienser|råvarer)\b`,'gu')
const filler=new Set(('en et som har der og i fra for er mad til opskrift opskrifter ret retter inden enkel gerne på om kan laves mig min mit mine '+
 'vis find men helst klar blive færdig jeg vil hvad hvilke hvilken lave noget skal have bruge brug vi ønsker det frem du må '+
 'anbefal foreslå ide ideer idé idéer forslag lidt af at kun nogle nogen nu så også hvor passer råvarer ingredienser rester rest tilbage os lige dog vores tænker tænkt måltid sammen ting spiser indeholde udelukkende').split(' '))

/** Shared input to the saved-recipe search and local dish composer. Keep words readable in the UI. */
export function dishTerms(text:string):string[]{
 const wanted:string[]=[],limits:string[]=[],avoid:string[]=[]
 const query=lower(text)
   .replace(/\b(?:uden (?:at (?:skulle )?(?:købe ind|handle|købe (?:mere|noget))|indkøb)|(?:brug |fra )(?:mit |vores )?lager|(?:kun |med |af |ud fra )?det,? (?:jeg |vi )har(?: (?:hjemme|i (?:køleskabet|skabet)|på lager))?|(?:med |kun )?det,? der er i (?:køleskabet|mit køleskab|skabet)|(?:med |fra )(?:mit |vores )?køleskab(?:et)?)(?!\p{L})/gu,
    ()=>{limits.push('Kun fra lager');return ' '})
   .replace(/\b(?:jeg |vi )?(?:er |kan |vil )?ikke (?:så )?(?:vild(?:e)? med|lide|have(?: noget)? med|bruge)(?!\p{L})|\b(?:bryd(?:er)? (?:mig |os )?ikke om|helst fri for|hold (?:dig |jer )?fra|minus|drop|undlad)(?!\p{L})/gu,' uden ')
   .replace(/\bikke (?:alt )?for stærk(?:t|e)?\b/g,'mild')
   .replace(/\b(?:men|dog) (?:gerne |helst )?med\b/g,'med')
   .replace(/\b(?:som |der )?(?:tager|må tage|må vare|kan nås på|på omkring) (?=\d)/g,'på ')
   .replace(/\b(?:i alt|i morgen|i dag|på en hverdag|lidt af hvert|har lyst til|skal (?:jeg|vi) spise)\b/g,' ')
   .replace(/(?<!\p{L})én(?!\p{L})/gu,'en')
   .replace(/\b(?:op til|ikke flere end|maksimalt|indenfor|inden for|ikke over|ikke mere end)\s+/g,'højst ')
   .replace(/\b(?:i aften|i dag|på lager|i køleskabet|fra køleskabet|lyst til|hjemme|lavet af|som jeg har|eller mindre|eller derunder)\b/g,' ')
   .replace(/\b(?:(?:en|den) )?halve? time\b/g,'30 min')
   .replace(/\b(?:et|1|tre|3) kvarter\b/g,s=>/^(?:tre|3)/.test(s)?'45 min':'15 min')
   .replace(hours,(_,h:string,m:string)=>String(Math.round((numberValue(h)??0)*60+Number(m||0)))+' min')
   .replace(few,(_,n:string)=>{limits.push('Højst '+numberValue(n)+' ingredienser');return ' '})
   .replace(family,(_,a:string,b:string)=>{
     const n=(numberValue(a)??0)+(numberValue(b)??0)
     if(n)limits.push('Til '+n+' personer')
     return ' '
   })
   .replace(/\s+/g,' ').trim()
   .replace(serving,(_,a:string,b:string)=>{
     const n=numberValue(a||b)
     if(n)limits.push('Til '+n+(n===1?' person':' personer'))
     return ' '
   })
   .replace(duration,(_,op:string,n:string)=>{
     limits.push((op==='under'||op==='mindre end'?'Under':'Højst')+' '+numberValue(n)+' min')
     return ' '
   })
   .replace(/\b(under|mindre end|på|maks\.?|max\.?|højst) *(\d{1,4})(?=$|[,;?!]| (?:med|til|uden|og)\b)/g,(_,op:string,n:string)=>{
     limits.push((op==='under'||op==='mindre end'?'Under':'Højst')+' '+Number(n)+' min')
     return ' '
   })
   .replace(/\b(?:men ikke|ikke med|fri for|undgå|eksklusive|ingen|ikke|uden at bruge)(?!\p{L})/gu,'uden')
   .replace(/\bi (?:min|mit|mine) /g,' med ')
   .replace(/\b(?:one[ -]pot|alt i en gryde)\b/g,'onepot')
   .replace(/\bair[ -]fryer\b/g,'airfryer')
   .replace(/(?<![\p{L}\d])(?:en|et|\d+(?:[.,]\d+)?|\d?[½¼¾]) *(?:kg|g|gram|kilo|dl|cl|ml|l|liter|stk|stykker|pakker?|skiver?|dåser?|poser?|bakker?|bægre|bundt(?:er)?|fed)\b\.?/gu,' ')
   .replace(/\b(?:hakket|hakkede|frisk|friske|røde?|grøn(?:ne)?|gule?) (?=oksekød|svinekød|tomat|chili|peberfrugt|løg|spinat)/g,'')
 let negative=false,either=false
 for(const word of query.match(/-?\p{L}+/gu)??[]){
   if(word==='uden'){negative=true;either=false;continue}
   if(['med','inkl','inklusive','plus'].includes(word)){negative=false;continue}
   if(word==='eller'){either=!negative;continue}
   if(filler.has(word)||numberValue(word)!==null)continue
   if(negative||word.startsWith('-'))avoid.push('Uden '+word.replace(/^-/,''))
   else if(either&&wanted.length)wanted[wanted.length-1]+=' eller '+word
   else wanted.push(upperFirst(word))
   either=false
 }
 return [...new Set([...wanted,...limits,...avoid])]
}

// Expansions are one-way and only for searching. Asking for pasta can find penne,
// but asking for penne cannot find every pasta, nor can it change stock deductions.
const fold=(s:string)=>s.replace(/æ/g,'ae').replace(/ø/g,'oe').replace(/å/g,'aa').normalize('NFD').replace(/\p{M}/gu,'')
const forms=new Map<string,string>(Object.entries({
 bacontern:'bacon',baconen:'bacon',baconstykker:'bacon',baconskiver:'bacon',spagetti:'spaghetti',spaghettien:'spaghetti',
 supper:'suppe',salater:'salat',pastaret:'pasta',pastaretter:'pasta',nudler:'nudel',rejer:'reje',
 staerke:'staerk',staerkt:'staerk',spicy:'staerk',krydret:'staerk',cremede:'cremet',nemt:'nem',nemme:'nem',
 koedfri:'vegetarisk',vegetar:'vegetarisk',vegetariske:'vegetarisk',veganer:'vegansk',veganske:'vegansk',vegan:'vegansk',
 glutenfrie:'glutenfri',glutenfrit:'glutenfri',laktosefrit:'laktosefri',laktosefrie:'laktosefri',
 hakkekoed:'koed',svin:'svinekoed',oksefars:'oksekoed',svinefars:'svinekoed',grisekoed:'svinekoed',
 ovnret:'ovn',ovnen:'ovn',ovnbagt:'ovn',ovnbagte:'ovn',groent:'groentsager',
}))
function key(word:string){
 const name=fold(foodKey(word)).replace(/^hakket (okse|svine)koed$/,'$1koed').replace(/poelse(?:r|rne|n)$/,'poelse')
 return forms.get(name)??name
}
const families:[string,RegExp][]=[
 ['poelse',/poelse|^(?:chorizo|wiener|frankfurtere?|medister)$/],
 ['bacon',/^(?:kalkun|kyllinge)?bacon|bacon$/],
 ['pasta',/^(?:pasta|spaghetti|rigatoni|penne|lasagn|fusilli|ravioli|linguine|tagliatelle|fettuccine|makaroni|farfalle|tortellini)|^(?:chili|bacon|fuldkorns|kyllinge|svampe|poelse|frisk)pasta/],
 ['kylling',/kylling/],['oksekoed',/^okse(?:koed|fars|filet|strimler|hak)/],
 ['svinekoed',/^(?:svine|gris|skinke|salami|medister|chorizo)/],
 ['koed',/^(?:okse|svine|gris|kalve|lamme|skinke|salami|kalkun|boef)|koed$/],
 ['fisk',/^(?:fisk|laks|torsk|oerred|makrel|roedspaette|sild|tun$)/],['laks',/^lakse/],
 ['skaldyr',/^(?:reje|musling|hummer|krabbe)/],
 ['ost',/^(?:parmesan|mozzarella|feta|gouda|brie$|cheddar|ricotta|mascarpone|(?:hytte|floede|gede|smelte|skaere)?ost(?:e.*)?$)/],
 ['mejeri',/^(?:(?:let|soed|mini|skummet|kaerne)?maelk|piskefloede|madlavningsfloede|floede|yogh?urt|smoer|skyr|kvark|fraiche|cremefraiche)$/],
 ['floede',/^(?:piske|madlavnings|kaffe)?floede(?:n|sauce|sovs)?$/],
 ['loeg',/^(?:roed|skalotte|foraars|salat)?loeg(?:et|ene|suppe)?$/],
 ['hvidloeg',/^hvidloeg/],
 ['aeg',/^(?:hoense|vagtel|roer)?aeg(?:get|gene|geblomme.*|gehvide.*|gekage.*|gemasse)?$/],
 ['ris',/^(?:jasmin|basmati|groed|fuldkorns|vild|risotto)?ris(?:en|ene|ret.*|otto.*|engroed)?$/],
 ['svamp',/^(?:svamp|champignon|kantarel|shiitake|portobello|oestershat)/],
 ['tomat',/^(?:cherry|blomme|soltoerret)?tomat/],
 ['kartoffel',/^kartof/],['gulerod',/^guleroed/],
 ['chili',/^(?:chili|jalapeno)/],['olie',/^(?:oliven|raps|solsikke|sesam)?olie$/],
 ['noed',/(?:noed|mandel|pistacie|cashew|peanut)/],['gluten',/^(?:hvede|rugmel|bygmel|speltmel|couscous|bulgur)/],
 ['staerk',/^(?:chili|jalapeno|cayenne|harissa|sriracha|tabasco)/],
 ['cremet',/^(?:floede|piskefloede|madlavningsfloede|cremefraiche)$/],
 ['syrlig',/^(?:citron|lime|eddike)/],
 ['suppe',/suppe$|^ramen$/],['soja',/^(?:soja|soya|tofu)/],['salat',/salat$/],['ovn',/^(?:varmluft|ovn|bageplade)/],
]
function words(s:string,cache:Map<string,string[]>){
 const set=new Set<string>()
 for(const word of lower(s).replace(/\bone[ -]pot\b/g,'onepot').match(/\p{L}+/gu)??[]){
   let keys=cache.get(word)
   if(!keys){
     const root=key(word)
     keys=[root]
     for(const [name,match] of families)if(match.test(root))keys.push(name)
     cache.set(word,keys)
   }
   for(const name of keys)set.add(name)
 }
 if(set.has('ost')||set.has('floede'))set.add('mejeri')
 if(set.has('kylling')||set.has('poelse')||set.has('bacon'))set.add('koed')
 if(['tomat','peberfrugt','broccoli','spinat','gulerod','porre','blomkaal','squash','agurk'].some(t=>set.has(t)))set.add('groentsager')
 return set
}

type Entry={r:Recipe,foods:Set<string>,title:Set<string>,labels:Set<string>,check:Set<string>}
/** Reuse identical ingredient lists and steps inside this snapshot. No photos,
 * queries or documents are stored outside the current cookbook. */
export function dishIndex(recipes:Recipe[]){
 const cache=new Map<string,string[]>(), repeated=new Map<string,Set<string>>()
 function tokens(input:string){
   const hit=repeated.get(input)
   if(hit)return hit
   const set=words(input,cache)
   repeated.set(input,set)
   return set
 }
 return recipes.filter(r=>!r.archived).map((r):Entry=>({
   r,
   foods:tokens(r.ingredients.map(i=>i.name).join(' ')),
   title:words(lower(r.title).split(/\b(?:uden|minus|ikke)\b/)[0],cache),
   labels:tokens([r.difficulty,r.taste,...r.tags].join(' ')),
   // Steps and ingredient notes can block a dish, but never prove that a food is present.
   check:tokens([...r.steps.map(s=>s.text),...r.ingredients.map(i=>i.note)].join(' '))
 }))
}

/** A kitchen-only result must cover every amount. Count nothing inferred
 * from photos, package sizes, ingredient families or unknown portions. */
export function pantryCheck(stock:Stock[],people?:number){
 const shelf=inventory(stock.filter(s=>s.confirmed&&s.amount!==null&&s.amount>0&&s.unit.trim()))
 return (r:Recipe)=>{
   if(!shelf.size||!r.servings||!r.ingredients.length||r.ingredients.some(i=>i.uncertain||!i.name.trim()||i.amount===null||!shelf.has(foodKey(i.name))))return false
   const rows=requirements([r],[{id:r.id,recipeId:r.id,servings:people??r.servings,date:''}])
   return rows.length>0&&allocate(rows,shelf).every(row=>!row.check&&row.amount===0)
 }
}
type Constraint=(entry:Entry)=>boolean
const contains=(d:Entry,k:string)=>d.foods.has(k)||d.title.has(k)||d.labels.has(k)||d.check.has(k)
const dietary=new Map<string,string[]>([
 ['vegetarisk',['koed','fisk','skaldyr']],['vegansk',['koed','fisk','skaldyr','mejeri','aeg','honning']],
 ['glutenfri',['gluten']],['maelkefri',['mejeri']],['mejerifri',['mejeri']],['laktosefri',[]],
 ['aeggefri',['aeg']],['noeddefri',['noed','mandel','hasselnoed','valnoed']]
])
function constraint(term:string):Constraint|undefined{
 const limit=term.match(/^(under|hoejst) (\d+) min$/)
 if(limit)return ({r})=>!!r.minutes&&(limit[1]==='under'?r.minutes<+limit[2]:r.minutes<=+limit[2])
 const few=term.match(/^hoejst (\d+) ingredienser$/)
 if(few)return ({r})=>r.ingredients.length>0&&r.ingredients.length<=+few[1]
 if(/^til \d+ person(?:er)?$/.test(term))return ({r})=>!!r.servings
 if(/^hurtig(?:t|e)?$/.test(term))return ({r})=>!!r.minutes&&r.minutes<=30
 if(term==='ovn')return d=>contains(d,'ovn')
 if(term==='onepot'||term==='airfryer')return d=>contains(d,term)
 if(/^mild(?:t|e)?$/.test(term))return d=>!contains(d,'staerk')&&!contains(d,'karry')
 if(/^favorit(?:ter)?$/.test(term))return ({r})=>r.favorite
 if(term==='egne')return ({r})=>!r.demo
 if(term==='eksempler')return ({r})=>!!r.demo
 const blocked=dietary.get(term)
 if(blocked)return d=>(d.title.has(term)||d.labels.has(term))&&d.foods.size>0&&!blocked.some(k=>contains(d,k))
}

/** Rank complete matches first. Partial matches must cover at least two thirds
 * of the requested foods. A time limit or exclusion can never become optional. */
export function savedDishes(index:Entry[],terms:string[],stock:Stock[]=[]){
 const hard:Constraint[]=[]
 const wanted=new Map<string,string[]>()
 const avoid=new Set<string>()
 const pantry=terms.includes('Kun fra lager')
 if(pantry){
   const check=pantryCheck(stock,Number(terms.find(t=>/^Til \d+ person/.test(t))?.split(' ')[1])||undefined)
   hard.push(d=>check(d.r))
 }
 for(const term of terms){
   const label=lower(term)
   if(!label||label==='kun fra lager')continue
   const negative=/^(?:uden |-)/.test(label)
   const keys=label.replace(/^(?:uden |-)/,'').split(' eller ').map(key)
   const rule=constraint(keys[0])
   if(negative)for(const k of keys)avoid.add(k)
   else if(rule)hard.push(rule)
   else wanted.set(term,keys)
 }
 // A general "aftensmad med X" is a request for X, not a requirement
 // that the owner has explicitly tagged their own recipe "Aftensmad".
 if([...wanted.keys()].some(t=>!/^(?:Middag|Aftensmad|Middagsmad|Nem.*)$/.test(t)))
   for(const t of ['Middag','Aftensmad','Middagsmad'])wanted.delete(t)
 if(avoid.size){
   if(avoid.has('maelk')||avoid.has('laktose'))avoid.add('mejeri')
   if(avoid.has('fisk'))avoid.add('skaldyr')
   if(avoid.has('gris')||avoid.has('svinekoed'))for(const k of ['svinekoed','bacon','poelse'])avoid.add(k)
   if(avoid.has('gluten'))for(const k of ['pasta','nudel','soja','broed'])avoid.add(k)
   const blocked=[...avoid]
   if([...wanted.values()].some(keys=>keys.every(k=>avoid.has(k))))return []
   hard.push(d=>d.foods.size>0&&!blocked.some(k=>contains(d,k)))
 }
 const found:{r:Recipe,matched:string[],missing:string[],score:number}[]=[]
 if(!hard.length&&!wanted.size)return []
 const minimum=pantry?wanted.size:Math.ceil(wanted.size*2/3)
 for(const d of index){
   if(d.r.archived)continue
   let score=0
   const matched:string[]=[],missing:string[]=[]
   for(const [label,keys] of wanted){
     let points=0
     for(const k of keys)points=Math.max(points,(d.foods.has(k)?5:0)+(d.title.has(k)?3:0)+(d.labels.has(k)?1:0))
     if(points){matched.push(label);score+=points}
     else if(missing.push(label)>wanted.size-minimum)break
   }
   if(matched.length>=minimum&&hard.every(test=>test(d)))found.push({r:d.r,matched,missing,score})
 }
 return found.sort((a,b)=>a.missing.length-b.missing.length||Number(!!a.r.demo)-Number(!!b.r.demo)||
   b.score-a.score||Number(b.r.favorite)-Number(a.r.favorite)||b.r.updated-a.r.updated)
   .map(({r,matched,missing})=>({r,matched,missing}))
}
