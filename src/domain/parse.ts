import type { Ingredient, Recipe } from '../types.ts'
import { blank } from '../types.ts'
import { knownUnit, lower } from './units.ts'

const fractions:Record<string,number>={'½':1/2,'¼':1/4,'¾':3/4,'⅓':1/3,'⅔':2/3,'⅛':1/8,'⅜':3/8,'⅝':5/8,'⅞':7/8,'⅕':1/5,'⅖':2/5,'⅗':3/5,'⅘':4/5,'⅙':1/6,'⅚':5/6}
const numberWords:Record<string,number>={en:1,et:1,to:2,tre:3,fire:4,fem:5,seks:6,syv:7,otte:8,ni:9,ti:10,elleve:11,tolv:12,halv:0.5,halvt:0.5,halvanden:1.5,halvandet:1.5,kvart:0.25}
// Normalise spacing and printed fractions, never guesses like "O" → "0".
// Keep the original text untouched on both the recipe and ingredient.
const upperDigits='⁰¹²³⁴⁵⁶⁷⁸⁹', lowerDigits='₀₁₂₃₄₅₆₇₈₉'
const reduce=(s:string)=>s.normalize('NFC').replace(/\s+/g,' ').trim()
  .replace(/(\d)(?=[⁰¹²³⁴⁵⁶⁷⁸⁹])/g,'$1 ')
  .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g,d=>String(upperDigits.indexOf(d)))
  .replace(/[₀-₉]/g,d=>String(lowerDigits.indexOf(d)))
  .replace(/ ?[⁄∕/] ?/g,'/').replace(/(\d) ?([.,]) ?(?=\d)/g,'$1$2')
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
const reviewMark=/[\uFFFD?□_]+|\.{2,}|ulæselig|ukendt|uklart|uvis|[|][\d.,]|(?:^|\s)[IoOl][,.]\d|(?:\d)[oO](?=\d|[.,\s])/iu
const afterTaste=/(?:efter (?:behov|smag|behag)|som ønsket|til servering|valgfri(?:t|e)?|til pynt|ved behov)/i
const peelUnit=(s:string):[string,string]=>{
  const head=s.match(/^[a-zæøå]+(?:\s*\.|(?=\s|$|[,()]))/i)
  const unit=head && knownUnit(head[0].replace(' ',''))
  return unit ? [unit,s.slice(head![0].length).trimStart()] : ['',s]
}

