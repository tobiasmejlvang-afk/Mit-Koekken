import type { Recipe,Ingredient,Preferences } from '../types.ts'
import { blank,uid } from '../types.ts'
import { parseIngredient,findMinutes,findServings,numberValue } from './parse.ts'
import { suggestTags } from './search.ts'
import { baseUnit,foodKey,lower,upperFirst,round } from './units.ts'

function change(i:Ingredient,command:string):Ingredient {
  if(i.amount===null || i.fixed) return i
  const name=foodKey(i.name)
  // Match whole ingredients, including plural forms, so "hvidløg" does
  // not affect "løg" and "peberfrugt" does not also affect "peber".
  const words=(command.match(/[\p{L}]+/gu)??[]).map(foodKey)
  const tail=name.split(' ').at(-1)
  const match=name!=='' && (words.includes(name) || !!tail && words.includes(tail) ||
    (words.includes('chili') && name.includes('chili')) ||
    (words.includes('fløde') && name==='piskefløde'))
  if(!match) return i
  let factor:number|undefined
  const pct=command.match(/(\d+(?:[.,]\d+)?)\s*(?:%|procent)/)
  if(/tredobbelt|tredobl|tre gange|3\s*x\b/.test(command)) factor=3
  else if(/dobbelt|fordobl|to gange|2\s*x\b/.test(command)) factor=2
  else if(/halv|halvér|halver/.test(command)) factor=.5
  else if(pct && /mere|mindre|ekstra|færre/.test(command)) factor=1+(/mindre|færre/.test(command)?-1:1)*((numberValue(pct[1])??0)/100)
  else if(/lidt mindre|lidt færre/.test(command)) factor=5/6
  else if(/lidt mere|lidt flere/.test(command)) factor=7/6
  else if(/mindre|færre|reduc[eé]r/.test(command)) factor=.75
  else if(/mere|flere|ekstra|øg\b/.test(command)) factor=1.25
  if(factor!==undefined) {
    if(factor<=0 || factor>10) return i
    return {...i,amount:round(i.amount*factor),...(i.max!==undefined?{max:round(i.max*factor)}:{})}
  }
  const exact=command.match(/(?:^|\s)(\d+(?:[.,]\d+)?[½¼¾]?|[½¼¾])\s*(kg|dl|ml|l|g|tsk\.?|spsk\.?|fed|stk\.?)?(?=\s|$)/)
  if(exact) {
    const number=numberValue(exact[1])
    const [target,k]=baseUnit(exact[2]||i.unit),[src,n]=baseUnit(i.unit)
    if(number!==null && number>0 && src===target) return {...i,amount:round(number*k/n),max:undefined}
  }
  return i
}
/** The UI previews the changed quantities. No original field is mutated. */
export function adjust(r:Recipe,text:string):Recipe {
  const commands=lower(text).split(/\s+og\s+|[,;](?!\d)|\s+men\s+|\n/)
  const result={...r,id:uid(),title:r.title.replace(/\s*·\s*Min version$/,'')+' · Min version',
    originalId:r.originalId||r.id,archived:false,demo:false,updated:Date.now(),
    ingredients:r.ingredients.map(i=>commands.reduce(change,i))}
  return result
}

