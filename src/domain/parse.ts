import type { Ingredient, Recipe } from '../types.ts'
import { blank } from '../types.ts'
import { knownUnit, lower } from './units.ts'

const fractions:Record<string,number>={'½':1/2,'¼':1/4,'¾':3/4,'⅓':1/3,'⅔':2/3,'⅛':1/8,'⅜':3/8,'⅝':5/8,'⅞':7/8,'⅕':1/5,'⅖':2/5,'⅗':3/5,'⅘':4/5,'⅙':1/6,'⅚':5/6}
const numberWords:Record<string,number>={en:1,et:1,to:2,tre:3,fire:4,fem:5,seks:6,syv:7,otte:8,ni:9,ti:10,elleve:11,tolv:12,halv:0.5,halvt:0.5,halvanden:1.5,halvandet:1.5,kvart:0.25}
const reduce=(s:string)=>s.replace(/(?:^|\s)[⁄∕/]/g,'/').replace(/[⁄∕/]\s*/g,'/').replace(/\s+/g,' ').trim()
const fractionChars=Object.keys(fractions).join('')
const fractionRE=new RegExp('^(?:(\\d+)\\s*)?(['+fractionChars+'])')
const wordRE = new RegExp('^(?:en |et )?(?:halv(?:t)?|kvart)(?= |$)|^(?:'+Object.keys(numberWords).join('|')+')(?= |$)','i')
const read=(src:string):[number|null,string]=>{
  let match=src.match(fractionRE)
  const rest=()=>src.slice(match![0].length).trimStart()
  if(match) return [Number(match[1]||0)+fractions[match[2]], rest()]
  match=src.match(/^(?:(\d+)\s+)?(\d+)\/(\d+)/)
  if(match) {
    if(!Number(match[3])) return [null,src]
    return [Number(match[1]||0)+Number(match[2])/Number(match[3]),rest()]
  }
  match=src.match(/^(?:\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:[,.]\d+)?|,\d+)/)
  if(match) return [Number(match[0].replace(/\.(?=\d{3}(?:[.,]|$))/g,'').replace(',','.')),rest()]
  match=src.match(wordRE)
  if(match) return [numberWords[lower(match[0]).split(' ').at(-1)!],rest()]
  return [null,src]
}
export const numberValue=(s:string)=>read(reduce(lower(s)))[0]
const stripBullet=(s:string)=>s.trim().replace(/^(?:[●○◦•▪\u2023*✓·]\s*|[-–—]\s+|\[\s?\]\s*)/u,'').trim()
const reviewMark=/[\uFFFD?□_]+|\.{2,}|ulæselig|ukendt|uklart|uvis|[|][\d.,]|(?:^|\s)[IoOl][,.]\d|(?:\d)[oOIl](?=\d|[.,\s])/iu
const afterTaste=/(?:efter (?:behov|smag|behag)|som ønsket|til servering|valgfri(?:t|e)?|til pynt|ved behov)/i
const peelUnit=(s:string):[string,string]=>{
  const head=s.match(/^[a-zæøå]+\.?(?=\s|$|[,()])/i)
  const unit=head && knownUnit(head[0])
  return unit ? [unit,s.slice(head![0].length).trimStart()] : ['',s]
}