export function parseIngredient(raw:string):Ingredient {
  const clean=reduce(stripBullet(raw))
  const approx=clean.match(/^(?:ca\.?|cirka|omkring|knap|godt)(?=\s|[\d½¼¾])\s*/i)
  const count=clean.slice(approx?.[0].length||0)
  let [amount,tail]=read(count)
  let max:number|undefined, pack:number|undefined, packUnit:string|undefined
  let uncertain=reviewMark.test(clean)
  if(amount!==null && /^([-–—−]|til\b|eller\b)/i.test(tail)) {
    const [upper,rest]=read(tail.replace(/^([-–—−]|til\b|eller\b)\s*/i,''))
    if(upper!==null && upper>=amount) { max=upper; tail=rest }
    else { uncertain=true; amount=null }
  }
  if(/^[dcm][I1|](?=\s|$)/i.test(tail)) {
    tail=tail[0]+'l'+tail.slice(2)
    uncertain=true
  }
  tail=tail.replace(/^([dcmk]) (l|g)(?=\s|$)/i,'$1$2')
  // A damaged digit or unknown fraction must not become a partial quantity.
  // Never confuse the valid compact litre "1l" with a broken digit.
  const broken=/^[-−]|^(?:\d[\d,./]*)?[\uFFFD?□_|]|^\d[\d,./]*[oOI](?=\d|[.,\s]|$|g\b|kg\b|ml\b|dl\b)|^\d+l\d|^[IoOl]\d/.test(count)
    || /^(?:[.,/]|\d|[%\uFFFD?□_|])/.test(tail)
  if(broken || (amount!==null && (!Number.isFinite(amount)||amount>100000))
      || (max!==undefined && (!Number.isFinite(max)||max>100000))) {
    uncertain=true; amount=null; max=undefined
    // Keep an otherwise readable unit and food separate from an unreadable number.
    // The full token remains in raw, ready to check against the photograph.
    const damaged=count.match(/^[\dIoOl,./|?□_\uFFFD½¼¾+-]+(?:\s+[-–]\s+[?□_]+)?\s+(.+)$/)
    if(damaged&&/\d/.test(count))tail=damaged[1]
  }
  let [unit,name]=peelUnit(tail)
  if(!name && unit && amount===null) { name=tail; unit='' }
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
  if(pack!==undefined && (!Number.isFinite(pack)||pack>100000)){pack=undefined;packUnit=undefined;uncertain=true}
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
  const h=s.match(/(?:^|\s|:)((?:\d+\s+)?\d+\/\d+|(?:\d+\s*)?[½¼¾]|\d+(?:[.,]\d+)?|en|to|halvanden)\s*(?:t(?:imer?)?\.?|h)\b/i)
  const m=s.match(/(?:^|\s|:|[-–])(\d+(?:[.,]\d+)?)\s*(?:min(?:utter?)?|minut)\b/i)
  const minutes= (h ? (numberValue(h[1])??0)*60 : 0)+(m ? (numberValue(m[1])??0) : 0)
  return minutes>0 && minutes<=43200 ? Math.round(minutes) : null
}
const numbered=/^(?:trin\s*\d+|[1-9]\d?[.):](?!\d))/i
const action=/^(?:bland|tilsæt|vend|kom|steg|fordel|smag|hak|riv|kog|koger|varm|bag|bages|pisk|forvarm|tænd|skær|hæld|rør|sæt|smelt|lad|anret|serv[eé]r|drys|find|tag|skyl|læg|stuv|svits|fjern|pil|dryp|ovn|pres|mos|sigt|ælt|opvarm|stil|rul|blend|skræl|dæk|brun|smør (?:en|formen)|krydr|bring|lun|afkøl|form|pensl|tilsmag|dræn|flæk|knus|sortér|pak|rist|opløs|halv[eé]r|skru|hældes|koges|blandes|tilsættes|omrør|røres|serveres|hakkes|skæres|opvarmes|æltes|piskes)(?=\s|[,.:!]|$)/i
const looksLikeStep=(s:string)=>numbered.test(s)||action.test(s)||/(?:°|grader|varmluft|ovnen)/i.test(s)
const groupName=/^(?:(?:til\s+)?(?:fyld(?:et)?|dej(?:en)?|sauce[n]?|sovs(?:en)?|topping|pynt|salat(?:en)?|tilbehør|servering|marinade[n]?|dressing(?:en)?|glasur(?:en)?|bund(?:en)?|creme[n]?|frosting|kage[n]?|fars(?:en)?|pasta(?:en)?|kød(?:et)?|grøntsager(?:ne)?|supp(?:en|e))|til [a-zæøå][a-zæøå ]{1,34})\s*:?\s*$/i
function suspectStep(s:string) {
  if(reviewMark.test(s)) return true
  if (/(?:°|grader|ovntemperatur|varmluft|(?:bages|bag|forvarm|tænd ovn(?:en)?|ovn(?:en)?)\s+(?:ved|på|til)|\d\s*º\s*C)/i.test(s)) {
    const value=s.match(/(?:^|[^\d.,])(\d{1,3})\s*(?:°(?:\s*C)?|ºC?|grader|[cC]\b)/i)
    if(!value || Number(value[1])<20 || Number(value[1])>500) return true
  }
  return false
}

export type RecipeReading={
  recipe:Recipe
  ingredientLines:number[][]
  stepLines:number[][]
  warnings:{line:number,reason:string}[]
}

