import test from 'node:test'
import assert from 'node:assert/strict'
import {dishIdeas} from '../src/domain/dishIdeas.ts'
import {dishIndex,dishTerms,savedDishes} from '../src/domain/dishSearch.ts'
import {idea} from '../src/domain/chef.ts'
import {initial,validate} from '../src/store.ts'
import {needs,scale} from '../src/domain/kitchen.ts'

const query=' pølser, bacon og pasta'
const dishes=(q=query)=>dishIdeas(q).ideas.map(i=>i.recipe)
test('Find en ret giver tre forskellige runder med alle tre ønskede råvarer',()=>{
 const rows=dishes()
 assert.equal(rows.length,9)
 for(const values of [rows.map(r=>r.title),rows.map(r=>r.id),
  rows.map(r=>r.ingredients.map(i=>i.name).sort().join(',')),rows.map(r=>r.steps.map(s=>s.text).join(' '))]){
  assert.equal(new Set(values).size,rows.length)
 }
 for(const r of rows){
  const items=r.ingredients.map(x=>x.name)
  for(const name of ['pølser','bacon','pasta']){
   assert(items.includes(name))
   assert(r.steps.some(x=>x.text.includes(name)))
  }
  assert(!items.includes('champignoner'))
  assert(r.steps.length>=4)
  assert(r.ingredients.every(i=>i.name.trim()&&!i.uncertain))
 }
 assert.equal(idea(query,{}).title,rows[0].title)
 const saved=validate({...initial(),recipes:rows})
 assert.equal(savedDishes(dishIndex(saved.recipes),dishTerms(query)).filter(h=>!h.missing.length).length,9)
})
test('Grillpølser og bacontern forstås. Antal, tid og fravalg gælder i alle runder',()=>{
 const r=dishes('Jeg har grillpølser, bacontern og spaghetti til fire personer under 25 minutter uden fløde og ost')
 assert(r.length>=3)
 for(const item of r){
  assert.equal(item.servings,4)
  assert(item.minutes&&item.minutes<25)
  const quantities=Object.fromEntries(item.ingredients.map(i=>[i.name,i.amount]))
  assert.equal(quantities.spaghetti,400)
  assert.equal(quantities.bacon,150)
  assert.equal(quantities.pølser,300)
  assert.doesNotMatch(JSON.stringify(item.ingredients),/fløde|ost|parmesan/)
 }
})
test('Hårde fravalg, tid og kun de nævnte varer overtrumfer nye forslag',()=>{
 for(const term of ['pasta med bacon uden kød','vegetarisk pasta med pølser','pasta med bacon uden bacon','pasta med pølser på 3 minutter','xyzzy','']){
  assert.equal(dishes(term).length,0,term)
 }
 const only=dishes('kun pølser, bacon og pasta')
 assert.equal(only.length,1)
 assert.deepEqual(only[0].ingredients.map(i=>i.name).sort(),['bacon','pasta','pølser'])
 const vegan=dishes('vegansk pasta med spinat uden chili')
 assert(vegan.length>=3)
 for(const r of vegan)assert.doesNotMatch(r.ingredients.map(i=>i.name).join(' '),/(?<!kokos)mælk|fløde|ost|æg|kylling|chili|bacon/)
})
test('Profilen respekterer direkte fravalg og opfinder ingen champignoner',()=>{
 const results=dishIdeas('kylling med ris uden fløde, chili, citron og hvidløg',{Styrke:5,Syre:5,Hvidløg:5,Konsistens:5})
 assert(results.ideas.length>=2)
 for(const {recipe} of results.ideas){
  assert.doesNotMatch(recipe.ingredients.map(i=>i.name).join(' '),/fløde|chili|citron|hvidløg|champignon/)
 }
 assert(dishes('ris med svampe').every(r=>r.ingredients.some(i=>i.name==='champignoner')))
})
test('Forslagene kan skaleres og give indkøb uden at ændre opskriften',()=>{
 const recipe=dishes()[0],before=structuredClone(recipe)
 assert.equal(scale(recipe,4).find(i=>i.name==='pasta')?.amount,400)
 const meals=[{id:'one',date:'',locked:false,recipeId:recipe.id,servings:4}]
 assert.equal(needs([recipe],meals,[]).find(i=>i.name==='bacon')?.amount,150)
 assert.deepEqual(recipe,before)
})
test('Alternativer og variation i tilbehør, når brugeren ikke har valgt det',()=>{
 const options=dishes('kylling eller laks med ris')
 for(const name of ['kyllingebryst','laks'])assert(options.some(r=>r.ingredients.some(i=>i.name===name)))
 assert(options.every(r=>r.ingredients.some(i=>i.name==='ris')))
 const bases=dishes('kylling').slice(0,3).map(r=>r.ingredients[0].name)
 assert(new Set(bases).size>1)
})
