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
  const terms=lower(text)
    .replace(/\b(?:(?:en|den)\s+)?halve?\s+time\b/g,'30 min')
    .replace(/\b(?:et|1|tre|3)\s+kvarter\b/g,s=>/^(?:tre|3)/.test(s)?'45 min':'15 min')
    .replace(/\b(?:indenfor|inden for|ikke over|ikke mere end)\s+/g,'højst ')
    .replace(/\b(?:min\.?|minutter|minut)\b/g,'min')
    .replace(/(?:^|\s)(\d*½|\d+(?:[.,]\d+)?|en|to|halvanden)\s*(?:timer?|t|h)\b\.?(?:\s*(?:og\s*)?(\d+)\s*min\b)?/g,
      (_,hours:string,minutes?:string)=>' '+Math.round((numberValue(hours)??0)*60+Number(minutes||0))+' min')
    .replace(/\b(under|mindre end|på|maks\.?|max\.?|højst|op til|inden for)\s*(\d+)\s*(min\b)?/gi,
      (_,op:string,n:string)=>{
        selected.push((op==='under'||op==='mindre end'?'Under':'Højst')+' '+Number(n)+' min')
        return ' '
      })
    .replace(/(\d+)\s*min\b/g,(_,n:string)=>{selected.push('Højst '+n+' min');return ' '})
    .replace(/[\s.;,!?]+/g,' ').replace(/^(?:vis mig|vis|find|jeg vil (?:gerne )?(?:lave|have)|hvad kan jeg lave)\s+/,'')
  let except=false,either=false
  for(const word of terms.split(' ')) {
    if(!word) continue
    if(word==='eller') {either=!except;continue}
    if(word==='uden' || word.startsWith('-')) {except=true;either=false}
    if(word==='med' || word==='inklusive' || word==='inkl') except=false
    if(/^(?:en|et|som|har|der|med|inklusive|inkl|og|i|fra|for|uden|er|mad|til|opskrift|opskrifter|ret|retter|inden|enkel|gerne|på|om|kan|laves|mig|mine|vis|find|men|helst|klar|blive|færdig)$/.test(word)) continue
    const cleaned=word.replace(/^-/,'')
    if(!cleaned) continue
    if(either && selected.length && !/^(?:Under |Højst |Uden )/.test(selected.at(-1)!))selected[selected.length-1]+=' eller '+cleaned
    else selected.push(except ? 'Uden '+cleaned : upperFirst(cleaned))
    either=false
  }
  return [...new Set(selected)]
}
const synonym:Record<string,string[]> = {
  svamp:['champignon','kantarel','shiitake','portobello','østershat','karl johan'],
  chili:['chiliflager','jalapeño','chilifrugter'],
  pasta:['rigatoni','lasagne','spaghetti','penne','fusilli','ravioli','tagliatelle','makaroni'],
  fisk:['laks','torsk','ørred','rødspætte','makrel','sild'],
  kød:['kylling','okse','gris','svin','kalkun','bacon','skinke','pølse','lamme','kalve','bøf'],
  ost:['parmesan','gouda','mozzarella','cheddar','feta','ricotta','mascarpone','brie'],
}
// Search aliases do not change stock equivalences or quantities.
function fold(s:string){return s.replace(/æ/g,'ae').replace(/ø/g,'oe').replace(/å/g,'aa')}
function documentFor(r:Recipe){
  const canonical=r.ingredients.map(i=>foodKey(i.name)).join(' ')
  const label=lower([r.title,ingredients(r),canonical,...r.tags,r.difficulty,r.taste].join(' '))
  const detail=lower([r.notes,r.collection,...r.ingredients.map(i=>i.note)].join(' '))
  const words=label+' '+detail
  return {r,label,words,plain:fold(label),full:fold(words)}
}
type Document=ReturnType<typeof documentFor>
type Predicate=(doc:Document)=>boolean
// The index belongs to a single immutable React snapshot. Do not retain old
// recipes in a global cache after an edit, sync or restore.
export function searchIndex(recipes:Recipe[]) {
  return new Map(recipes.map(r=>[r,documentFor(r)]))
}
function compile(chip:string):Predicate {
  const term=lower(chip)
  if(!term)return ()=>true
  const when=term.match(/^(under|højst|maks\.?|max\.?|op til|på)\s+(\d+)/)
  if(when)return ({r})=>r.minutes!==null && (when[1]==='under'?r.minutes<Number(when[2]):r.minutes<=Number(when[2]))
  if(/^(favorit(?:ter)?|mine favoritter)$/.test(term))return ({r})=>r.favorite
  if(/^(hurtig|hurtigt|hurtige)$/.test(term))return ({r})=>r.minutes!==null&&r.minutes<=30
  if(term==='egne'||term==='mine egne')return ({r})=>!r.demo
  if(term==='eksempler')return ({r})=>!!r.demo
  const negate=term.startsWith('uden ')||term.startsWith('-')
  const variants=term.replace(/^(?:uden |med |-)/,'').split(/\s+eller\s+/).map(raw=>{
    raw=raw.replace(/^(?:stærkt|stærke|staerk|staerke)$/,'stærk').replace(/^loeg$/,'løg').replace(/^aeg$/,'æg')
    const key=foodKey(raw)
    const aliases=Object.hasOwn(synonym,key)?synonym[key]:[]
    const special=key==='ost'?/(?:^|[^\p{L}])(?:fløde|hytte|smelte|skære|gede|revet)?ost(?:e|en|esauce|emad)?(?!\p{L})/u
      :key==='løg'?/(?:^|[^\p{L}])(?:rød|skalotte|forårs|salat)?løg(?:ene|et)?(?!\p{L})/u
      :key==='æg'?/(?:^|[^\p{L}])(?:hønse|vagtel)?æg(?:gene|get|geblomme\p{L}*|gehvide\p{L}*)?(?!\p{L})/u
      :key==='stærk'?/stærk|chili|jalapeño|cayenne|harissa|sriracha|tabasco|hot sauce/:null
    const names=(special?aliases:[raw,key,...aliases]).filter(Boolean).map(fold)
    return (d:Document)=>!!special?.test(negate?d.label:d.words)||names.some(n=>(negate?d.plain:d.full).includes(n))
  })
  return doc=>negate!==variants.some(test=>test(doc))
}
export function matches(r:Recipe,terms:string[]):boolean {
  if(!terms.length)return true
  const doc=documentFor(r)
  return terms.every(chip=>compile(chip)(doc))
}
export function searchRecipes(recipes:Recipe[],terms:string[],index?:Map<Recipe,Document>) {
  if(!terms.length)return recipes.slice()
  const tests=terms.map(compile)
  return recipes.filter(r=>{
    const doc=index?.get(r)??documentFor(r)
    return tests.every(test=>test(doc))
  })
}