const ingredients=/^(?:[il1]ngred[il1]enser(?:ne)?|råvarer|du skal bruge|det skal du bruge|indkøbsliste|ingredients)(?:\s*[:–-]\s*(.*)|\s*\((.*)\)\s*:?|\s+((?:til\s+)?\d.*(?:pers(?:on(?:er)?)?|portioner)\.?\s*:?)|$)/i
const instructions=/^(?:fremgangsm[åa]de(?:n)?|s[åa]dan(?: g[øo]r du| laver du (?:den|det))?|tilberedning(?:en)?|metode|instruktioner|directions|method|steps|opskrift)(?:\s*[:–-]\s*(.*)|$)/i
const notes=/^(?:tips?|noter?|bemærkninger)(?:\s*[:–-]\s*(.*)|$)/i
const prepLabel=/forberedel|klargør|arbejdstid|prep/i
const cookLabel=/tilbered|bagetid|kogetid|stegetid/i
const rangePersons=/(?:\d{1,5}\s*(?:[-−–—]|til|eller)\s*\d{1,5}\s*(?:personer|pers\.?|portioner|kuverter|pax)|(?:portioner|antal(?: personer)?|personer|til)\s*:?\s*\d{1,5}\s*(?:[-−–—]|til|eller)\s*\d{1,5})/i
const rangeTime=/\d{1,5}\s*(?:[-−–—]|til|eller)\s*\d{1,5}\s*(?:timer?|t\b|min)/i
const timeLabel=/^(?:tid|varighed|forberedelsestid|arbejdstid|forberedelse|samlet tid|i alt|tilberedningstid|bagetid|kogetid|stegetid)\s*:/i
const personLabel=/^(?:antal(?: personer)?|portioner|personer)\s*:/i

type Line={raw:string,index:number}

// Recover common two-column print layouts where numbered steps and ingredients
// arrive on the same line. Require an explicit pair of headings before splitting.
function layout(text:string) {
  const rows:Line[]=[], right:Line[]=[]
  let pair=false
  for(const [index,s] of text.split(/\r\n?|\n/).entries()){
    const raw=s.trim()
    if(!raw)continue
    const dual=raw.match(/^((?:ingredienser|råvarer|du skal bruge)\s*:?)\s+(fremgangsmåde|sådan gør du|tilberedning)\s*:?$/i)
    if(dual){
      pair=true
      rows.push({raw:dual[1],index})
      right.push({raw:dual[2],index})
      continue
    }
    if(pair && notes.test(raw)){rows.push(...right);right.length=0;pair=false}
    if(pair){
      const split=raw.search(/\s(?=(?:trin\s*)?[1-9]\d?[.):](?!\d)\s*[a-zæøå])/i)
      if(split>=0){
        rows.push({raw:raw.slice(0,split).trim(),index})
        right.push({raw:raw.slice(split).trim(),index})
        continue
      }
      if(looksLikeStep(raw)){right.push({raw,index});continue}
    }
    // Some mobile PDFs and shared snippets put the whole recipe on one row.
    // Only explicit section labels break such a row into separate pieces.
    const pieces=raw.split(/\s(?=(?:ingredienser|fremgangsmåde|sådan gør du|tips?|noter?)\s*:)/i)
    for(const piece of pieces)if(piece.trim())rows.push({raw:piece.trim(),index})
  }
  return rows.concat(right)
}

const wraps=(a:string,b:string)=>/[a-zæøå]-$/i.test(a)&&/^[a-zæøå]/.test(b)&&!/^(?:eller|og)\s/.test(b)
const join=(a:string,b:string)=>wraps(a,b)?a.slice(0,-1)+b:a+' '+b
function continues(item:string,next:string) {
  if(!next || next.endsWith(':') || looksLikeStep(next) || ingredients.test(next) || instructions.test(next)
      || notes.test(next) || groupName.test(next) || timeLabel.test(next) || personLabel.test(next))return false
  const [amount,tail]=read(reduce(item))
  if(amount===null)return false
  if(/[àá×]$/i.test(item))return read(reduce(next))[0]!==null
  if(read(reduce(next))[0]!==null || !/^[a-zæøå]/i.test(next))return false
  return !tail||!!knownUnit(tail)||wraps(item,next)||/\s(?:hakket|hakkede|frisk|friske|revet|revne|groft|fint|presset|finthakket|økologisk|økologiske)$/i.test(item)
}

