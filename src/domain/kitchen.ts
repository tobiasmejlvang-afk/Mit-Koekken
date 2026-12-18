import type { Recipe,Ingredient,Meal,Stock,Need,Data,Cook } from '../types.ts'
import {baseUnit,round,foodKey,department} from './units.ts'

export function scale(recipe:Recipe,servings:number):Ingredient[] {
  const ratio=recipe.servings && recipe.servings>0 && servings>0 && Number.isFinite(servings) ? servings/recipe.servings : 1
  return recipe.ingredients.map(i=>{
    const fixed=i.fixed || /efter (?:behag|smag|behov)/i.test(i.note) || /^(?:grader|°c|°|min\.?|minutter|timer|sekunder)$/i.test(i.unit)
    if(i.amount===null || fixed || ratio===1) return {...i}
    return {...i,amount:round(i.amount*ratio),...(i.max!=null ? {max:round(i.max*ratio)} : {})}
  })
}

/** A known package size converts e.g. two cans à 400 g into an 800 g recipe
 * requirement. A package size in the pantry NEVER supplies actual stock. */
export function quantity(i:Ingredient,upper:boolean) {
  let n=upper && i.amount!==null && i.max!==undefined ? Math.max(i.amount,i.max) : i.amount
  const pack=i.pack && i.pack>0 && i.packUnit ? i.pack : undefined
  const [unit,factor]=baseUnit(pack ? i.packUnit! : i.unit)
  if(n!==null) n=round(Math.max(0,n)*factor*(pack||1))
  const key=foodKey(i.name)+'|'+unit+(n===null ? '|?' : '')
  return {key,unit,n,pack:pack ? round(pack*factor) : undefined}
}

type Entry={unit:string,amount:number|null,pack?:number,first:boolean}
type Inventory=Map<string,Entry[]>
/** Build once per pantry snapshot. Missing amounts never supply credit. */
export function inventory(stock:Stock[]):Inventory {
  const index:Inventory=new Map(),seen=new Set<string>()
  for(const item of stock) {
    if(seen.has(item.id))continue
    seen.add(item.id)
    const key=foodKey(item.name),[unit,k]=baseUnit(item.unit)
    const items=index.get(key)??[]
    const amount=item.amount===0?0:item.confirmed&&item.amount!==null?item.amount*k:null
    items.push({unit,amount,first:item.first,pack:item.pack&&item.pack>0?round(item.pack*k):undefined})
    index.set(key,items)
  }
  return index
}

/** Unallocated recipe quantities are reusable while trying different days. */
export function requirements(recipes:Recipe[],meals:Meal[],upper=true):Need[] {
  const selected=new Map(recipes.map(r=>[r.id,r]))
  const pending=new Map<string,Need>()
  const seen=new Set<string>()
  for(const meal of meals) {
    if(meal.done || seen.has(meal.id)) continue
    seen.add(meal.id)
    const r=selected.get(meal.recipeId)
    if(!r) continue
    for(const i of scale(r,meal.servings)) {
      if(!i.name.trim()) continue
      const {key,unit,n,pack}=quantity(i,upper)
      if(n===0) continue
      let row=pending.get(key)
      if(!row) {
        row={key,name:i.name.trim(),unit:n===null && !i.unit ? '' : unit,amount:n,total:n,used:0,check:n===null,department:department(i.name),sources:[]}
        pending.set(key,row)
      } else if(n!==null && row.total!==null) row.total=round(row.total+n)
      if(pack && !row.pack) row.pack=pack
      const source=row.sources.find(item=>item.id===meal.id)
      if(!source) row.sources.push({id:meal.id,title:r.title,amount:n})
      else if(n!==null && source.amount!==null) source.amount=round(source.amount+n)
    }
  }
  return [...pending.values()].sort((a,b)=>a.department.localeCompare(b.department,'da')||a.name.localeCompare(b.name,'da'))
}

export function allocate(rows:Need[],stock:Inventory):Need[] {
  return rows.map(source=>{
    const row={...source}
    if(row.total===null) return row
    const name=foodKey(row.name)
    let available=0
    for(const item of stock.get(name)??[]) {
      if(item.unit===row.unit && item.pack) row.pack=item.pack
      if(item.amount===null || item.unit!==row.unit) {
        if(item.amount!==0) row.check=true
        continue
      }
      if(item.amount>0) available+=item.amount
    }
    row.used=round(Math.min(row.total,available))
    row.amount=round(Math.max(0,row.total-row.used))
    if(row.amount===0) row.check=false
    return row
  })
}
export function needs(recipes:Recipe[],meals:Meal[],stock:Stock[],upper=true):Need[] {
  return allocate(requirements(recipes,meals,upper),inventory(stock))
}

export const forRecipe=(r:Recipe,stock:Stock[])=>needs([r],[{id:r.id,recipeId:r.id,servings:r.servings||1,date:''}],stock)
export function firstMatch(r:Recipe,stock:Stock[]|Inventory) {
  const index=Array.isArray(stock)?inventory(stock):stock
  return [...new Set(r.ingredients.filter(i=>i.amount!==0 && index.get(foodKey(i.name))?.some(s=>s.first&&s.amount!==0)).map(i=>i.name))]
}

/** Work in the same dimension as the grocery list, then write each remainder
 * back in its original unit. Exhaust priority stock and earliest dates first. */
export function useStock(rows:Need[],stock:Stock[]) {
  const remaining=new Map(rows.map(row=>[row.key,row.used]))
  const updated=new Map<string,Stock>()
  const sorted=[...stock].sort((a,b)=>Number(b.first)-Number(a.first)||(a.date||'9999-12-31').localeCompare(b.date||'9999-12-31'))
  const now=Date.now()
  for (const item of sorted) {
    if(updated.has(item.id) || !item.confirmed || item.amount===null || item.amount<=0) continue
    const [unit,k]=baseUnit(item.unit)
    const key=foodKey(item.name)+'|'+unit
    const toUse=remaining.get(key)??0
    if(!toUse) continue
    const used=Math.min(item.amount*k,toUse)
    remaining.set(key,round(toUse-used))
    updated.set(item.id,{...item,amount:round(Math.max(0,item.amount-used/k)),updated:now})
  }
  return stock.map(item=>updated.get(item.id)||item)
}

export function consume(data:Data,cook:Cook,take=true):Data {
  if(data.consumed.includes(cook.id) || (cook.mealId && data.meals.some(m=>m.id===cook.mealId && m.done))) return data
  const rows=needs([cook.recipe],[{id:cook.id,recipeId:cook.recipe.id,date:'',servings:cook.servings}],data.stock,false)
  const stock=take ? useStock(rows,data.stock) : data.stock
  const meals=data.meals.map(m=>m.id===cook.mealId?{...m,done:true}:m)
  let checks=data.checks
  if(cook.mealId && Object.keys(checks).length) {
    // Checked quantities belong to the outstanding shopping list. A finished
    // meal must not leave credit that checks off a future purchase.
    const before=new Map(needs(data.recipes,data.meals,data.stock).map(n=>[n.key,n.amount]))
    checks={}
    for(const n of needs(data.recipes,meals,stock)) {
      const checked=data.checks[n.key]
      if(checked==null || n.amount===0) continue
      if(n.amount===null) { checks[n.key]=checked; continue }
      const spent=Math.max(0,(before.get(n.key)??0)-n.amount)
      const left=round(Math.min(n.amount,checked-spent))
      if(left>0) checks[n.key]=left
    }
  }
  return {...data,stock,meals,checks,
    consumed:[...data.consumed,cook.id],cook:data.cook?.id===cook.id ? undefined : data.cook,updated:Date.now()}
}