export function parseIngredient(raw:string):Ingredient {
  const clean=reduce(stripBullet(raw))
  const approx=clean.match(/^(?:ca\.?|cirka|omkring|knap|godt)(?=\s|[\d½¼¾])\s*/i)
  let [amount,tail]=read(clean.slice(approx?.[0].length||0))
  let max:number|undefined, pack:number|undefined, packUnit:string|undefined
  let uncertain=reviewMark.test(clean)
  if(amount!==null && /^([-–—−]|til\b|eller\b)/i.test(tail)) {
    const [upper,rest]=read(tail.replace(/^([-–—−]|til\b|eller\b)\s*/i,''))
    if(upper!==null && upper>=amount) { max=upper; tail=rest }
    else uncertain=true
  }
  let [unit,name]=peelUnit(tail)
  if(!name && unit) { name=tail; unit='' }
  if(amount!==null) {
    const p=name.match(/^(?:[àá@×x]|a(?=\s+\d)|af\s+|på\s+|\(\s*(?:à\s*)?)(?:ca\.?)?\s*/i)
    if(p) {
      const [size,measure]=read(name.slice(p[0].length))
      const [sizeUnit,rest]=peelUnit(measure)
      if(size && sizeUnit) {pack=size; packUnit=sizeUnit; unit||='stk.'; name=rest.replace(/^\s*\)\s*/,'').trim()}
    }
    const end=name.match(/\s*\(\s*(?:à\s*)?([\d,.]+)\s*(g|kg|ml|cl|dl|l)\s*\)$/i)
    if(!pack && end && /^(?:dåse|pakke|bakke|pose|bæger|karton|glas|flaske)$/.test(unit)) {
      pack=numberValue(end[1])||undefined; packUnit=lower(end[2]); name=name.slice(0,end.index).trim()
    }
  }
  const notes:string[]=[]
  if(approx) notes.push(approx[0].trim())
  const divider=name.search(/[,;]|\s+\(|\s+(?:(?:fint|groft)?(?:hakket|hakkede|skåret|skårne|revet|revne|snittet|snittede|presset|pressede)|i (?:tern|skiver|strimler|både|små stykker)|smeltet|stuetempereret|pisket|skyllet|skrællet|skrællede|drænet|drænede|til pensling|til stegning)(?=$|\s)/i)
  const taste=name.search(afterTaste)
  const cut=Math.min(...[divider,taste].filter(i=>i>0))
  if(Number.isFinite(cut)) {
    notes.push(name.slice(cut).replace(/^[,;\s(]+|\)\s*$/g,'').trim())
    name=name.slice(0,cut).trim()
  }
  const preparation=name.match(/^(?:(?:fint|groft|frisk)(?:hakket|hakkede|revet|revne|snittet|snittede|presset|pressede)|revet|revne|smeltet|skrællet|skrællede|kogt|kogte|skyllet|presset|pisket|drænet|drænede)\s+/i)
  if(preparation) { notes.push(preparation[0].trim()); name=name.slice(preparation[0].length).trim() }
  if(!unit && /^hvidløgsfed$/i.test(name)) {name='hvidløg';unit='fed'}
  if (!name || /^[-–—−]?[\d?¼½¾]|^[.,/]|^[\-–—−]/.test(name) ||
      (amount===null && !afterTaste.test(clean)) ||
      (amount!==null && amount>100000)) uncertain=true
  // Never silently turn a partly unread number into a shopping quantity.
  if (/^[-−]|^(?:\d+[,.]?)?[\uFFFD?□_]|^(?:\d+[\d,.]*)[IoO|?]+\s/.test(clean) || /^[.,]?\s*[\uFFFD?□_]|^\/\d/.test(name)) {
    uncertain=true; amount=null; max=undefined
  }
  return {raw,name,amount,unit,note:notes.filter(Boolean).join(', '),group:'',
    ...(max!==undefined ? {max} : {}),...(pack!==undefined ? {pack,packUnit} : {}),
    ...(afterTaste.test(clean) ? {fixed:true} : {}), ...(uncertain ? {uncertain:true} : {})}
}

const personWords='(?:\\d+|'+Object.keys(numberWords).join('|')+')'
const servingsRE=new RegExp('(?:^|\\s)(?:til\\s+|portioner\\s*[:=]\\s*|antal\\s*[:=]\\s*)?('+personWords+')\\s*(?:personer?|pers\\.?|portioner?|portion|person|pax|kuverter|voksne|por\\.)\\b','i')
export function findServings(s:string):number|null {
  const match=s.match(servingsRE) || s.match(new RegExp('\\b(?:til|portioner|personer|antal)\\s*:?\\s*('+personWords+')(?=\\s*(?:$|[.,]|på|om|i\\s|under|med|og))','i'))
  const n=match && numberValue(match[1])
  return n && Number.isInteger(n) && n>0 && n<=10000 ? n : null
}
export function findMinutes(s:string):number|null {
  const h=s.match(/(?:^|\s|:)(\d+(?:[.,]\d+)?|½|1½|en|to|halvanden)\s*(?:t(?:imer?)?\.?|h)\b/i)
  const m=s.match(/(?:^|\s|:|[-–])(\d+(?:[.,]\d+)?)\s*(?:min(?:utter?)?|minut)\b/i)
  const minutes= (h ? (numberValue(h[1])??0)*60 : 0)+(m ? (numberValue(m[1])??0) : 0)
  return minutes>0 && minutes<=43200 ? Math.round(minutes) : null
}
const action=/^(?:[1-9]\d?[.)]\s+|trin\s*\d|bland|tilsæt|vend|kom\b|steg|fordel|smag\b|hak\b|riv\b|kog\b|koger|varm|bag\b|bages|pisk|forvarm|tænd|skær|hæld|rør|sæt\b|smelt|lad\b|anret|serv[eé]r|drys|find\b|tag\b|skyl|læg\b|stuv|svits|fjern|pil\b|dryp|ovn\b|pres|mos\b|sigt|ælt|opvarm|stil\b|rul\b|blend|skræ[l]|vend|dæk\b|brun\b|smør (?:en|formen)|krydr|bring\b|lun\b)/i
const looksLikeStep=(s:string)=>action.test(s)||/(?:°|grader|varmluft|ovnen)/i.test(s)
const groupName=/^(?:(?:til\s+)?(?:fyld(?:et)?|dej(?:en)?|sauce[n]?|sovs(?:en)?|topping|pynt|salat(?:en)?|tilbehør|servering|marinade[n]?|dressing(?:en)?|glasur(?:en)?|bund(?:en)?|creme[n]?|frosting|kage[n]?|fars(?:en)?|pasta(?:en)?|kød(?:et)?|grøntsager(?:ne)?|supp(?:en|e))|til [a-zæøå][a-zæøå ]{1,34})\s*:?\s*$/i
function suspectStep(s:string) {
  if(reviewMark.test(s)) return true
  if (/(?:°|grader|ovntemperatur|varmluft|(?:bages|bag|forvarm|tænd ovn(?:en)?|ovn(?:en)?)\s+(?:ved|på|til)|\d\s*º\s*C)/i.test(s)) {
    const value=s.match(/(?:^|[^\d.,])(\d{1,3})\s*(?:°(?:\s*C)?|ºC?|grader|[cC]\b)/i)
    if(!value || Number(value[1])<20 || Number(value[1])>500) return true
  }
  return false
}
export function parseRecipe(text:string):Recipe {
  const result=blank()
  result.sourceText=text
  let phase:'head'|'ing'|'steps'|'notes'='head'
  let group='', cookTime:number|null=null
  const lines=text.split(/\r?\n|\r/).map(s=>s.trim()).filter(Boolean)
  const addStep=(line:string)=>{
    const step=line.replace(/^(?:(?:trin\s*)?\d+[.:)]\s+|trin\s*\d+\s*[-–]\s*)/i,'').trim()
    if(step) result.steps.push({text:step,photos:[],...(suspectStep(step) ? {uncertain:true} : {})})
  }
  for(const raw of lines) {
    let line=stripBullet(raw).replace(/^#{1,6}\s+/,'').replace(/^\*{1,2}(.+?)\*{1,2}$/,'$1').trim()
    if(!line) continue
    const heading=line.match(/^(ingredienser(?:ne)?|råvarer|du skal bruge|det skal du bruge|indkøbsliste|ingredients|fremgangsmåde(?:n)?|sådan gør du|sådan|tilberedning(?:en)?|metode|instruktioner|sådan laver du den|directions|method|steps|opskrift|tip[s]?|noter?|bemærkninger)(?:\s*[:–-]\s*(.*)|\s*\((.*)\)\s*:?|$)/i)
    if(heading && !(heading[1].toLowerCase().startsWith('tilberedning') && findMinutes(heading[2]||''))) {
      if(/^opskrift$/i.test(heading[1]) && !result.title) { result.title=(heading[2]||'').trim();continue }
      phase=/^(tip|not|bemærk)/i.test(heading[1])?'notes':/^(ingred|råvar|du skal|det skal|indkøb)/i.test(heading[1])?'ing':'steps'
      group=''
      line=(heading[2]||heading[3]||'').trim()
      if(!line) continue
    }
    if(phase==='notes') {result.notes=[result.notes,line].filter(Boolean).join('\n');continue}
    if(phase==='steps') {addStep(line);continue}
    const persons=findServings(line)
    const mins=findMinutes(line)
    if((persons || mins || /^(?:tid|varighed|forberedelse|antal|i alt|portioner|tilberedningstid|personer)\s*:/i.test(line)) && !looksLikeStep(line)) {
      if(persons) result.servings=persons
      if(mins) {
        if(/forbered|klargør|arbejdstid|prep/i.test(line)) result.prep=mins
        else if(/tilbered|bagetid|kogetid|stegetid/i.test(line)) cookTime=mins
        else result.minutes=mins
      }
      const prefix=line.split(/\s*(?:[·(]|(?:\s+[-–|]\s+)|\s+til\s+(?=\d)|\s+\d+\s*(?:min|pers))/i)[0]
      if(!result.title && phase==='head' && prefix!==line && /^[a-zæøå][a-zæøå ]{3,}/i.test(prefix) && !/^(?:antal|klar|tid|samlet|i alt|til\b|portion|pers|forber|arbejds|tilbered|ingredienser|varighed)/i.test(prefix)) result.title=prefix.trim()
      if(/^ingredienser/i.test(line)) phase='ing'
      continue
    }
    if(phase==='head' && !result.title && read(line)[0]===null && !/^til\s/i.test(line) && !looksLikeStep(line) && !afterTaste.test(line)) {
      result.title=line.replace(/^(?:titel|navn)\s*:\s*/i,'')
      continue
    }
    if((line.endsWith(':') || (groupName.test(line) && (phase==='head' || line.endsWith(':') || /^(til |fyld|sovs|sauce|dej|topping|pynt|glasur|tilbehør)/i.test(line)))) && !looksLikeStep(line) && line.length<80) {
      phase='ing'; group=line.replace(/:\s*$/,''); continue
    }
    const measured=read(line)[0]!==null
    if(looksLikeStep(line) && (!measured || /^\d+[.)]\s+/.test(line) || /°|grader/i.test(line))) {phase='steps';addStep(line);continue}
    if(phase==='head' && !measured && line.length>70) {
      result.notes=[result.notes,line].filter(Boolean).join('\n')
      continue
    }
    phase='ing'
    const items=line.split(/(?:;\s*|,\s+(?=[0-9½¼¾⅓⅔]))/)
    for(const item of items) {
      const ing=parseIngredient(items.length===1 && !heading ? raw : item)
      result.ingredients.push({...ing,group})
    }
  }
  if(result.minutes===null && cookTime!==null) result.minutes=cookTime+(result.prep||0)
  return result
}

