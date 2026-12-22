import test from 'node:test'
import assert from 'node:assert/strict'
import {blank,emptyStock,type Recipe,type Stock} from '../src/types.ts'
import {adjust} from '../src/domain/chef.ts'
import {parseIngredient} from '../src/domain/parse.ts'
import {dishIdeas} from '../src/domain/dishIdeas.ts'
import {dishIndex,dishTerms,savedDishes} from '../src/domain/dishSearch.ts'
import {forRecipe} from '../src/domain/kitchen.ts'

const recipe=(...names:string[]):Recipe=>({...blank('Husets ret'),ingredients:names.map(parseIngredient),servings:2,minutes:20})
const item=(name:string,amount:number,unit='g'):Stock=>({...emptyStock(),name,unit,amount,confirmed:true})
const pantry='Hvad kan jeg lave uden at købe ind?'
const hits=(query:string,recipes:Recipe[],stock:Stock[]=[])=>savedDishes(dishIndex(recipes),dishTerms(query),stock).map(h=>h.r)
const drafts=(query:string,stock:Stock[]=[])=>dishIdeas(query,{},dishTerms(query),stock).ideas.map(i=>i.recipe)

test('Et hverdagsønske skelner mellem mad, antal, fravalg og fyldord',()=>{
 const query='Jeg har en rest kylling, 1 dåse hakkede tomater og lidt pasta, hvad kan jeg lave til os fire på 25 min?'
 assert.deepEqual(dishTerms(query),['Kylling','Tomater','Pasta','Til 4 personer','Højst 25 min'])
 const full=recipe('100 g kyllingebryst','200 g spaghetti','1 dåse hakkede tomater')
 assert.deepEqual(hits(query,[full]),[full])
 const suggestions=drafts(query)
 assert(suggestions.length>=3)
 assert(suggestions.every(r=>r.servings===4&&r.minutes!==null&&r.minutes<=25))
 const family='kylling eller laks med ris til 2 voksne og 2 børn, under 30 min'
 assert.deepEqual(dishTerms(family),['Kylling eller laks','Ris','Til 4 personer','Under 30 min'])
 const first=drafts(family).slice(0,3)
 assert.equal(first.length,3)
 assert(first.every(r=>r.servings===4))
 for(const food of ['kyllingebryst','laks'])assert(first.some(r=>r.ingredients.some(i=>i.name===food)))
 assert(drafts('kylling og ris til én voksen og et barn').every(r=>r.servings===2))
})

test('Afviste ingredienser bliver aldrig til ønsker på grund af ordet med',()=>{
 const plain=recipe('1 kyllingebryst','200 g spaghetti'),cream=recipe('1 kyllingebryst','200 g spaghetti','1 dl piskefløde')
 for(const phrase of ['Jeg er ikke så vild med','Vi bryder os ikke om','Jeg vil ikke have noget med','Jeg kan ikke lide','Drop']){
  const q='Pasta med kylling. '+phrase+' fløde'
  assert.deepEqual(dishTerms(q),['Pasta','Kylling','Uden fløde'])
  assert.deepEqual(hits(q,[plain,cream]),[plain])
  const result=dishIdeas(q,{Konsistens:5})
  assert(result.ideas.length>0)
  assert(result.ideas.every(i=>i.recipe.ingredients.every(ing=>!ing.name.includes('fløde'))))
 }
 assert.deepEqual(hits('Pasta uden svin',[recipe('100 g pasta','100 g bacon')]),[])
 assert(!drafts('Pasta uden svin med bacon').length)
 assert(!drafts('Pasta uden laktose').some(r=>r.ingredients.some(i=>i.name==='fløde')))
})

test('Kun fra lager bruger samlet, bekræftet beholdning og de valgte portioner',()=>{
 const full=recipe('150 g ris','50 g ris','100 g spinat')
 const stock=[item('ris',.2,'kg'),item('spinat',100)]
 const before=structuredClone(stock)
 for(const q of [pantry,'Hvad kan vi lave med det, vi har?','Brug mit lager','Ris uden indkøb']){
  assert(dishTerms(q).includes('Kun fra lager'),q)
  assert.deepEqual(hits(q,[full],stock),[full])
 }
 assert.deepEqual(hits(pantry,[full],[]),[])
 assert.deepEqual(hits('Ris til 4 uden indkøb',[full],stock),[])
 assert.deepEqual(hits('Ris til 4 uden indkøb',[full],[...stock,item('ris',200),item('spinat',100)]),[full])
 assert.deepEqual(hits(pantry,[{...full,servings:null},recipe('ris efter behov'),{...full,ingredients:[{...full.ingredients[0],uncertain:true}]}],stock),[])
 for(const patch of [{amount:199},{confirmed:false},{unit:'dl'},{amount:null,pack:1000}]){
  assert.deepEqual(hits(pantry,[full],[{...item('ris',200),...patch},stock[1]]),[])
 }
 assert.deepEqual(stock,before)
})

test('Lokale lagerforslag kan udelukkende bruge tilstrækkelige råvarer og respekterer direkte fravalg',()=>{
 const stock=[item('pasta',200),item('ris',150),{...item('bacon',100),first:true},item('spinat',100)]
 const before=structuredClone(stock)
 const all=drafts(pantry,stock)
 assert(all.length>=3)
 assert(all[0].ingredients.some(i=>i.name==='bacon'))
 assert(all.every(r=>forRecipe(r,stock).every(i=>!i.check&&i.amount===0)))
 const noBacon=drafts('Pasta uden bacon og uden at købe ind',stock)
 assert(noBacon.length)
 assert(noBacon.every(r=>r.ingredients.every(i=>i.name!=='bacon')))
 assert(!drafts('Pasta til fire uden indkøb',stock).length)
 assert(!drafts(pantry,[item('pasta',100),item('bacon',75)]).length)
 assert(!drafts(pantry,[item('pasta',200),{...item('bacon',100),confirmed:false}]).length)
 assert.deepEqual(stock,before)
})

test('Tal, flerlinjekommandoer og ordet løg ændrer kun den tilsigtede ingrediens',()=>{
 const r=recipe('1 fed hvidløg','2 løg','1 dl fløde')
 const amounts=(s:string)=>adjust(r,s).ingredients.map(i=>i.amount)
 assert.deepEqual(amounts('3 fed hvidløg'),[3,2,1])
 assert.deepEqual(amounts('1 løg'),[1,1,1])
 assert.deepEqual(amounts('Hvidløg og løg'),[1,2,1])
 assert.deepEqual(amounts('Ikke mere løg'),[1,2,1])
 assert.deepEqual(amounts('Halvanden dl fløde'),[1,2,1.5])
 assert.deepEqual(amounts('1 1/2 dl fløde\n3 fed hvidløg'),[3,2,1.5])
 assert.deepEqual(r.ingredients.map(i=>i.amount),[1,2,1])
})