// Keep comma decimals (including OCR spaces), notes and the precise source
// fragment for the editor even when one line contains several ingredients.
function splitItems(line:string){
  const parts:string[]=[]
  let pos=0
  for(const m of line.matchAll(/[;•▪●]|,\s+(?=[0-9½¼¾⅓⅔])/g)){
    const index=m.index!
    if(m[0][0]===','&&/\d$/.test(line.slice(pos,index).trimEnd()))continue
    const part=line.slice(pos,index).trim()
    if(part)parts.push(part)
    pos=index+m[0].length
  }
  const last=line.slice(pos).trim()
  if(last)parts.push(last)
  return parts
}

function splitSteps(line:string){
  if(!numbered.test(line))return [line]
  const parts:string[]=[]
  let pos=0,number=0
  for(const m of line.matchAll(/(?:^|\s)(?:trin\s*)?(\d{1,2})[.):](?!\d)/gi)){
    const index=m.index!
    if(index>0){
      if(Number(m[1])!==number+1)continue
      const previous=line.slice(pos,index).trim()
      if(!/[.!?;:]$/.test(previous)&&!action.test(line.slice(index+m[0].length).trimStart()))continue
      parts.push(previous)
    }
    pos=index
    number=Number(m[1])
  }
  parts.push(line.slice(pos).trim())
  return parts
}

/** Parse once for the live preview. All positions are zero-based original row
 * indices. These pointers never become fields in the saved recipe schema. */
