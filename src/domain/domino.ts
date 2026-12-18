import type { Recipe,Stock,Meal,Need } from '../types.ts'
import { uid } from '../types.ts'
import { allocate,firstMatch,inventory,needs,requirements,useStock } from './kitchen.ts'
import { fmt,upperFirst,round,foodKey } from './units.ts'

export const priorities=['Mindre madspild','Færre indkøb','Kortere tilberedningstid','Mere variation','Mine favoritter']
const open=(row:Need)=>row.amount===null||row.amount>0
type Shelf=ReturnType<typeof inventory>
// Predicted remainders from buying known packs. Used only in scoring.
type Planned=Map<string,{spare:number,size:number}>
function score(r:Recipe,stock:Shelf,rows:Need[],priority:string,planned?:Planned) {
  let count=0,covered=0,marked=0,extraPacks=0
  for(const row of rows) {
    if(row.total===null){count++;continue}
    const spare=planned?.get(row.key)
    const missing=Math.max(0,round((row.amount??0)-(spare?.spare??0)))
    if(missing>0) {
      count++
      const pack=spare?.size||row.pack
      if(pack)extraPacks+=Math.max(0,Math.ceil(missing/pack)-1)
    }
    if(!row.total)continue
    // A tablespoon is not enough to give a full match for a litre.
    covered+=(row.total-missing)/row.total
    if(!row.used)continue
    let urgent=0
    for(const s of stock.get(foodKey(row.name))??[])if(s.first&&s.unit===row.unit&&s.amount)urgent+=s.amount
    if(urgent)marked+=.5+.5*Math.min(row.used,urgent)/urgent
  }
  const fast=-(r.minutes??180)
  return -count*3 + covered*2 + marked*5 + fast/100 + Number(r.favorite) +
    (priority===priorities[0]?marked*15:
     priority===priorities[1]?-count*45-extraPacks*4:
     priority===priorities[2]?fast*8:
     priority===priorities[4]?Number(r.favorite)*60:0)
}
export function rank(r:Recipe,stock:Stock[],priority:string):number {
  const index=inventory(stock)
  return score(r,index,allocate(recipeRows(r),index),priority)
}
function recipeRows(r:Recipe,servings=r.servings||1) {
  return requirements([r],[{id:r.id,recipeId:r.id,date:'',servings}])
}
export function stockMatches(recipes:Recipe[],stock:Stock[],priority:string) {
  const index=inventory(stock)
  return recipes.filter(r=>!r.archived).map(r=>{
    const all=allocate(recipeRows(r),index),missing=all.filter(open)
    return {r,all,first:firstMatch(r,index),missing,score:score(r,index,all,priority)}
  }).sort((a,b)=>Number(!!a.r.demo)-Number(!!b.r.demo) || Number(!a.all.length)-Number(!b.all.length) || b.score-a.score || a.missing.length-b.missing.length)
}

/** The virtual stock is independent of the pantry. Locked meals reserve
 * inventory first. Greedy choice then rewards sharing within this week. */
