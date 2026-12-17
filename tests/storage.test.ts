import test from 'node:test'
import assert from 'node:assert/strict'
import { initial, validate } from '../src/store.ts'
import { blank, emptyStock } from '../src/types.ts'

test('Versioneret backup bevarer billedfiler, trin, mængder, tider og noter', () => {
  const d = initial()
  const recipe = blank('Linsesuppe')
  const src = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
  const p = {id:'p1', original:src, src, thumb:src}
  recipe.photos = [p]
  recipe.steps = [{text:'Smag til.',photos:[p]}]
  recipe.notes='Lidt mere chili næste gang'
  recipe.sourceImages=[src]
  d.recipes.push(recipe)
  d.cook={id:'c1',recipe,step:0,servings:4,timers:[{name:'Suppe',id:'t1',end:1460944000}]}
  d.stock.push({...emptyStock(),amount:0,confirmed:true})
  assert.deepEqual(validate(JSON.parse(JSON.stringify(d))), d)
})
test('Ugyldige eller ufuldstændige kopier afvises inden lagring', () => {
  const recipe = blank('Test')
  const item = emptyStock()
  for (const bad of [
    {version:2}, {recipes:[recipe,recipe]}, {recipes:[{...recipe,servings:0}]},
    {recipes:[{...recipe,sourceImages:['https://eksempel.dk/foto.jpg']}]},
    {meals:[{id:'m1',recipeId:'r1',servings:1,date:'2027-01-02'}]},
    {stock:[{...item,amount:-3}]}, {stock:[{...item,amount:null,confirmed:true}]},
    {cook:{id:'c1',recipe,step:0,servings:2,timers:[]}},
  ]) assert.throws(() => validate({...initial(),...bad}))
})