export function readRecipe(text:string):RecipeReading {
  const result=blank()
  result.sourceText=text
  const ingredientLines:number[][]=[],stepLines:number[][]=[],warnings:RecipeReading['warnings']=[]
  const warn=(line:number,reason:string)=>warnings.push({line,reason})
  let phase:'head'|'ing'|'steps'|'notes'='head'
  let group='', cookTime:number|null=null, unsureTime=false
  const lines=layout(text)
  const addStep=(line:string,index:number)=>{
    for(const part of splitSteps(line)){
      if(/^trin\s*\d+$/i.test(part))continue
      const step=part.replace(/^(?:(?:trin\s*)?\d+[.:)](?!\d)\s*|trin\s*\d+\s*[-–]\s*)/i,'').trim()
      if(!step)continue
      const prev=result.steps.at(-1),refs=stepLines.at(-1)
      if(prev && refs && refs.at(-1)===index-1 && !numbered.test(part) &&
         (wraps(prev.text,step)||/\s(?:ved|til|og|i|med|på|af|fra|for|under|over|indtil)$/i.test(prev.text)||
          (!/[.!?]$/.test(prev.text)&&/^[a-zæøå]/.test(step)&&!action.test(step)))){
        prev.text=join(prev.text,step)
        refs.push(index)
      }else{
        result.steps.push({text:step,photos:[]})
        stepLines.push([index])
      }
    }
  }
  for(let n=0;n<lines.length;n++){
    const {raw,index}=lines[n]
    let line=stripBullet(raw).replace(/^#{1,6}\s+/,'').replace(/^\*{1,2}(.+?)\*{1,2}$/,'$1').trim()
    if(!line)continue
    const ing=ingredients.exec(line),method=instructions.exec(line),note=notes.exec(line)
    const methodText=method?.[1]||''
    const durationHeading=/^tilberedning/i.test(line) && /^(?:ca\.?\s*)?(?:\d|[½¼¾]|en |to |halvanden )/i.test(methodText)
      && !looksLikeStep(methodText) && findMinutes(methodText)!==null
    if(ing){
      phase='ing';group=''
      line=(ing[1]||ing[2]||ing[3]||'').trim()
    }else if(note){
      phase='notes'
      line=(note[1]||'').trim()
    }else if(method && !durationHeading){
      if(/^opskrift\b/i.test(line)&&!result.title){result.title=(method[1]||'').trim();continue}
      phase='steps'
      line=methodText.trim()
    }
    if(!line)continue
    if(phase==='notes'){result.notes=[result.notes,line].filter(Boolean).join('\n');continue}
    if(phase==='steps'){addStep(line,index);continue}
    if(phase==='ing')line=line.replace(/^\d{1,2}\)\s*(?=\d|[½¼¾])/,'')

    const normalized=reduce(line)
    const persons=findServings(normalized),mins=findMinutes(normalized)
    const many=rangePersons.test(normalized),duration=rangeTime.test(normalized)
    const [amount,rest]=read(normalized)
    const measured=amount!==null
    if((persons || mins || many || duration || timeLabel.test(line) || personLabel.test(line))
        && !looksLikeStep(normalized) && !(measured&&peelUnit(rest)[0])){
      if(many || (!persons&&personLabel.test(line)))warn(index,'Kontrollér antal personer.')
      else if(persons) result.servings=persons
      if(duration || (!mins&&timeLabel.test(line))){
        unsureTime=true
        warn(index,'Kontrollér tiden.')
      }else if(mins){
        for(const section of normalized.split(/[·|]|\s(?=forbered|klargør|arbejdstid|prep|tilbered|bagetid|kogetid|stegetid|i alt|samlet tid)/i)){
          const t=findMinutes(section)
          if(!t)continue
          if(prepLabel.test(section))result.prep=t
          else if(cookLabel.test(section))cookTime=t
          else result.minutes=t
        }
      }
      const prefix=normalized.split(/(?:[·(]| [-–|] | til (?=\d)| \d+\s*(?:min|pers))/i)[0].trim()
      if(!result.title&&phase==='head'&&prefix!==normalized&&/^[a-zæøå][a-zæøå ]{3,}/i.test(prefix)
          && !/^(?:antal|klar|tid|samlet|i alt|til\b|portion|pers|forber|arbejds|tilbered|ingredienser|varighed|bagetid|kogetid|stegetid)/i.test(prefix))result.title=prefix.trim()
      continue
    }
    const next=lines[n+1]?.raw||''
    const titleContext=phase==='head'&&!result.title&&(ingredients.test(next)||findServings(next)||timeLabel.test(next)||findMinutes(next))
    if(phase==='head'&&!result.title&&!measured&&!/^til\s/i.test(line)
      &&(!looksLikeStep(line)||titleContext)&&!afterTaste.test(line)) {
      result.title=line.replace(/^(?:titel|navn)\s*:\s*/i,'')
      continue
    }
    if((line.endsWith(':')||(groupName.test(line)&&(phase==='head'||/^(til |fyld|sovs|sauce|dej|topping|pynt|glasur|tilbehør)/i.test(line))))
        &&!looksLikeStep(line)&&line.length<80) {
      phase='ing';group=line.replace(/:\s*$/,'');continue
    }
    if(looksLikeStep(normalized)&&(!measured||numbered.test(normalized)||/°|grader/i.test(normalized))){
      phase='steps'
      addStep(line,index)
      continue
    }
    if(phase==='head'&&!measured&&line.length>70){
      result.notes=[result.notes,line].filter(Boolean).join('\n')
      continue
    }
    phase='ing'
    const items=splitItems(line)
    for(const item of items){
      const refs=[index]
      let joined=item,source=items.length===1&&!ing?raw:item
      while(items.length===1&&refs.length<4&&lines[n+1]?.index===lines[n].index+1&&continues(joined,lines[n+1].raw)){
        const extra=lines[++n]
        refs.push(extra.index)
        joined=join(joined,extra.raw)
        source+='\n'+extra.raw
      }
      const row={...parseIngredient(joined),group,raw:source}
      if(row.uncertain)warn(index,!row.name?'Der mangler et råvarenavn.':row.amount===null?'Kontrollér mængden.':'Kontrollér råvaren og enheden.')
      result.ingredients.push(row)
      ingredientLines.push(refs)
    }
  }
  for(const [i,step] of result.steps.entries()){
    if(!suspectStep(step.text))continue
    step.uncertain=true
    for(const index of stepLines[i])warn(index,'Kontrollér trinnet mod originalen.')
  }
  if(result.minutes===null&&cookTime!==null&&!unsureTime)result.minutes=cookTime+(result.prep||0)
  return {recipe:result,ingredientLines,stepLines,warnings}
}

export function parseRecipe(text:string):Recipe {
  return readRecipe(text).recipe
}

