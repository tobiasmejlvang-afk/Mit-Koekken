// Run from the project directory with Node.js 24. No I/O inside timed sections.
// Optional --compare path points to an earlier checkout containing src/domain/.
import {strict as assert} from 'node:assert'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {performance} from 'node:perf_hooks'
import {blank,emptyStock} from '../src/types.ts'
import {parseIngredient} from '../src/domain/parse.ts'
const base=[
 ['Pasta','200 g rigatoni','150 ml fløde','20 g parmesan'],
 ['Risotto','180 g risottoris','600 ml grøntsagsbouillon','25 g parmesan'],
 ['Suppe','200 g kartofler','500 ml grøntsagsbouillon','100 g gulerødder'],
 ['Salat','1 agurk','150 g tomater','30 g feta'],
 ['Wok','150 g nudler','150 g broccoli','2 spsk. soja'],
 ['Ovnret','300 g kartofler','75 g ost','200 g tomater']
]
const proteins=['250 g kyllingebryst','200 g laks','200 g tofu','200 g kikærter']
const greens=['125 g champignoner','150 g gulerødder','100 g spinat','1 peberfrugt','1 squash','150 g ærter']
const recipes=[]
for(const [title,...lines] of base)for(const protein of proteins)for(const green of greens){
 const i=recipes.length
 const ingredients=[...lines,protein,green,'1 løg','2 fed hvidløg','1 spsk. olivenolie',i%2?'1 rød chili':'1 citron'].map(parseIngredient)
 recipes.push({...blank(title+' med '+ingredients[3].name+' og '+ingredients[4].name),id:'r'+i,
  ingredients,servings:2,minutes:15+i%5*5,tags:[title,i%3?'Aftensmad':'Frokost'],favorite:i%4===0,
  notes:'Skal tilpasses før servering. Tilføj evt. friske krydderurter og lidt syre.'})
}
const shelf=['500 g rigatoni','1 dl fløde','50 g parmesan','300 g risottoris','1 l grøntsagsbouillon','1 kg kartofler','500 g gulerødder','1 agurk','125 g feta','100 g nudler','1 broccoli','200 ml soja','100 g ost','500 g tomater','3 løg','10 fed hvidløg','5 dl olivenolie','2 røde chilier','1 citron',...greens,...proteins,'1 l mælk','500 g mel','2 æg','1 kg sukker','1 banan','200 g æbler','150 g rødløg']
const stock=shelf.map((line,i)=>{
 const {name,unit,amount}=parseIngredient(line)
 return {...emptyStock(),id:'s'+i,name,unit,amount:i===14?null:amount,confirmed:i!==14,first:i%9===1}
})
const dates=Array.from({length:7},(_,i)=>'2027-02-0'+(i+1))
const meals=[{id:'m1',recipeId:'r7',date:dates[0],locked:true,servings:4}]
const queries=['kylling','stærk pasta med kylling under 30 minutter uden svampe','hurtig med citron uden fisk','risotto med spinat','frokost uden svampe','wok med chili','laks under 25 min','suppe med hvidløg']
const datasets=[]
async function setup(name,root){
 const file=f=>import(pathToFileURL(resolve(root,'src/domain/'+f+'.ts')).href)
 const {needs,firstMatch}=await file('kitchen')
 const {filters,matches,searchRecipes,searchIndex}=await file('search')
 const {rank,priorities,domino,stockMatches}=await file('domino')
 // Fallbacks reproduce the map/sort and chip-by-chip filtering from the original views.
 const search=()=>{
  const index=searchIndex?.(recipes) // includes initial indexing in each timed series
  const results=queries.map(q=>{
   const terms=filters(q)
   return (searchRecipes?searchRecipes(recipes,terms,index):recipes.filter(r=>terms.every(f=>matches(r,[f])))).length
  })
  assert.ok(results.some(n=>n>0))
  return results
 }
 const pantry=()=>{
  const allRows=stockMatches?stockMatches(recipes,stock,priorities[0]):recipes.map(r=>{
   const all=needs([r],[{id:r.id,recipeId:r.id,date:'',servings:r.servings}],stock)
   return {r,all,first:firstMatch(r,stock),missing:all.filter(n=>n.amount===null||n.amount>0),score:rank(r,stock,priorities[0])}
  }).sort((a,b)=>Number(!!a.r.demo)-Number(!!b.r.demo)||Number(!a.all.length)-Number(!b.all.length)||b.score-a.score||a.missing.length-b.missing.length)
  assert.equal(allRows.length,recipes.length)
  return [allRows.length,allRows.reduce((n,r)=>n+r.missing.length,0)]
 }
 const plan=()=>{
  const result=domino(recipes,stock,meals,dates,priorities[1])
  assert.equal(result.length,7)
  assert.deepEqual(result[0],meals[0])
  return result.length
 }
 datasets.push({name,search,pantry,plan})
}
if(process.argv[2]==='--compare'&&process.argv[3])await setup('before',process.argv[3])
await setup('current','.')
const options={recipes:recipes.length,ingredients:recipes[0].ingredients.length,stock:stock.length,queries:queries.length,days:7,locked:1,runtime:process.version}
console.log(JSON.stringify(options))
for(const task of ['search','pantry','plan']){
 const stats=datasets.map(d=>({name:d.name,result:d[task](),ms:[]}))
 for(let run=0;run<5;run++)for(let j=0;j<datasets.length;j++){
  const i=(j+run)%datasets.length
  const start=performance.now()
  const result=datasets[i][task]()
  stats[i].ms.push(Number((performance.now()-start).toFixed(2)))
  assert.deepEqual(result,stats[i].result)
 }
 for(const stat of stats)console.log(JSON.stringify({task,...stat,median:[...stat.ms].sort((a,b)=>a-b)[2]}))
}
