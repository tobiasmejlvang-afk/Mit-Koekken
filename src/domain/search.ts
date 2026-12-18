import type { Recipe } from '../types.ts'
import { foodKey, lower, upperFirst } from './units.ts'
import { numberValue } from './parse.ts'

function ingredients(r:Recipe) {
  return r.ingredients.map(i=>lower(i.name)).join(' ')
}
export function suggestTags(r:Recipe):string[] {
  const title=lower(r.title)
  const text=title+' '+ingredients(r)
  const tags:string[]=[]
  if(r.minutes && r.minutes<=30) tags.push('Hurtig')
  if(/pasta|penne|lasagn|fusilli|spaghetti|rigatoni|ravioli|linguine|tagliatelle|fettuccine|makaroni/.test(text)) tags.push('Pasta')
  if(/kylling/.test(text)) tags.push('Kylling')
  if(/torsk|fisk|laks|ørred|rejer/.test(text)) tags.push('Fisk')
  if(/svamp|champignon|kantarel|shiitake/.test(text)) tags.push('Svampe')
  if(/chili|jalapeño|cayenne|stærk|harissa|sriracha|tabasco|hot sauce/.test(text+' '+lower(r.taste))) tags.push('Stærk')
  if(/fløde|cremet|creme fraiche/.test(text)) tags.push('Cremet')
  if(/suppe|chowder|bisque|ramen/.test(title)) tags.push('Suppe')
  if(/salat/.test(title)) tags.push('Salat')
  if(/risotto|risret|wok|karry|gryde|pande|simreret|pizza|pasta|lasagn|suppe/.test(title)) tags.push('Aftensmad')
  if(/kage|dessert|chokolademousse|sorbet|tiramisu|vaffel|vafler|islagkage/.test(title)) tags.push('Dessert')
  if(/brød|bolle|bagel|kringle|kage|snegle|boller|muffin/.test(title)) tags.push('Bagværk')
  if(/morgen|grød|yoghurt|müsli|granola|omelet/.test(title)) tags.push('Morgenmad')
  if(/frokost|madpakke|smørrebrød|sandwich/.test(title)) tags.push('Frokost')
  if(/ovn|grader|°/.test(r.steps.map(s=>s.text).join(' '))) tags.push('Ovnret')
  return [...new Set(tags)]
}

/** Produce human-readable chips; any chip may later be edited or deleted. */
export function filters(text:string):string[] {
  const selected:string[]=[]
  const terms=lower(text).replace(/\b(?:min\.?|minutter|minut)\b/g,'min')
    .replace(/(?:^|\s)(\d*½|\d+(?:[.,]\d+)?|en|to|halvanden)\s*(?:timer?|t|h)\b\.?(?:\s*(?:og\s*)?(\d+)\s*min\b)?/g,
      (_,hours:string,minutes?:string)=>' '+Math.round((numberValue(hours)??0)*60+Number(minutes||0))+' min')
    .replace(/\b(under|mindre end|på|maks\.?|max\.?|højst|op til|inden for)\s*(\d+)\s*(min\b)?/gi,
      (_,op:string,n:string)=>{
        selected.push((op==='under'||op==='mindre end'?'Under':'Højst')+' '+Number(n)+' min')
        return ' '
      })
    .replace(/(\d+)\s*min\b/g,(_,n:string)=>{selected.push('Højst '+n+' min');return ' '})
    .replace(/[\s.;,!?]+/g,' ').replace(/^(?:vis mig|vis|find|jeg vil (?:gerne )?(?:lave|have)|hvad kan jeg lave)\s+/,'')
  let except=false
  for(const word of terms.split(' ')) {
    if(!word) continue
    if(word==='uden' || word.startsWith('-')) except=true
    if(word==='med' || word==='inklusive' || word==='inkl') except=false
    if(/^(?:en|et|som|har|der|med|inklusive|inkl|og|i|fra|for|uden|er|mad|til|opskrift|opskrifter|ret|retter|inden|enkel|gerne|på|om|kan|laves)$/.test(word)) continue
    const cleaned=word.replace(/^-/,'')
    if(!cleaned) continue
    selected.push(except ? 'Uden '+cleaned : upperFirst(cleaned))
  }
  return [...new Set(selected)]
}
const synonym:Record<string,string[]> = {
  svamp:['champignon','kantarel','shiitake','portobello','østershat','karl johan'],
  chili:['chiliflager','jalapeño','chilifrugter'],
  pasta:['rigatoni','lasagne','spaghetti','penne','fusilli','ravioli','tagliatelle','makaroni'],
  fisk:['laks','torsk','ørred','rødspætte','makrel','sild'],
  ost:['parmesan','gouda','mozzarella','cheddar','feta','ricotta'],
}
export function matches(r:Recipe,terms:string[]):boolean {
  const food=ingredients(r)
  const label=lower([r.title,food,...r.tags,r.difficulty,r.taste].join(' '))
  const detail=lower([r.notes,r.collection,r.ingredients.map(i=>i.note).join(' ')].join(' '))
  return terms.every(chip=>{
    const term=lower(chip)
    if(!term) return true
    const when=term.match(/^(under|højst|maks\.?|max\.?|op til|på)\s+(\d+)/)
    if(when) return r.minutes!==null && (when[1]==='under' ? r.minutes<Number(when[2]) : r.minutes<=Number(when[2]))
    if(/^(favorit(?:ter)?|mine favoritter)$/.test(term)) return r.favorite
    if(/^(hurtig|hurtigt)$/.test(term)) return r.minutes!==null && r.minutes<=30
    const negate=term.startsWith('uden ') || term.startsWith('-')
    const raw=term.replace(/^(?:uden |med |-)/,'').replace(/^(?:stærkt|stærke)$/,'stærk')
    const key=foodKey(raw)
    const haystack=negate ? label : label+' '+detail
    const found=[raw,key,...(synonym[key]??[])].some(s=>s && haystack.includes(s)) ||
      (key==='stærk' && suggestTags(r).includes('Stærk'))
    return negate ? !found : found
  })
}

