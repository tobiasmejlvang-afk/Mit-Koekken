// Normalisation deliberately stops at units of the same physical dimension.
const aliases = new Map<string,string>()
const factors = new Map<string,[string,number]>()
function unit(name:string, aliasesList:string[], base = name, factor = 1) {
  factors.set(name,[base,factor])
  for (const word of [name, ...aliasesList]) aliases.set(word.replace(/\.$/,''),name)
}
unit('g',['gram','gr'])
unit('kg',['kilogram','kilo'],'g',1000)
unit('mg',['milligram'],'g',0.001)
unit('ml',['milliliter'])
unit('cl',['centiliter'],'ml',10)
unit('dl',['deciliter'],'ml',100)
unit('l',['liter','litre','ltr'],'ml',1000)
unit('tsk.',['teske','teskeer','teskefuld','teskefulde'],'ml',5)
unit('spsk.',['spiseske','spiseskeer','spiseskefuld','spiseskefulde','spskefuld'],'ml',15)
unit('stk.',['stk','styk','stykker'])
unit('fed',[])
unit('skive',['skiver'])
unit('håndfuld',['håndfulde'])
unit('dåse',['dåser','ds'])
unit('bæger',['bægre'])
unit('glas',[])
unit('kop',['kopper'])
unit('pakke',['pakker','pk','pak'])
unit('bakke',['bakker'])
unit('pose',['poser'])
unit('bundt',['bundter','bdt'])
unit('knsp.',['knivspids','knivspidser'])
unit('stilk',['stilke'])
unit('kvist',['kviste'])
unit('dryp',[])
unit('dråbe',['dråber'])
unit('karton',['kartoner'])
unit('flaske',['flasker'])
unit('plade',['plader'])
unit('potte',['potter'])
unit('nips',['nip'])
unit('cm',['centimeter'])
unit('mm',['millimeter'],'cm',0.1)
unit('m',['meter'],'cm',100)
unit('blad',['blade'])
unit('stang',['stænger'])
unit('kugle',['kugler'])

export const lower=(text:string)=>text.normalize('NFC').trim().toLowerCase().replace(/\s+/g,' ')
export const upperFirst=(text:string)=>text.charAt(0).toUpperCase()+text.slice(1)
export const knownUnit=(text:string)=>aliases.get(lower(text).replace(/\.$/,''))
export const cleanUnit=(text:string)=>knownUnit(text) ?? lower(text)
export function baseUnit(text:string):[string,number] {
  const name=cleanUnit(text)
  return factors.get(name) || [name||'stk.',1]
}
export const round=(n:number)=>Math.round(n*1e8)/1e8
const numbers=new Intl.NumberFormat('da-DK',{maximumFractionDigits:4})
export function fmt(amount:number|null,unit=''):string {
  if(amount == null || !Number.isFinite(amount)) return ''
  let n=amount, measure=cleanUnit(unit)
  if (measure==='g' && n>=1000) { measure='kg'; n/=1000 }
  if (measure==='ml' && n>=1000) { measure='l'; n/=1000 }
  if (n>0 && n<0.00005) return ('<0,0001 '+measure).trim()
  return (numbers.format(n)+' '+measure).trim()
}

/** Both ends of a range must share the same displayed unit. */
export function rangeLabel(from:number|null,to:number|undefined,unit:string) {
  if(from===null)return unit
  if(to===undefined)return fmt(from,unit)
  const u=cleanUnit(unit)
  if(to>=1000 && (u==='g'||u==='ml'))return fmt(from/1000)+'–'+fmt(to/1000,u==='g'?'kg':'l')
  return fmt(from)+'–'+fmt(to,unit)
}

