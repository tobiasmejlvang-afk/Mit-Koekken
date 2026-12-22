import type {Preferences,Recipe,Stock} from '../types.ts'
import {blank} from '../types.ts'
import {dishTerms,pantryCheck} from './dishSearch.ts'
import {foodKey,lower,round,upperFirst} from './units.ts'
import {parseIngredient} from './parse.ts'
import {suggestTags} from './search.ts'

// The keys describe cooking roles, not equivalences for shopping or stock.
const bases={
 pasta:'200 g pasta',spaghetti:'200 g spaghetti',penne:'200 g penne',fusilli:'200 g fusilli',rigatoni:'200 g rigatoni',
 ris:'150 g ris',nudler:'180 g nudler',bulgur:'150 g bulgur',kartofler:'400 g kartofler',
 couscous:'150 g couscous',quinoa:'150 g quinoa'
}
const mains={
 pølser:['200 g pølser','Skær pølserne i skiver. Steg dem gyldne på begge sider, til de er gennemstegte.'],
 bacon:['100 g bacon','Skær bacon i mindre stykker og steg dem sprøde på en tør pande. Gem lidt af fedtet til stegningen.'],
 kylling:['250 g kyllingebryst','Skær kyllingebrystet i små tern og steg dem på alle sider, til de er helt gennemstegte.'],
 laks:['250 g laks','Skær laksen i tern. Steg dem forsigtigt på alle sider, til de er gennemstegte.'],
 rejer:['200 g kogte rejer','Dryp de kogte rejer af, og varm dem kort på panden.'],
 tofu:['250 g fast tofu','Dup tofuen tør, skær den i tern og steg den sprød på alle sider.'],
 kikærter:['240 g kikærter på dåse, drænet','Skyl kikærterne og lad dem dryppe af. Rist dem gyldne på panden.'],
 bønner:['240 g sorte bønner på dåse, drænet','Skyl bønnerne i en sigte og varm dem igennem på panden.'],
 oksekød:['250 g hakket oksekød','Brun det hakkede oksekød under omrøring, til det er helt gennemstegt.'],
 svinekød:['250 g hakket svinekød','Brun det hakkede svinekød under omrøring, til det er helt gennemstegt.'],
 skinke:['150 g kogt skinke','Skær skinken i strimler og rist dem let på panden.'],
 tun:['150 g tun på dåse, drænet','Del tunen i flager med en gaffel og varm den kort igennem.'],
 æg:['3 æg','Pisk æggene sammen og steg dem under omrøring, til de er faste.']
}
const veg={
 champignoner:'200 g champignoner',spinat:'100 g spinat',broccoli:'200 g broccoli',peberfrugt:'1 peberfrugt',
 tomater:'250 g tomater',squash:'1 squash',løg:'1 løg',porre:'1 porre',gulerødder:'2 gulerødder',
 ærter:'150 g ærter',blomkål:'200 g blomkål',kål:'200 g kål',aubergine:'1 aubergine',majs:'125 g majs',
}
const extras={
 chili:'1 rød chili',hvidløg:'1 fed hvidløg',citron:'½ citron',fløde:'1½ dl fløde',ost:'60 g revet ost',
 parmesan:'30 g parmesan',mozzarella:'100 g mozzarella',feta:'75 g feta',mælk:'1 dl mælk',
 paprika:'1 tsk. paprika',basilikum:'½ bundt basilikum',persille:'½ bundt persille',sennep:'1 tsk. sennep',
 karry:'1 tsk. karry',kokosmælk:'2 dl kokosmælk',olie:'1 spsk. olivenolie',smør:'15 g smør',
 salt:'salt efter smag',peber:'peber efter smag',oregano:'1 tsk. oregano',lime:'½ lime',soja:'1 spsk. sojasauce',
 ingefær:'10 g ingefær',vand:'1 dl vand'
}
type Base=keyof typeof bases
type Main=keyof typeof mains
type Veg=keyof typeof veg
type Extra=keyof typeof extras
type Food=Base|Main|Veg|Extra
const defined=<T extends object>(table:T)=>(k:string):k is Extract<keyof T,string>=>Object.hasOwn(table,k)
const isMain=defined(mains),isBase=defined(bases),isVeg=defined(veg),isExtra=defined(extras)
const isFood=(s:string):s is Food=>isMain(s)||isBase(s)||isVeg(s)||isExtra(s)
const aliases:Partial<Record<Food,string>>={
 pølser:'pølse pølsen pølserne poelse poelser grillpølse grillpølser wienerpølser wienerpølse frankfurter frankfurtere cocktailpølser cocktailpølse brunchpølser kålpølser medisterpølse',
 bacon:'bacontern baconstykker baconskiver baconen',kylling:'kyllingefilet kyllingefileter kyllingebryst kyllingebryster kyllingekød',
 oksekød:'oksefars oksehak oksekoed',svinekød:'svinefars grisekød',æg:'aeg æggene',laks:'laksefilet',rejer:'reje',
 kikærter:'kikært',bønner:'bønne',champignoner:'champignon champignons svampe svamp',løg:'loeg løget løgene',
 pasta:'pastaret pastaretter pastaskruer makaroni tagliatelle',spaghetti:'spagetti spaghettien',ris:'basmatiris jasminris',
 kartofler:'kartoffel kartoflerne',nudler:'nudel',tomater:'tomat cherrytomater',gulerødder:'gulerod',ærter:'ært',
 peberfrugt:'peberfrugter',porre:'porrer',squash:'courgette zucchini',kål:'spidskål hvidkål',
 chili:'chilier stærkt stærk stærke spicy krydret',hvidløg:'hvidloeg hvidløgsfed',citron:'citroner syrligt syrlig',
 fløde:'floede madlavningsfløde piskefløde cremet cremede',ost:'cheddar',olie:'olivenolie',soja:'soyasauce sojasauce soya'
}
const names=new Map<string,Food>()
for(const key of [...Object.keys(bases),...Object.keys(mains),...Object.keys(veg),...Object.keys(extras)]){
 if(isFood(key)) for(const word of [key,...(aliases[key]?.split(' ')??[])])names.set(word,key)
}
const pastas:Base[]=['pasta','spaghetti','penne','fusilli','rigatoni']
const meats:Main[]=['bacon','pølser','kylling','oksekød','svinekød','skinke']
const dairy:Food[]=['fløde','ost','parmesan','mozzarella','feta','mælk','smør']
const fish:Main[]=['laks','rejer','tun']
const groups:Record<string,Food[]>={
 pasta:pastas,kød:meats,svin:['pølser','bacon','svinekød','skinke'],gris:['pølser','bacon','svinekød','skinke'],svinekød:['pølser','bacon','svinekød','skinke'],
 mejeri:dairy,laktose:dairy,mælk:dairy,ost:['ost','parmesan','mozzarella','feta'],fisk:fish,skaldyr:['rejer'],
 gluten:[...pastas,'bulgur','couscous','nudler','soja'],stærk:['chili'],grøntsager:Object.keys(veg) as Veg[]
}
const none=(id:string)=>Object.hasOwn(groups,id)?groups[id]:names.has(id)?[names.get(id)!]:[]
const list=(s:string[])=>s.length>1?s.slice(0,-1).join(', ')+' og '+s.at(-1):s.join('')
type Method={key:string,title:string,add:Food[],minutes:number,description:string}
const methods:Method[]=[
 {key:'tomat',title:'i tomatsauce',add:['tomater','basilikum'],minutes:25,description:'Lad tomaterne koge ind til en fyldig sauce, og pluk frisk basilikum over.'},
 {key:'creme',title:'i cremet sennepssauce',add:['fløde','sennep'],minutes:20,description:'Rør en mild sauce af fløde og sennep på panden.'},
 {key:'ristet',title:'med ristede løg og paprika',add:['løg','paprika'],minutes:20,description:'Giv løgene farve, og steg det hele sammen med paprika.'},
 {key:'ovn',title:'med gyldent ostelåg',add:['ost','tomater'],minutes:35,description:'Bag retten under et lag ost, til toppen er gylden og kanterne sprøde.'},
 {key:'citron',title:'med citron og spinat',add:['citron','spinat'],minutes:20,description:'Vend spinaten i til sidst, og giv retten friskhed med citronsaft.'},
 {key:'karry',title:'i kokoskarry',add:['karry','kokosmælk'],minutes:25,description:'Rist karryen, før du lader saucen simre med kokosmælk.'},
 {key:'urte',title:'med hvidløg og persille',add:['hvidløg','persille'],minutes:20,description:'Lad finthakket hvidløg give smag til panden. Slut af med persille.'},
 {key:'ild',title:'med chili og peberfrugt',add:['chili','peberfrugt'],minutes:20,description:'Steg peberfrugten ved god varme, så den stadig har bid. Tilsæt frisk chili.'},
 {key:'enkel',title:'på panden',add:[],minutes:15,description:'Brug en varm pande og vend ingredienserne sammen lige før servering.'}
]
type Plan={foods:Food[],minutes:number,style:Method,people:number,strength:number,garlic:number,acid:number}
export type DishIdea={recipe:Recipe,description:string,style:string}
function prepare(text:string,plan:Plan):DishIdea {
 const {foods,style,minutes,people,strength,garlic,acid}=plan
 const has=(f:Food)=>foods.includes(f)
 const base=foods.find(isBase)
 const proteins=foods.filter(isMain)
 const vegetables=foods.filter(isVeg)
 const onePot=style.key==='tomat'&&base==='pasta'&&foods.includes('vand')
 const subject=base??'panderet'
 const labels=proteins.length?(base?proteins:[...proteins,...vegetables.slice(0,1)]):vegetables.filter(f=>!style.add.includes(f)).slice(0,2)
 const topping=style.title.replace(/^med /,'')
 const duo=base==='pasta'&&proteins.length===2&&has('pølser')&&has('bacon')
 const specials:Record<string,string>={
  tomat:onePot?'One pot-pasta med pølser, bacon og tomat':'Tomatpasta med pølser og sprød bacon',
  creme:'Cremet sennepspasta med pølser og bacon',ristet:'Stegt pasta med pølser, bacon og paprika',
  ovn:'Pastafad med pølser, bacon og gylden ost',citron:'Citronpasta med spinat, pølser og bacon',
  karry:'Karrypasta med pølser, bacon og kokosmælk',urte:'Hvidløgspasta med pølser, bacon og persille',
  ild:'Chilipasta med pølser, bacon og peberfrugt',enkel:'Enkel pastapande med pølser og bacon'
 }
 const title=duo?specials[style.key]:upperFirst((style.key==='ovn'&&base==='pasta'?'pastafad':subject)+
  (labels.length?' med '+list(labels):'')+
  (!base&&style.key==='enkel'?'':style.title.startsWith('med ')?(labels.length?' · ':' med ')+topping:' '+style.title))
 const r=blank(title)
 r.source='Lokalt opskriftsforslag · Køkkenchefen'
 r.sourceText=text
 r.servings=people
 r.minutes=minutes
 r.prep=5
 r.difficulty='Nem'
 r.taste=[has('chili')?'Stærk':'',has('citron')?'Syrlig':'',has('fløde')?'Cremet':''].filter(Boolean).join(', ')
 r.notes='Smag til undervejs. Tiden er et skøn for den valgte fremgangsmåde.'
 for(const f of foods){
  let raw=isBase(f)?bases[f]:isMain(f)?mains[f][0]:isVeg(f)?veg[f]:extras[f]
  if(isMain(f)&&proteins.length>1){
   if(f==='bacon')raw='75 g bacon'
   else if(f==='pølser')raw='150 g pølser'
   else if(proteins.length>1&&f!=='æg')raw=raw.replace(/^\d+ g/, '150 g')
  }
  if(onePot&&f==='vand')raw='3 dl vand'
  if(f==='chili')raw=(strength>=5?'2':strength<=2?'½':'1')+' rød chili'
  if(f==='hvidløg'&&garlic>=4)raw='3 fed hvidløg'
  if(f==='citron'&&acid>=5)raw='1 citron'
  const i=parseIngredient(raw)
  if(i.amount!==null){
   i.amount=round(i.amount*people/2)
   if(people!==2)i.raw=''
  }
  r.ingredients.push(i)
 }
 const step=(text:string)=>r.steps.push({text,photos:[]})
 if(style.key==='ovn')step('Tænd ovnen på 200 °C over- og undervarme. Find et ovnfast fad.')
 const tender=vegetables.filter(f=>!['spinat','ærter','majs','tomater'].includes(f))
 if(tender.length)step('Gør '+list(tender)+' klar, og skær i små, ensartede stykker.')
 if(base&&!onePot){
  if(base==='kartofler')step('Skær kartoflerne i små tern, kog dem møre og hæld vandet fra.')
  else if(base==='couscous')step('Tilbered couscous efter anvisningen på pakken. Løsn kornene med en gaffel.')
  else step('Kog '+base+' efter anvisningen på pakken.'+(pastas.includes(base)||base==='nudler'?' Gem lidt kogevand, og lad resten løbe fra.':''))
 }
 if(has('bacon'))step(mains.bacon[1]+' Læg den sprøde bacon til side.')
 if(has('olie')||has('smør'))step((has('smør')?'Smelt smørret':'Varm olivenolien')+(has('smør')&&has('olie')?' sammen med olivenolien':'')+' på en stor pande.')
 else if(!has('bacon'))step('Varm en stor slip let-pande op ved middelvarme.')
 for(const f of proteins.filter(f=>f!=='bacon'))step(mains[f][1]+' Læg til side.')
 if(tender.length)step('Steg '+list(tender)+' på panden, til de er møre og let gyldne.'+(has('løg')?' Rør jævnligt, så løgene ikke brænder på.':''))
 const aromatics=foods.filter(f=>['chili','hvidløg','ingefær'].includes(f))
 if(aromatics.length)step('Hak '+list(aromatics)+' fint og svits det kort på panden.')
 const spices=foods.filter(f=>['karry','paprika','oregano'].includes(f))
 if(spices.length)step('Rør '+list(spices)+' i på lav varme i et halvt minut, så krydderierne dufter.')
 if(has('tomater'))step('Skær tomaterne i tern og kom dem på panden. Lad dem koge ind i 5–7 minutter. Tryk dem let med en ske.')
 if(onePot)step('Kom den tørre pasta og vandet på panden med tomaterne. Læg låg på og lad det simre i den tid, der står på pakken. Rør ofte og tilsæt lidt mere vand, hvis pastaen koger tør.')
 const sauce=foods.filter(f=>!onePot||f!=='vand').filter(f=>['fløde','kokosmælk','mælk','sennep','soja','vand'].includes(f))
 if(sauce.length)step('Rør '+list(sauce)+' i og lad det simre ved svag varme i 2–3 minutter.')
 const soft=vegetables.filter(f=>['spinat','ærter','majs'].includes(f))
 if(soft.length)step('Vend '+list(soft)+' i og varm det hele godt igennem.')
 const mix=[...(base&&!onePot?[base]:[]),...proteins.filter(f=>f!=='bacon')]
 if(mix.length)step('Kom '+list(mix)+' på panden, og '+(style.key==='ristet'?'steg videre i et par minutter under omrøring.':'vend det hele sammen.')+
  (!onePot&&base&&pastas.includes(base)&&style.key!=='ristet'?' Justér konsistensen med lidt kogevand, hvis det er nødvendigt.':''))
 const seasoning=foods.filter(f=>f==='salt'||f==='peber')
 if(seasoning.length)step('Smag til med '+list(seasoning)+'.')
 const cheese=foods.filter(f=>['ost','parmesan','mozzarella','feta'].includes(f))
 if(style.key==='ovn')step('Fordel retten i fadet og drys '+list(cheese)+' over. Bag i 12–15 minutter, til osten er gylden.')
 else if(cheese.length)step('Fordel '+list(cheese)+' i små stykker over den varme ret.')
 const citrus=foods.filter(f=>f==='citron'||f==='lime')
 if(citrus.length)step('Smag til med friskpresset saft fra '+list(citrus)+' lige inden servering.')
 const herbs=foods.filter(f=>f==='persille'||f==='basilikum')
 if(herbs.length)step('Skyl og hak '+list(herbs)+' groft og drys det over ved servering.')
 if(has('bacon'))step('Fordel den sprøde bacon over retten lige før servering.')
 r.tags=suggestTags(r)
 return {recipe:r,description:onePot?'Lad pastaen suge tomatsaucen til sig direkte på panden. Top med frisk basilikum.':style.description,style:style.key}
}
// Build a small pool once per query. Paging never regenerates the same dish with a new id.
export function dishIdeas(text:string,prefs:Preferences={},terms=dishTerms(text),stock:Stock[]=[]){
 const blocked=new Set<Food>(),unknown:string[]=[],groupsWanted:Food[][]=[]
 const ideas:DishIdea[]=[]
 let people=2,limit=Infinity,max=Infinity,oven=false,mild=false,noOven=false,onePot=false
 const stop=(message:string)=>({ideas,unknown,message})
 const avoid=(items:Food[])=>items.forEach(f=>blocked.add(f))
 const profile=new Map(Object.entries(prefs).map(([name,value])=>[lower(name),value]))
 const level=(key:string)=>profile.get(key)??3
 const strength=level('styrke'),garlic=level('hvidløg'),acid=level('syre')
 const pantry=terms.includes('Kun fra lager')
 const only=!pantry&&/(?:^|\s)(?:kun|udelukkende)\s+(?!\d+\s*(?:min|ingredienser|råvarer))/i.test(text)
 const warnings:string[]=[]
 const termList=terms.map(lower)
 for(const t of termList){
  if(t==='kun fra lager')continue
  if(/^til \d+ person/.test(t)){people=Number(t.split(' ')[1]);continue}
  if(/^(højst|under) \d+ min/.test(t)){limit=Math.min(limit,Number(t.split(' ')[1])-(t.startsWith('under')?1:0));continue}
  if(/^højst \d+ ingredienser/.test(t)){max=Number(t.split(' ')[1]);continue}
  if(/^hurtig(t|e)?$/.test(t)){limit=Math.min(limit,30);continue}
  if(/^nem(t|me)?$|^(?:aftensmad|middagsmad|middag|kun|udelukkende)$/.test(t))continue
  if(/^mild(t|e)?$/.test(t)){mild=true;avoid(['chili','karry']);continue}
  if(/^ovn(en|bagt|ret)?$/.test(t)){oven=true;continue}
  if(t==='uden ovn'||t==='uden ovnen'){noOven=true;continue}
  if(t==='onepot'){onePot=true;continue}
  if(/^(vegetar|vegan|kødfri)/.test(t)){avoid([...meats,...fish]);if(t.startsWith('vegan'))avoid([...dairy,'æg']);continue}
  if(/^(?:mælk|laktose|mejeri)fri/.test(t)){avoid(dairy);continue}
  if(/^glutenfri/.test(t)){avoid(groups.gluten);continue}
  if(t.startsWith('uden ')){
   const raw=t.slice(5)
   const disallowed=none(raw)
   if(disallowed.length)avoid(disallowed)
   else if(/^[\p{L}]+$/u.test(raw))warnings.push(raw)
   else return stop('Skriv én råvare efter »uden«, så jeg kan tage højde for fravalget.')
   continue
  }
  const options=t.split(' eller ').map(word=>names.get(word)).filter((f):f is Food=>!!f)
  if(options.length)groupsWanted.push(options)
  else unknown.push(t)
 }
 if(pantry&&unknown.length)return stop('Prøv en bestemt råvare fra dit lager, fx pasta eller gulerødder.')
 if(unknown.includes('airfryer'))return stop('Jeg kan kun finde opskrifter til airfryer i din egen kogebog.')
 if(unknown.some(t=>/fri|allerg|intoleran|favorit|^egne$|^eksempler$/.test(t)))return stop('Jeg kan kun søge i kogebogen med det ønske. Tjek selv varedeklarationer og ingredienser.')
 if(!pantry&&!groupsWanted.length&&!oven&&!onePot&&!termList.some(t=>/^(?:aftensmad|middag|hurtig|nem|vegetar|vegan)/.test(t)))return stop('Skriv en råvare eller en type ret, fx »kylling og ris«.')
 let choices:Food[][]=[[]]
 for(const group of groupsWanted){
  const valid=group.filter(f=>!blocked.has(f))
  if(!valid.length)return stop('Et af dine ønsker er også fravalgt. Ret søgningen for at få nye forslag.')
  choices=choices.flatMap(items=>valid.map(f=>[...new Set([...items,f])])).slice(0,6)
 }
 const check=pantry?pantryCheck(stock):undefined
 const priority=new Set<Food>()
 const available=new Set<Food>()
 if(pantry){
  // A name only nominates a candidate. The same allocation as the shopping
  // list below still has to verify exact food, unit, quantity and servings.
  for(const s of stock){
   if(!s.confirmed||!s.amount||s.amount<=0||!s.unit.trim())continue
   const f=names.get(lower(s.name))??names.get(foodKey(s.name))
   if(f&&!blocked.has(f)){available.add(f);if(s.first)priority.add(f)}
  }
  const shelf=[...available].sort((a,b)=>Number(priority.has(b))-Number(priority.has(a)))
  const starch=shelf.filter(isBase)
  const filling=shelf.filter(f=>isMain(f)||isVeg(f))
  const pairs:Food[][]=[]
  for(const items of choices){
   if(items.length)pairs.push(items)
   if(items.length){
    if(!items.some(isBase))for(const base of starch)pairs.push([base,...items])
    for(const food of filling)if(!items.includes(food))pairs.push([...items,food])
   }else{
    for(const base of starch){
     pairs.push([base])
     for(const food of filling)pairs.push([base,food])
    }
    for(const protein of filling.filter(isMain))for(const v of filling.filter(isVeg))pairs.push([protein,v])
   }
  }
  choices=pairs.slice(0,120)
 }
 const plans:{plan:Plan,score:number}[]=[]
 const unique=new Set<string>()
 for(const items of choices){
  const starches=items.filter(isBase)
  const explicit=starches.find(f=>f!=='pasta')??starches[0]
  if(starches.some(f=>f!==explicit&&!(f==='pasta'&&explicit&&pastas.includes(explicit))))continue
  const proteins=items.filter(isMain)
  if(proteins.length>3||items.length>15)continue
  for(const style of methods){
   if((oven&&style.key!=='ovn')||(noOven&&style.key==='ovn'))continue
   const prefer:Record<string,Base>={karry:'ris',ild:'nudler',ovn:'kartofler',ristet:'ris',urte:'bulgur',citron:'quinoa'}
   const base=explicit??(only||pantry?undefined:([prefer[style.key]??'pasta','pasta','ris','kartofler','quinoa'] as Base[]).find(f=>!blocked.has(f)))
   const required:Food[]=[...(base?[base]:[]),...items.filter(f=>!isBase(f))]
   const minimum=base==='kartofler'?25:proteins.some(f=>['kylling','oksekød','svinekød','laks'].includes(f))||proteins.length>1?20:15
   if(mild&&style.key==='creme')continue
   if(style.add.some(f=>blocked.has(f)||only&&!required.includes(f)||pantry&&!available.has(f)))continue
   if(style.key==='enkel'&&required.length<2)continue
   if(pantry&&!explicit&&(!proteins.length||!items.some(isVeg)))continue
   const minutes=Math.max(minimum,style.minutes)+(style.key==='ovn'&&minimum>20?5:0)
   if(minutes>limit)continue
   const foods=[...new Set([...required,...style.add])]
   if(foods.length>max)continue
   const optional=(f:Food)=>{if(!only&&!pantry&&!foods.includes(f)&&foods.length<max&&!blocked.has(f))foods.push(f)}
   if(style.key==='tomat'&&base==='pasta'){
    if(pantry&&onePot&&available.has('vand')&&!foods.includes('vand')&&foods.length<max)foods.push('vand')
    else optional('vand')
   }
   if(onePot&&(style.key!=='tomat'||base!=='pasta'||!foods.includes('vand')))continue
   if(strength>3&&!mild)optional('chili')
   if(garlic>3)optional('hvidløg')
   if(acid>3)optional('citron')
   if(!foods.includes('bacon')&&!foods.includes('smør'))optional('olie')
   if(!foods.includes('bacon'))optional('salt')
   if(!foods.length||!foods.some(f=>!isExtra(f)))continue
   const key=foods.slice().sort().join('|')
   if(unique.has(key))continue
   unique.add(key)
   const preferred=style.add.filter(f=>required.includes(f)).length
   const score=foods.filter(f=>priority.has(f)).length*12+preferred*4+Number(level('konsistens')>3&&style.key==='creme')*3+Number(strength>3&&style.key==='ild')*2+
    Number(garlic>3&&style.key==='urte')+Number(acid>3&&style.key==='citron')-Number(style.key==='enkel')*5
   plans.push({plan:{foods,style,minutes,people,strength,garlic,acid},score})
  }
 }
 // Take one option from each branch before cycling through the next styles.
 const alternatives=groupsWanted.find(group=>group.length>1)
 const offered=new Set<Food>()
 if(alternatives){
  for(const item of plans.slice().sort((a,b)=>b.score-a.score)){
   const food=alternatives.find(f=>item.plan.foods.includes(f))
   if(food&&!offered.has(food)){
    offered.add(food)
    item.score+=100
   }
  }
 }
 for(const {plan} of plans.sort((a,b)=>b.score-a.score)){
  const candidate=prepare(text,plan),r=candidate.recipe
  if(check&&!check(r))continue
  if(warnings.some(w=>lower([r.title,...r.ingredients.map(i=>i.name),...r.steps.map(s=>s.text)].join(' ')).includes(w)))continue
  if(ideas.some(x=>x.recipe.title===r.title))continue
  ideas.push(candidate)
  if(ideas.length===9)break
 }
 return {ideas,unknown,message:ideas.length?'':pantry?'Ingen retter er fuldt dækket af dit bekræftede lager. Tjek mængderne, eller søg igen med færre krav.':'Jeg kan ikke lave et nyt forslag, der opfylder alle krav. Prøv at ændre råvarerne eller tidsgrænsen.'}
}