type Template=[string,RegExp,string]
const protein:Template[]=[
  ['kylling',/kylling/,'250 g kyllingebryst'],
  ['laks',/laks/,'250 g laks'],
  ['rejer',/reje/,'200 g kogte rejer'],
  ['tofu',/tofu/,'200 g fast tofu'],
  ['kikærter',/kikært/,'240 g kikærter på dåse, drænet'],
  ['bønner',/bønn/,'240 g sorte bønner på dåse, drænet'],
  ['hakket oksekød',/okse|oksefars/,'250 g hakket oksekød'],
  ['æg',/(^|\s)æg(\s|$)/,'3 æg']
]
const greens:Template[]=[
  ['champignoner',/svamp|champignon/,'200 g champignoner'],
  ['spinat',/spinat/,'100 g spinat'],
  ['broccoli',/broccoli/,'200 g broccoli'],
  ['peberfrugt',/peberfrugt/,'1 peberfrugt'],
  ['tomater',/tomat/,'200 g tomater'],
  ['squash',/squash|courgette/,'1 squash'],
  ['løg',/(?:^|\s)løg/,'1 løg'],
  ['porre',/porre/,'1 porre'],
  ['gulerødder',/guler[oø]/,'2 gulerødder'],
  ['ærter',/(^|\s)ært/,'150 g ærter'],
  ['blomkål',/blomkål/,'200 g blomkål']
]
const carbs:Template[]=[
  ['pasta',/pasta|penne|rigatoni|spaghetti|fusilli/,'200 g pasta'],
  ['ris',/(?:^|\s)(?:jasmin|basmati)?ris\b/,'150 g ris'],
  ['nudler',/nudl/,'180 g nudler'],
  ['bulgur',/bulgur/,'150 g bulgur'],
  ['kartofler',/kartof/,'400 g kartofler']
]
function phrase(words:string[]) {
  return words.length>1 ? words.slice(0,-1).join(', ')+' og '+words.at(-1) : words.join('')
}
/** A transparent local composition rule, never described as model output. */
export function idea(text:string,prefs:Preferences):Recipe {
  const query=lower(text.replace(/[,.!;?]/g,' '))
  const parts=query.split(/\s+uden\s+/)
  const not=parts.slice(1).join(' ')
  const want=(re:RegExp)=>re.test(parts[0]) && !re.test(not)
  const level=(key:string)=>Object.entries(prefs).find(([name])=>lower(name)===key)?.[1]??3
  const recipe=blank()
  const people=findServings(query)??2
  const limit=findMinutes(query)
  const base=carbs.find(([,re])=>want(re)) || carbs.find(([,re])=>!re.test(not) && !(re.test('pasta') && /glutenfri/.test(query)))
  const main=protein.find(([,re])=>want(re))
  const veg=greens.filter(([,re])=>want(re)).slice(0,4)
  if(!veg.length && !main) {
    const fallback=greens.find(([,re])=>!re.test(not))
    if(fallback) veg.push(fallback)
  }
  const hot=want(/chili|stærk|krydret|spicy/) || (level('styrke')>3 && !/chili|stærk/.test(not) && !/mild/.test(query))
  const garlic=want(/hvidløg/) || (level('hvidløg')>3 && !/hvidløg/.test(not))
  const acid=want(/citron|syrlig/) || (level('syre')>3 && !/citron/.test(not))
  const cream=(want(/fløde|cremet/) || level('konsistens')>3&&!/let ret|let sauce|let mad/.test(query)) && !/vegansk|mælkefri|laktosefri/.test(query) && !/fløde|mejeri|mælk/.test(not)
  const topping=want(/parmesan|ost/) && !/vegansk|mælkefri/.test(query) && !/ost/.test(not)
  const olive=!/olie/.test(not)
  const salt=!/salt/.test(not)
  const labels=[main?.[0],...veg.slice(0,2).map(([name])=>name),hot?'chili':null].filter(Boolean) as string[]
  recipe.title=upperFirst((cream?'cremet ':'')+(base?.[0]??'panderet')+(labels.length?' med '+phrase(labels):''))
  recipe.source='Lokalt opskriftsforslag · Køkkenchefen'
  recipe.sourceText=text
  recipe.servings=people
  const minimum=base?.[0]==='kartofler'?25:main?.[0]==='kylling'?20:15
  recipe.minutes=Math.max(minimum,limit??(veg.length>2 ? 25 : 20))
  recipe.prep=5
  recipe.difficulty='Nem'
  recipe.notes='Lokalt forslag ud fra din idé »'+text.trim()+'«. Gennemgå råvarer, mængder og tid før brug.'+
    (limit && limit<minimum ? ' Jeg har sat mere tid af til tilberedningen end ønsket.' : '')
  recipe.taste=[hot?'Stærk':'',acid?'Syrlig':'',cream?'Cremet':''].filter(Boolean).join(', ')
  const add=(line:string)=>{
    const i=parseIngredient(line)
    recipe.ingredients.push({...i,amount:i.amount===null?null:round(i.amount*people/2)})
  }
  if(base) add(base[2])
  if(main) add(main[2])
  for(const [, ,line] of veg) add(line)
  if(hot) add((level('styrke')>=5?'2':level('styrke')<=2?'½':'1')+' rød chili')
  if(garlic) add((level('hvidløg')>=4?'3':'1')+' fed hvidløg')
  if(olive) add('1 spsk. olivenolie')
  if(cream) add('1½ dl fløde')
  if(acid) add(level('syre')>=5?'1 citron':'½ citron')
  if(topping) add('30 g parmesan')
  if(salt) add('salt efter smag')
  const step=(text:string)=>recipe.steps.push({text,photos:[]})
  if(base) step(base[0]==='kartofler' ? 'Skær kartoflerne i små tern og kog dem møre. Hæld vandet fra.' : 'Kog '+base[0]+' efter anvisningen på pakken. Gem lidt af kogevandet, før du hælder resten fra.')
  const aromatics=phrase([hot?'chili':'',garlic?'hvidløg':''].filter(Boolean))
  if(veg.length || aromatics) step([veg.length?'Skyl og skær '+phrase(veg.map(([n])=>n))+' i små stykker.':'',aromatics?'Hak '+aromatics+' fint.':''].filter(Boolean).join(' '))
  const pan=olive?'Varm olivenolien på en stor pande. ':'Varm en slip let-pande op. '
  if(main) {
    const food=main[0]
    const instructions=food==='æg'?'Pisk æggene og steg dem under omrøring, til æggemassen er fast.':
      food==='kikærter'||food==='bønner'?'Skyl og afdryp '+food+'. Rist dem på panden, til de er gennemvarme.':
      food==='hakket oksekød'?'Brun kødet under omrøring, til det er helt gennemstegt.':
      food==='rejer'?'Varm de kogte rejer kort igennem.':
      'Skær '+(food==='kylling'?'kyllingebrystet':food==='laks'?'laksen':'tofuen')+' i små tern og steg dem, til de er helt gennemstegte.'
    step(pan+instructions+' Læg til side.')
  }
  if(veg.length || aromatics) step((main?'':pan)+[veg.length?'Steg grøntsagerne, til de er møre med lidt bid.':'',aromatics?'Svits '+aromatics+' kort ved middel varme.':''].filter(Boolean).join(' '))
  if(cream) step('Tilsæt fløden og lad den simre let, til den tykner en smule.')
  const finish=[salt?'salt':'',acid?'frisk citronsaft':''].filter(Boolean)
  step('Vend det hele sammen på panden.'+(base && base[0]!=='kartofler'?' Brug lidt kogevand, hvis retten virker tør.':'')+(finish.length?' Smag til med '+phrase(finish)+'.':'')+(topping?' Riv parmesan over.':'')+' Servér straks.')
  recipe.tags=suggestTags(recipe)
  return recipe
}