const names = new Map<string,string>()
function synonym(base:string,...forms:string[]) {
  for(const name of forms) names.set(name,base)
}
synonym('champignon','champignoner','champignons','champignonerne')
synonym('svamp','svampe','svampene')
synonym('tomat','tomater','tomaterne')
synonym('cherrytomat','cherrytomater','cherry tomater')
synonym('kartoffel','kartofler','kartoflerne')
synonym('agurk','agurker')
synonym('gulerod','gulerødder')
synonym('citron','citroner')
synonym('lime','limefrugter','limefrugt')
synonym('appelsin','appelsiner')
synonym('æble','æbler')
synonym('pære','pærer')
synonym('banan','bananer')
synonym('avocado','avocadoer')
synonym('aubergine','auberginer')
synonym('squash','zucchini','courgette','squasher')
synonym('peberfrugt','peberfrugter')
synonym('rød peberfrugt','røde peberfrugter')
synonym('grøn peberfrugt','grønne peberfrugter')
synonym('gul peberfrugt','gule peberfrugter')
synonym('chili','chilier','chilipeber')
synonym('rød chili','røde chilier','røde chili')
synonym('grøn chili','grønne chilier','grønne chili')
synonym('hvidløg','hvidløgsfed')
synonym('løg','løgene')
synonym('kyllingebryst','kyllingebryster')
synonym('kyllingefilet','kyllingefileter')
synonym('porre','porrer')
synonym('æg','æggene')
synonym('bønne','bønner')
synonym('linse','linser')
synonym('kikært','kikærter')
synonym('ærter','ært')
synonym('hakket oksekød','oksefars','oksekød hakket')
synonym('hakket svinekød','svinefars','hakket grisekød','hakket gris')
synonym('parmesan','parmesanost')
synonym('forårsløg','forårs løg')
synonym('olivenolie','oliven olie')

export function foodKey(name:string) {
  const label=lower(name).replace(/[.,;:]+$/,'').replace(/^(?:revet|finthakket|grofthakket|hakkede friske|snittet|snittede|skrællede|skrællet|fintsnittet|fintsnittede) /,'')
  return names.get(label) ?? label
}
export function department(name:string) {
  const k=foodKey(name)
  if(/^(?:is|iscreme|flødeis|vaniljeis)$|frost|frossen|frosne|frossent/.test(k)) return 'Frost'
  if(/kokosmælk|havremælk|mandelmælk|hakkede tomater|tomatpuré|tomatpure|olie|eddike|sauce|bouillon|soja|konserves|bønner|kikært|linse|tun på/.test(k)) return 'Kolonial'
  if(/kylling|fisk|okse|svine|lamme|grise|kalve|skinke|pølse|bacon|kød|kalkun|reje|laks|torsk|ørred|musling|kotelet|bøf|^tun$/.test(k)) return 'Kød og fisk'
  if(/mælk|fløde|skyr|yoghurt|yogurt|parmesan|mozzarella|feta|smør|fraiche|kvark|cheddar|^æg|ost$|ricotta|mascarpone/.test(k)) return 'Mejeri og æg'
  if(/mel$|gær$|bagepulver|natron|sukker|kakao|vanilje|chokolade|havregryn/.test(k)) return 'Bagning'
  if(/brød|bolle|flute|tortilla|croissant|bagel/.test(k)) return 'Brød'
  if(/chilipulver|chiliflager|salt|peber$|spidskommen|paprika|kanel|karry|krydder|muskat|tørret|gurkemeje|kardemomme/.test(k)) return 'Krydderier'
  if(/blomst|grønt|tomat|agurk|peberfrugt|svamp|champignon|løg|porre|rod|rødder|persille|dild|basilikum|koriander|mynte|purløg|timian|rosmarin|ingefær|salat|spinat|ærter|kål|æble|kartof|broccoli|avocado|citron|lime|bær|pære|grape|banan|appelsin|abrikos|fersken|blomme|melon|ananas|mango|druer|aubergine|squash|chili|selleri|majs|asparges|radise|frugt/.test(k)) return 'Frugt og grønt'
  if(/pasta|penne|spaghetti|rigatoni|fusilli|ris|nudl|couscous|bulgur|kaffe|^te$|honning|nød|mandel|kerner|kikært|havre|chips/.test(k)) return 'Kolonial'
  return 'Andet'
}

