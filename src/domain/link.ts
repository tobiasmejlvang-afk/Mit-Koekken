import {blank,type Recipe} from '../types.ts'
import {parseIngredient} from './parse.ts'
export type DocumentFields={title:string,ingredients:string[],steps:string[],servings:number|null,amount:string,minutes:number|null,prep:number|null}
export function normalizeLink(input:string,web:boolean) {
 const text=input.trim()
 let value=(text.match(/https?:\/\/[^\s<>"”]+/i)?.[0]||text).replace(/[.,;)»]+$/,'')
 if(!value.includes('://'))value='https://'+value
 let url
 try{url=new URL(value)}catch{throw Error('Indsæt et direkte link til en opskrift.')}
 if(!/^https?:$/.test(url.protocol)||!url.hostname.includes('.')||url.username||url.password||url.port||url.href.length>4096)throw Error('Brug et offentligt link uden login til én opskrift.')
 if(web){url.search='';url.protocol='https:'}
 else for(const key of [...url.searchParams.keys()])if(/^(?:utm_|fbclid|gclid|msclkid)/i.test(key))url.searchParams.delete(key)
 url.hash=''
 return url.href
}
export function fromLink(titleData:DocumentFields,source:string,sourceText:string){
 const x=titleData
 if(!x||!x.title?.trim()||!x.ingredients?.length||!x.steps?.length)throw Error('Siden mangler ingredienser eller fremgangsmåde. Prøv at indsætte teksten.')
 const recipe=blank(x.title)
 let group=''
 for(const raw of x.ingredients){
   if(raw.endsWith(':')&&raw.length<=80){group=raw.slice(0,-1).trim();continue}
   const item=parseIngredient(raw)
   recipe.ingredients.push({...item,group,raw,...(!item.name?{name:raw,amount:null,unit:'',uncertain:true}:{})})
 }
 if(!recipe.ingredients.length)throw Error('Jeg fandt ingen råvarer i opskriften.')
 recipe.steps=x.steps.map(text=>({text,photos:[]}))
 return {...recipe,minutes:x.minutes,prep:x.prep,servings:x.servings,source,sourceText,
   notes:!x.servings&&x.amount?'Opskriften giver '+x.amount:''}
}
export function sameRecipe(list:Recipe[],r:Recipe){
 const title=(s:string)=>s.toLocaleLowerCase('da-DK').trim().replace(/\s+/g,' ')
 const url=(s:string)=>s.replace(/^https?:\/\/(www\.)?/i,'').replace(/\/$/,'')
 return list.find(x=>url(x.source)===url(r.source))||list.find(x=>title(x.title)===title(r.title))
}
