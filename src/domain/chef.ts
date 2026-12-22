import type { Recipe,Ingredient,Preferences } from '../types.ts'
import { blank,uid } from '../types.ts'
import { numberValue } from './parse.ts'
import { dishIdeas } from './dishIdeas.ts'
import { baseUnit,foodKey,lower,round } from './units.ts'

function change(i:Ingredient,command:string):Ingredient {
  if(i.amount===null || i.fixed||/(?:^|\s)(?:ikke|uændret|behold)(?=\s|$)/.test(command)) return i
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
  else if(/(?:^|\s)(?:halv(?:t|e|delen)?|halvér|halver)(?=\s|$)/.test(command)) factor=.5
  else if(pct && /mere|mindre|ekstra|færre/.test(command)) factor=1+(/mindre|færre/.test(command)?-1:1)*((numberValue(pct[1])??0)/100)
  else if(/lidt mindre|lidt færre/.test(command)) factor=5/6
  else if(/lidt mere|lidt flere/.test(command)) factor=7/6
  else if(/mindre|færre|reduc[eé]r/.test(command)) factor=.75
  else if(/(?:^|\s)(?:mere|flere|ekstra|øg|forøg)(?=\s|$)/.test(command)) factor=1.25
  if(factor!==undefined) {
    if(factor<=0 || factor>10) return i
    return {...i,amount:round(i.amount*factor),...(i.max!==undefined?{max:round(i.max*factor)}:{})}
  }
  const exact=command.match(/(?:^|\s)((?:\d+\s+)?\d+\/\d+|\d+(?:[.,]\d+)?\s*[½¼¾]?|[½¼¾]|halvanden|halvandet)\s*(kg|dl|ml|l|g|tsk\.?|spsk\.?|fed|stk\.?)?(?=\s|[.!?]$|$)/)
  if(exact) {
    const number=numberValue(exact[1])
    const [target,k]=baseUnit(exact[2]||i.unit),[src,n]=baseUnit(i.unit)
    if(number!==null && number>0 && src===target) return {...i,amount:round(number*k/n),max:undefined}
  }
  return i
}
/** The UI previews the changed quantities. No original field is mutated. */
export function adjust(r:Recipe,text:string):Recipe {
  const commands=text.split(/\r?\n/).flatMap(line=>lower(line).split(/\s+og\s+|[,;](?!\d)|\s+men\s+/))
  const result={...r,id:uid(),title:r.title.replace(/\s*·\s*Min version$/,'')+' · Min version',
    originalId:r.originalId||r.id,archived:false,demo:false,updated:Date.now(),
    ingredients:r.ingredients.map(i=>commands.reduce(change,i))}
  return result
}

// Single-result callers use the same rules as the interactive suggestions.
export function idea(text:string,prefs:Preferences):Recipe {
  const {ideas,message}=dishIdeas(text,prefs)
  return ideas[0]?.recipe??{...blank(),sourceText:text,notes:message}
}

