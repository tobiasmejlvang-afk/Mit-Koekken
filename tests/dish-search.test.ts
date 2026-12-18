import test from 'node:test'
import assert from 'node:assert/strict'
import {blank,type Recipe} from '../src/types.ts'
import {parseIngredient} from '../src/domain/parse.ts'
import {dishIndex,dishTerms,savedDishes} from '../src/domain/dishSearch.ts'

const recipe=(title:string,...foods:string[]):Recipe=>({...blank(title),servings:2,minutes:25,updated:1,
  ingredients:foods.map(parseIngredient)})
const full=recipe('Husets pande','250 g grillpølser','100 g bacontern','200 g spaghetti')
const partial=recipe('Restepande','2 pølser','100 g penne')
const other=recipe('Pasta med svampe','250 g champignoner','200 g rigatoni')
const query=' pølser, bacon og pasta'
const search=(text:string,recipes:Recipe[])=>savedDishes(dishIndex(recipes),dishTerms(text))

test('Find en ret opdeler danske ønsker, alternativer, antal, tid og fravalg',()=>{
 const terms=['Pølser','Bacon','Pasta']
 assert.deepEqual(dishTerms(query),terms)
 assert.deepEqual(dishTerms('Jeg har 1 pakke PØLSER, 200 g bacon og ½ kg pasta.'),terms)
 assert.deepEqual(dishTerms('Find en opskrift med pølser + bacon & pasta til fire på 20 minutter uden svampe'),[...terms,'Til 4 personer','Højst 20 min','Uden svampe'])
 assert.deepEqual(dishTerms('Hvad kan jeg lave med kylling eller laks til to personer under en halv time?'),['Kylling eller laks','Til 2 personer','Under 30 min'])
 assert.deepEqual(dishTerms('Pasta, ikke svampe eller løg, men med kylling'),['Pasta','Kylling','Uden svampe','Uden løg'])
 assert.deepEqual(dishTerms('pasta -bacon og kylling til én person'),['Pasta','Kylling','Til 1 person','Uden bacon'])
 assert.deepEqual(dishTerms('Ris på 1 time og 10 minutter, højst tre råvarer'),['Ris','Højst 3 ingredienser','Højst 70 min'])
 assert.deepEqual(dishTerms('Pasta på 20 minutter eller mindre'),['Pasta','Højst 20 min'])
 assert.deepEqual(dishTerms('Ingen svampe i min pasta under 20'),['Pasta','Under 20 min','Uden svampe'])
})

test('Pølse, bacon og pasta genkendes på flere former uden at matche kun pasta',()=>{
 const recipes=[partial,other,full,{...full,archived:true}]
 const snapshot=structuredClone(recipes)
 const results=search(query,recipes)
 assert.deepEqual(results,[{r:full,matched:['Pølser','Bacon','Pasta'],missing:[]},{r:partial,matched:['Pølser','Pasta'],missing:['Bacon']}])
 assert.equal(search('pølse, bacontern og pasta',recipes)[0].r,full)
 assert.equal(search('poelser, bacon og spaghetti',recipes)[0].r,full)
 assert.equal(search('grillpølse med spagetti',recipes)[0].r,full)
 assert.deepEqual(search('bacon og pasta',[other]),[])
 assert.deepEqual(search('pasta med bacon',[{...other,notes:'Prøv også bacon',sourceText:query}]),[])
 assert.deepEqual(recipes,snapshot)
})

test('En fravalgt råvare, tid og portionsgrundlag tilsidesættes aldrig for at få flere forslag',()=>{
 const withStep={...full,steps:[{text:'Drys med parmesan.',photos:[]}]}
 const index=dishIndex([full,partial,other,withStep])
 const result=(q:string)=>savedDishes(index,dishTerms(q)).map(h=>h.r)
 assert.deepEqual(result(query+' uden ost'),[full,partial])
 assert.deepEqual(result(query+' uden pølse'),[])
 assert.deepEqual(result(query+' uden bacon'),[])
 assert.deepEqual(result('pasta uden svinekød'),[other])
 assert.deepEqual(result(query+' under 25 minutter'),[])
 assert.deepEqual(result(query+' på 25 min til 4 personer'),[full,withStep,partial])
 assert.deepEqual(result(query+' højst 2 ingredienser'),[partial])
 assert.deepEqual(result('pasta uden svampe og bacon'),[partial])
 assert.deepEqual(search('pasta til 4',[{...full,servings:null}]),[])
 assert.deepEqual(search('pasta på 25 minutter',[{...full,minutes:null}]),[])
 assert.deepEqual(search('pasta uden løg',[recipe('Pasta')]),[])
})

test('Rangering skelner mellem præcise træf, egne retter, favoritter, eksempler og delvise træf',()=>{
 const demo={...full,demo:true},favorite={...full,favorite:true}
 const recipes=[partial,demo,full,favorite]
 assert.deepEqual(search(query,recipes).map(x=>x.r),[favorite,full,demo,partial])
 assert.deepEqual(search('mine favoritter med pasta',recipes).map(x=>x.r),[favorite])
 assert.deepEqual(search('pølser eller laks uden bacon',recipes).map(x=>x.r),[partial])
 assert.deepEqual(search('hvad kan jeg lave?',recipes),[])
})

test('Danske råvarenavne og kostmærker respekterer ordgrænser',()=>{
 const green=recipe('Frisk frokost','1 fed hvidløg','2 peberfrugter','3 dl vand','100 g champignoner')
 const list=[green]
 for(const q of ['løg','peber','ost','ris','and','vegetarisk'])assert.deepEqual(search(q,list),[],q)
 for(const q of ['hvidløg','svampe','peberfrugt'])assert.equal(search(q,list)[0].r,green,q)
 assert.equal(search('vegetarisk med svampe',[{...green,tags:['Vegetarisk']}]).length,1)
 assert.equal(search('vegetarisk med pasta',[{...full,tags:['Vegetarisk']}]).length,0)
 assert.equal(search('pasta uden mejeri',[{...full,ingredients:[...full.ingredients,parseIngredient('1 dl fløde')]}]).length,0)
 assert.equal(search('pasta uden mælk',[{...full,ingredients:[...full.ingredients,parseIngredient('1 dl piskefløde')]}]).length,0)
})
