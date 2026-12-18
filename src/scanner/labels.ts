// Label OCR is a constrained local fallback. No object, expiry or safety inferences.
const foods = {
  mælk:'sødmælk|minimælk|letmælk|skummetmælk|mælk|maelk|maælk',
  fløde:'piskefløde|madlavningsfløde|kaffefløde|fløde',
  æg:'æg|æggeblommer|æggehvider',
  ost:'ost|skæreost',smør:'smør|smørbar',
  yoghurt:'yoghurt|yogurt',tomat:'tomat|tomater',løg:'løg',champignon:'champignon|champignoner',
  gulerod:'gulerod|gulerødder',kartoffel:'kartofler|kartoffel',olie:'olie',kylling:'kylling|kyllingebryst',
  pølse:'pølser|pølse',æble:'æbler|æble',banan:'bananer|banan',citron:'citron|citroner',
  agurk:'agurk|agurker',svamp:'svampe|svamp',ærter:'ærter',bønner:'bønner'
}
const products = [
  'kærnemælk','kakaomælk','havredrik','mandeldrik','skyr','kvark','kefir','creme fraiche','hytteost',
  'mozzarella','parmesan','cheddar','burrata','feta','gouda','flødeost','mascarpone','ricotta',
  'bacon','hakket oksekød','oksekød','svinekød','skinke','kalkun','leverpostej','salami','spegepølse',
  'tomatpuré','hakkede tomater','squash','aubergine','selleri','pesto','peberfrugt','paprika','tomatpassata',
  'juice','æblemost','hvidløg','chili','suppe','ketchup','chilisauce','sennep','mayonnaise','remoulade','dressing',
  'rejer','laks','torsk','tun','sild','makrel','persille','dild','timian','rosmarin','basilikum','salat','spinat',
  'broccoli','blomkål','grønkål','ananas','avocado','jordbær','blåbær','hindbær','vindruer','majskorn','majs',
  'brød','rugbrød','ris','bulgur','pasta','spaghetti','nudler','hvedemel','rugmel','mel','havregryn','sukker',
  'salt','peber','kakao','chokolade','kaffe','gær','bagepulver','olivenolie','rapsolie','kokosmælk','honning',
  'eddike','soja','sojasauce','tofu','kikærter','linser','røde linser','mandler','rosiner'
]
const aliases=new Map<string,string>(products.map(name=>[name,name]))
for(const [name,words] of Object.entries(foods)) for(const word of words.split('|')) aliases.set(word,name)
const labels=new RegExp('(?<![\\p{L}])('+[...aliases.keys()].sort((a,b)=>b.length-a.length).join('|')+')(?![\\p{L}])','gu')
const units=/(?<![\d.,])(\d{1,3}(?:\.\d{3})+(?:,\d{1,3})?|\d{1,6}(?:[.,]\d{1,3})?)\s*(kg|g|ml|cl|dl|l|liter|gram|stk|styk)(?![\p{L}])/iu
export type Finding={name:string,pack:number|null,unit:string,sources:number[],raw:string[]}

// Keep editable amounts free of grouping. Parse Danish grouped values from pasted text
// and labels explicitly, without accepting JS exponent or hexadecimal notation.
export const quantityText=(n:number|null)=>n===null?'':String(n).replace('.',',')
export function quantityValue(text:string):number|null {
  const raw=text.trim()
  if(!raw)return null
  if(/^[1-9]\d{0,2}(?:\.\d{3})+(?:,\d+)?$/.test(raw))return Number(raw.replaceAll('.','').replace(',','.'))
  if(!/^(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(raw))return NaN
  return Number(raw.replace(',','.'))
}

export const normalized=(s:string)=>s.toLocaleLowerCase('da-DK').trim().replace(/\s+/g,' ')
export function collectLabels(texts:string[],model=false):Finding[] {
  const found:Finding[]=[]
  texts.forEach((text,index)=>{
    const lines=text.split(/\r?\n/).map(normalized).filter(Boolean).slice(0,600)
    lines.forEach((line,i)=>{
      const matches=[...line.matchAll(labels)].map(m=>aliases.get(m[1])!)
      if(model) {
        const name=line.replace(/^(?:[-*•]\s*|\d{1,2}[).]\s+)/,'').replace(units,'').replace(/^[ .,·:–-]+|[ .,:–-]+$/g,'')
        if(!name || name.length>65 || !/\p{L}/u.test(name)) return
        matches.splice(0,matches.length,aliases.get(name)??name)
      }
      const next=lines[i+1]||''
      const pack=matches.length===1 ? (line.match(units) || (!next.replace(units,'').replace(/[ .]/g,'') && next.match(units))) : null
      const amount=pack?quantityValue(pack[1])||null:null
      const unit=pack?pack[2].replace('liter','l').replace('gram','g').replace('styk','stk'):''
      for(const name of matches){
        const prev=found.find(f=>f.name===name)
        if(prev) {
          prev.sources.push(index+1)
          prev.raw.push(line)
          if(amount && prev.pack && (amount!==prev.pack || unit!==prev.unit)) {
            prev.pack=null
            prev.unit=''
          }
        }
        else if(found.length<80) found.push({name,pack:amount,unit,sources:[index+1],raw:[line]})
      }
    })
  })
  return found
}

