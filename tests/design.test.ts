import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {blank,emptyStock} from '../src/types.ts'
import {parseIngredient,needs,scale} from '../src/domain.ts'
import {actions,extraActions,art,badges,foods,tools,recipeBadge,stockBadge,foodIcon,recipeArt,stepIcons} from '../src/koekken/design.ts'

test('Både de oprindelige og de nye symboler ligger i samme sprite',()=>{
 const dir=new URL('../public/',import.meta.url)
 const svg=readFileSync(new URL('icons/sprite.svg',dir),'utf8')
 const ids=[...svg.matchAll(/<symbol\b[^>]*\bid="i-([^"]+)"/g)].map(m=>m[1])
 const unique=new Set(ids)
 assert.equal(ids.length,unique.size)
 assert.equal(ids.length,179)
 assert.equal(Object.keys(extraActions).length,12)
 for(const name of Object.keys(extraActions))assert.ok(unique.has(name),name)
 const shared=new Set([...Object.keys(actions),...Object.keys(foods),...Object.keys(tools),...Object.keys(extraActions)])
 assert.equal(shared.size,84)
 assert.equal(ids.filter(id=>!shared.has(id)).length,95)
 assert.equal(actions['scan-barcode'],'Stregkode')
 assert.equal(Object.keys(art).length,30)
 assert.equal(Object.keys(badges).length,8)
 for(const group of [actions,foods,tools]){
  assert.equal(Object.keys(group).length,24)
  for(const name of Object.keys(group))assert.ok(unique.has(name),name)
 }
 const dirNames=(path:string,ext:string)=>readdirSync(new URL(path,dir)).filter(x=>x.endsWith(ext)).map(x=>x.slice(0,-ext.length)).sort()
 assert.deepEqual(dirNames('koekken/','.webp'),Object.keys(art).sort())
 assert.deepEqual(dirNames('koekken/maerker/','.svg'),Object.keys(badges).sort())
})
test('Madmotiver kræver relevante ord. Råvareikoner blander ikke sammensatte navne',()=>{
 assert.equal(foodIcon('Finthakket hvidløg'),'garlic')
 assert.equal(foodIcon('Løg'),'onion')
 assert.equal(foodIcon('Ærter'),'peas')
 for(const word of ['kikærter','æblegrød','riseddike','kartoffelmel','salt og peber','hvidløgsbrød','svinegris','peber'])assert.equal(foodIcon(word),undefined)
 assert.equal(recipeArt('Fars ret uden pasta'),'book')
 assert.equal(recipeArt('Citronfromage'),'lemon')
 assert.equal(recipeArt('Cremet gulerodssuppe med chili'),'carrot-soup')
 assert.equal(recipeArt('Mormors frikadeller med kartofler'),'frikadeller')
 assert.equal(recipeArt('Kødsovs'),'book')
 assert.equal(recipeArt('Salat uden frikadeller'),'book')
 assert.equal(recipeArt('Tomatsuppe'),'pot')
 assert.equal(recipeArt('Fiskefrikadeller'),'book')
 assert.deepEqual(stepIcons('Sæt den i mikroovnen.'),['microwave'])
 assert.deepEqual(stepIcons('Rør rundt i en skål.'),['stir','mixing-bowl'])
})
test('Mærker følger den gemte opskrift, tid, prioritet og mængde',()=>{
 const r=blank('Aftensmad')
 assert.equal(recipeBadge(r),undefined)
 assert.equal(recipeBadge({...r,minutes:31}),undefined)
 assert.equal(recipeBadge({...r,minutes:30}),'quick')
 assert.equal(recipeBadge({...r,taste:'Stærk'}),'spicy')
 assert.equal(recipeBadge({...r,originalId:'parent'}),'my-recipe')
 assert.equal(recipeBadge({...r,favorite:true,minutes:12}),'favorite')
 const x={...emptyStock(),name:'Smør',amount:100,unit:'g',first:true}
 assert.equal(stockBadge(x),'check-home')
 assert.equal(stockBadge({...x,confirmed:true}),'use-first')
 assert.equal(stockBadge({...x,confirmed:true,first:false}),'stock')
 assert.equal(stockBadge({...x,confirmed:true,amount:0}),undefined)
 assert.equal(stockBadge({...x,confirmed:true,amount:null,pack:200}),'check-home')
})
test('200 g til to, fælles lager og fast temperatur',()=>{
 const r={...blank('Prøve'),ingredients:[parseIngredient('200 g pasta')],servings:2}
 const meal={id:'a',recipeId:r.id,date:'',servings:4}
 const stock={...emptyStock(),name:'Pasta',confirmed:true,amount:150,unit:'g',pack:500}
 const fixed={...r.ingredients[0],name:'Ovn',amount:180,unit:'°C',fixed:true}
 assert.deepEqual(scale({...r,ingredients:[...r.ingredients,fixed]},4).map(x=>x.amount),[400,180])
 const [one]=needs([r],[meal],[stock])
 assert.deepEqual([one.total,one.used,one.amount],[400,150,250])
 const [unknown]=needs([r],[meal],[{...stock,confirmed:false}])
 assert.deepEqual([unknown.amount,unknown.check],[400,true])
 const [two]=needs([r],[meal,{...meal,id:'b'}],[stock])
 assert.deepEqual([two.total,two.used,two.amount],[800,150,650])
})
