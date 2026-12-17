import type { Recipe,Stock,Meal,Need } from '../types.ts'
import { uid } from '../types.ts'
import { firstMatch,forRecipe,needs,useStock } from './kitchen.ts'
import { fmt,upperFirst,round,foodKey } from './units.ts'

export const priorities=['Mindre madspild','Færre indkøb','Kortere tilberedningstid','Mere variation','Mine favoritter']
const open=(row:Need)=>row.amount===null||row.amount>0
function score(r:Recipe,stock:Stock[],rows:Need[],priority:string) {
  const count=rows.filter(open).length
  const usable=rows.filter(n=>n.used>0).length
  const marked=firstMatch(r,stock).length
  const fast=-(r.minutes??180)
  return -count*3 + usable*2 + marked*5 + fast/100 + Number(r.favorite) +
    (priority===priorities[0]?marked*15:
     priority===priorities[1]?-count*45:
     priority===priorities[2]?fast*8:
     priority===priorities[4]?Number(r.favorite)*60:0)
}
export function rank(r:Recipe,stock:Stock[],priority:string):number {
  return score(r,stock,forRecipe(r,stock),priority)
}

/** The virtual stock is independent of the pantry. Locked meals reserve
 * inventory first. Greedy choice then rewards sharing within this week. */
export function domino(recipes:Recipe[],stock:Stock[],meals:Meal[],dates:string[],priority:string):Meal[] {
  const week=meals.filter(m=>dates.includes(m.date))
  const fixed=week.filter(m=>m.locked || m.done)
  const output=[...fixed]
  let remaining=stock
  const counts=new Map<string,number>(), shared=new Set<string>(), tags=new Set<string>()
  const reserve=(r:Recipe,rows:Need[])=>{
    remaining=useStock(rows,remaining)
    for(const row of rows) if(row.amount!==null) shared.add(row.key)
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
    for(const recipe of choices) {
      const meal={id,date,servings:existing?.servings||recipe.servings!,recipeId:recipe.id}
      const rows=needs([recipe],[meal],remaining)
      const overlap=rows.filter(n=>shared.has(n.key) && n.amount!==null).length
      const repeats=counts.get(recipe.id)||0
      const variety=recipe.tags.filter(t=>!tags.has(t)).length
      const value=score(recipe,remaining,rows,priority)
        +overlap*(priority===priorities[3]?-2:priority===priorities[1]?25:5)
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
      return text
    })
}