export function domino(recipes:Recipe[],stock:Stock[],meals:Meal[],dates:string[],priority:string):Meal[] {
  const week=meals.filter(m=>dates.includes(m.date))
  const fixed=week.filter(m=>m.locked || m.done)
  const output=[...fixed]
  let remaining=stock
  const planned:Planned=new Map()
  const cache=new Map<string,Need[]>()
  const counts=new Map<string,number>(), shared=new Set<string>(), tags=new Set<string>()
  const reserve=(r:Recipe,rows:Need[])=>{
    remaining=useStock(rows,remaining)
    for(const row of rows) {
      if(row.amount===null)continue
      shared.add(row.key)
      const prior=planned.get(row.key)
      const size=prior?.size||row.pack
      if(!size||!row.amount)continue
      const need=round(row.amount-(prior?.spare??0))
      const packs=Math.max(0,Math.ceil(need/size))
      planned.set(row.key,{size,spare:round(packs*size-need)})
    }
    for(const category of r.tags) tags.add(category)
    counts.set(r.id,(counts.get(r.id)??0)+1)
  }
  for(const meal of fixed) {
    const r=recipes.find(r=>r.id===meal.recipeId)
    if(r) reserve(r,needs([r],[meal],remaining))
  }
  const options=recipes.filter(r=>!r.archived && r.servings && r.ingredients.some(i=>i.name.trim()))
  const choices=options.some(r=>!r.demo)?options.filter(r=>!r.demo):options
  let previous=''
  for(const date of [...new Set(dates)].sort()) {
    const pinned=fixed.find(m=>m.date===date)
    if(pinned) {previous=pinned.recipeId;continue}
    const existing=week.find(m=>m.date===date)
    let best:{meal:Meal,recipe:Recipe,score:number,rows:Need[]}|undefined
    const id=existing?.id||uid()
    const index=inventory(remaining)
    for(const recipe of choices) {
      const meal={id,date,servings:existing?.servings||recipe.servings!,recipeId:recipe.id}
      const key=recipe.id+'|'+meal.servings
      let raw=cache.get(key)
      if(!raw){raw=recipeRows(recipe,meal.servings);cache.set(key,raw)}
      const rows=allocate(raw,index)
      const overlap=rows.filter(n=>shared.has(n.key) && n.amount!==null).length
      const repeats=counts.get(recipe.id)||0
      const variety=recipe.tags.filter(t=>!tags.has(t)).length
      const value=score(recipe,index,rows,priority,planned)
        +overlap*(priority===priorities[3]?-2:5)
        +variety*(priority===priorities[3]?5:0.1)
        -repeats*(priority===priorities[3]?100:25)
        -(previous===recipe.id?65:0)
      if(!best || best.score<value) best={recipe,meal,score:value,rows}
    }
    if(!best) continue
    output.push(best.meal)
    previous=best.recipe.id
    reserve(best.recipe,best.rows)
  }
  return output.sort((a,b)=>a.date.localeCompare(b.date))
}

const day=new Intl.DateTimeFormat('da-DK',{weekday:'long'})
export function share(recipes:Recipe[],meals:Meal[],stock:Stock[]):string[] {
  return sharedDetails(recipes,meals,stock).map(x=>x.text)
}
export function sharedDetails(recipes:Recipe[],meals:Meal[],stock:Stock[]) {
  const dates=new Map(meals.map(m=>[m.id,m.date]))
  return needs(recipes,[...meals].sort((a,b)=>a.date.localeCompare(b.date)),stock)
    .filter(n=>n.sources.length>=2 && n.total!==null)
    .sort((a,b)=>Number(!!b.pack)-Number(!!a.pack)||b.sources.length-a.sources.length)
    .map(n=>{
      const breakdown=n.sources.map(s=>{
        const date=new Date((dates.get(s.id)??'')+'T12:00:00')
        const who=Number.isFinite(date.valueOf())?day.format(date):s.title
        return fmt(s.amount,n.unit)+' '+who
      })
      const last=breakdown.pop()
      let text=upperFirst(n.name)+' · '+breakdown.join(', ')+' og '+last+'.'
      const basket=foodKey(n.name)==='champignon' && n.unit==='g'
      const pack=n.pack || (basket?250:0)
      text+=' I alt '+fmt(n.total,n.unit)+'.'
      if(n.used) text+=' Heraf '+fmt(n.used,n.unit)+' på lager.'
      if(n.amount && n.amount>0) text+=' Mangler '+fmt(n.amount,n.unit)+'.'
      if(pack && n.total!==null) {
        const toCover=n.amount || n.total
        const needed=Math.ceil(toCover/pack)
        const extra=round(needed*pack-toCover)
        const type=basket ? (needed===1?'bakke':'bakker') : (needed===1?'pakke':'pakker')
        if(n.amount) {
          text+=' Med '+needed+' '+type+' à '+fmt(pack,n.unit)+(extra?' får du '+fmt(extra,n.unit)+' tilovers.':' går det lige op.')
        } else {
          text+=' Ugens forbrug svarer til '+needed+' '+type+' à '+fmt(pack,n.unit)+(extra?', hvoraf '+fmt(extra,n.unit)+' ikke skal bruges.':' uden rester.')
        }
        if(!n.pack) text+=' Størrelsen er et forslag.'
      }
      return {text,row:n}
    })
}
