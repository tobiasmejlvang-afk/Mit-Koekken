import {test} from 'node:test'
import assert from 'node:assert/strict'
import {blank,uid,emptyStock} from '../src/types.ts'
import {rangeLabel} from '../src/domain/units.ts'
import {searchIndex,searchRecipes} from '../src/domain/search.ts'
import {stockMatches,sharedDetails} from '../src/domain/domino.ts'
import {inventory,requirements,allocate} from '../src/domain/kitchen.ts'
import type {Data,Recipe,Cook,Stock,Meal} from '../src/types.ts'
import {adjust,consume,department,domino,filters,firstMatch,fmt,idea,matches,needs,parseIngredient,parseRecipe,priorities,rank,scale,share,suggestTags} from '../src/domain.ts'

const recipe=(...lines:string[]):Recipe=>({...blank('Testret'),servings:2,minutes:25,ingredients:lines.map(parseIngredient)})
const plate=(r:Recipe,servings=2,date=''):Meal=>({id:uid(),recipeId:r.id,servings,date})
const item=(name:string,amount:number|null,unit:string,rest:Partial<Stock>={}):Stock=>({...emptyStock(),name,unit,amount,confirmed:true,...rest})
const data=(recipes:Recipe[],meals:Meal[],stock:Stock[]):Data=>({version:1,recipes,stock,meals,drafts:[],consumed:[],manual:[],checks:{},collections:[],preferences:{},mode:{},theme:'light',updated:0})

test('Aflæsning af mængder, originale linjer og ulæselig temperatur',()=>{
 const raw='Mormors pandekager\n2 personer · 25 min.\nIngredienser\n1½ dl mælk\n0,5 tsk. salt\nFremgangsmåde\nBages ved ??? °C.'
 const r=parseRecipe(raw)
 assert.equal(r.sourceText,raw)
 assert.equal(r.title,'Mormors pandekager')
 assert.equal(r.servings,2)
 assert.equal(r.minutes,25)
 assert.deepEqual(r.ingredients.map(i=>[i.amount,i.unit,i.name,i.raw]),[[1.5,'dl','mælk','1½ dl mælk'],[0.5,'tsk.','salt','0,5 tsk. salt']])
 assert.equal(r.steps[0].uncertain,true)
 assert.equal(r.steps[0].text,'Bages ved ??? °C.')
})
test('Brøker, intervaller, pakningsstørrelse og faste noter',()=>{
 for(const raw of ['1½ dl mælk','1 ½ dl mælk','1 1/2 dl mælk','1 1⁄2 dl mælk','1,5dl mælk','1.5 dl mælk']) {
  const x=parseIngredient(raw)
  assert.deepEqual([x.amount,x.unit,x.name],[1.5,'dl','mælk'])
 }
 const r=recipe('2–3 fed hvidløg, presset','1 dåse à 400 g hakkede tomater','salt efter smag','½ tsk. kanel efter smag')
 const [a,b,c,d]=scale(r,4)
 assert.deepEqual([a.amount,a.max,a.unit,a.note,a.name],[4,6,'fed','presset','hvidløg'])
 assert.deepEqual([b.amount,b.unit,b.pack,b.packUnit,b.name],[2,'dåse',400,'g','hakkede tomater'])
 assert.deepEqual([c.amount,c.fixed,c.name,c.note],[null,true,'salt','efter smag'])
 assert.equal(d.amount,.5)
 assert.equal(needs([r],[plate(r,4)],[]).find(n=>n.name==='hakkede tomater')?.amount,800)
})
test('Grupper, tider og trin påvirkes ikke af skalering',()=>{
 const r=parseRecipe('Pizzasnegle\n4 pers.\nForberedelse: 10 min\nTilberedning: 15 min\nIngredienser\nDej:\n250 g mel\nFyld:\n50 g revet ost\nSådan gør du\n1. Ælt dejen.\n2. Bag ved 200 °C i 15 minutter.')
 assert.equal(r.minutes,25)
 assert.equal(r.prep,10)
 assert.equal(r.servings,4)
 assert.deepEqual(scale(r,8).map(i=>[i.group,i.amount,i.name]),[['Dej',500,'mel'],['Fyld',100,'ost']])
 assert.equal(r.steps[1].text,'Bag ved 200 °C i 15 minutter.')
 assert.ok(!r.steps[1].uncertain)
})
test('Ukendt antal giver ingen stiltiende omregning',()=>{
 const r=parseRecipe('Testret\n1 dl fløde\n2? g mel\nVarm ovnen til __ grader.')
 assert.equal(r.servings,null)
 assert.equal(scale(r,4)[0].amount,1)
 assert.equal(r.ingredients[1].amount,null)
 assert.equal(r.ingredients[1].uncertain,true)
 assert.equal(r.steps[0].uncertain,true)
})
test('Mel fra to måltider samles til 1 kg, fjernelse giver 500 g hver gang',()=>{
 const a=recipe('250 g mel'),b=recipe('0,5 kg mel')
 const one=plate(a,4),both=[one,plate(b)]
 const total=needs([a,b],both,[])[0]
 assert.equal(fmt(total.amount,total.unit),'1 kg')
 assert.equal(total.sources.length,2)
 for(let n=0;n<10;n++) {
  assert.equal(needs([a,b],[one],[])[0].amount,500)
  assert.equal(a.ingredients[0].amount,250)
 }
})
test('Fløde trækkes kun én gang med bekræftet beholdning',()=>{
 const r=recipe('2,5 dl fløde'),meals=[plate(r),plate(r),plate(r)]
 const s=item('Fløde',250,'ml')
 const first=needs([r],meals,[s])[0]
 assert.deepEqual([first.total,first.used,first.amount,first.check],[750,250,500,false])
 const second=needs([r],meals,[{...s,confirmed:false}])[0]
 assert.deepEqual([second.total,second.used,second.amount,second.check],[750,0,750,true])
 assert.equal(second.amount!-first.amount!,250)
 assert.equal(second.key,first.key)
 assert.equal(needs([r],meals,[s,s])[0].used,250)
})
test('En karton fra to fotos med ukendt mængde fratrækkes ikke',()=>{
 const r=recipe('1 l mælk'),s=item('mælk',null,'ml',{pack:1000,confirmed:false})
 const [n]=needs([r],[plate(r)],[s,s])
 assert.deepEqual([n.total,n.used,n.check,n.pack],[1000,0,true,1000])
 assert.equal(needs([r],[plate(r)],[{...s,amount:0,confirmed:true}])[0].check,false)
})
test('Vægt og rumfang holdes adskilt. Enheder og pluralis samles',()=>{
 const r=recipe('100 g mel','2 dl mel','2 tsk. sukker','1 spsk. sukker','1 tomat','2 tomater')
 const rows=needs([r],[plate(r)],[item('mel',.1,'kg'),item('tomater',1,'stk.')])
 assert.equal(rows.length,4)
 assert.equal(rows.find(n=>n.name==='mel'&&n.unit==='g')?.amount,0)
 assert.equal(rows.find(n=>n.name==='mel'&&n.unit==='ml')?.amount,200)
 assert.equal(rows.find(n=>n.name==='sukker')?.amount,25)
 assert.equal(rows.find(n=>n.name==='tomat')?.amount,2)
})
test('Egen version bevarer originalen og skalerer chili på sin egen liste',()=>{
 const r=recipe('1 rød chili','1½ dl fløde','2 fed hvidløg')
 const copy=structuredClone(r)
 const v=adjust(r,'Dobbelt chili og lidt mindre fløde')
 assert.deepEqual(copy,r)
 assert.notEqual(v.id,r.id)
 assert.equal(v.originalId,r.id)
 assert.deepEqual(v.ingredients.map(i=>i.amount),[2,1.25,2])
 assert.equal(needs([v],[plate(v,4)],[]).find(n=>n.name==='rød chili')?.amount,4)
 assert.equal(needs([r],[plate(r,4)],[]).find(n=>n.name==='rød chili')?.amount,2)
 assert.equal(adjust(r,'Lidt ekstra kærlighed').ingredients[0].amount,1)
})
test('Eksakt justering og procent uden at gætte ved uforenelige enheder',()=>{
 const r=recipe('1 dl fløde')
 assert.equal(adjust(r,'75 ml fløde').ingredients[0].amount,.75)
 assert.equal(adjust(r,'25 % mere fløde').ingredients[0].amount,1.25)
 assert.equal(adjust(r,'75 g fløde').ingredients[0].amount,1)
})
test('Naturlig søgning giver redigerbare filtre med undtagelser og tid',()=>{
 const r=recipe('1 chili','200 g rigatoni','250 g kyllingebryst')
 const f=filters('stærk pasta med kylling under 30 minutter uden svampe')
 assert.deepEqual([...f].sort(),['Under 30 min','Stærk','Pasta','Kylling','Uden svampe'].sort())
 assert.equal(matches(r,f),true)
 assert.equal(matches({...r,minutes:30},f),false)
 assert.equal(matches({...r,minutes:null},f),false)
 const withMushrooms={...r,ingredients:[...r.ingredients,parseIngredient('1 bakke champignoner')]}
 assert.equal(matches(withMushrooms,f),false)
 assert.equal(matches(withMushrooms,f.filter(t=>!t.startsWith('Uden'))),true)
 assert.equal(matches({...r,notes:'Tobias foretrækker denne variant'},['Tobias']),true)
 assert.ok(suggestTags(r).includes('Pasta'))
})
test('Lokalt forslag bruger ønske, tid, antal og udtrykkelig profil',()=>{
 const r=idea('kylling, pasta og chili til to på 20 minutter',{Hvidløg:5,Styrke:5})
 assert.equal(r.minutes,20)
 assert.equal(r.servings,2)
 assert.match(r.title,/kylling/)
 assert.equal(r.ingredients.find(i=>i.name.includes('chili'))?.amount,2)
 assert.equal(r.ingredients.find(i=>i.name.includes('hvidløg'))?.amount,3)
 assert.ok(r.steps.length>=3)
 assert.match(r.source,/Lokalt/)
})
test('Domino genbruger én bakke og bevarer lås og lager',()=>{
 const a=recipe('125 g champignoner'),b=recipe('125 g champignoner'),c=recipe('100 g pasta')
 const pantry=[item('Champignoner',250,'g',{pack:250,first:true})]
 const recipes=[a,b,c]
 const locked={...plate(a,2,'2026-12-14'),locked:true}
 const week=domino(recipes,pantry,[locked],['2026-12-14','2026-12-15'],priorities[0])
 assert.deepEqual(week[0],locked)
 assert.equal(week[1].recipeId,b.id)
 assert.match(share(recipes,week,pantry)[0],/125 g mandag og 125 g tirsdag.*1 bakke à 250 g/)
 assert.equal(pantry[0].amount,250)
 assert.equal(needs(recipes,week,pantry)[0].amount,0)
 assert.deepEqual(firstMatch(a,pantry),['champignoner'])
 assert.ok(rank(a,pantry,priorities[0])>rank(c,pantry,priorities[0]))
})
test('Bekræftet måltid kan kun trækkes fra én gang',()=>{
 const r=recipe('125 g champignoner')
 const meals=[plate(r),plate(r)]
 const pantry=[item('Champignoner',.25,'kg')]
 const cook:Cook={id:uid(),recipe:r,servings:2,step:0,timers:[],mealId:meals[0].id}
 const original={...data([r],meals,pantry),cook}
 const result=consume(original,cook)
 assert.equal(result.stock[0].amount,.125)
 assert.equal(result.cook,undefined)
 assert.equal(result.meals[0].done,true)
 assert.equal(needs([r],result.meals,result.stock)[0].amount,0)
 assert.deepEqual(consume(result,cook),result)
 assert.deepEqual(consume(result,{...cook,id:uid()}),result)
 assert.equal(original.stock[0].amount,.25)
})
test('Brug først, delmængder og ubekræftede varer ved forbrug',()=>{
 const r=recipe('250 ml fløde')
 const stock=[item('fløde',.25,'l'),item('fløde',1,'dl',{first:true}),item('fløde',100,'ml',{first:true,confirmed:false})]
 const result=consume(data([r],[],stock),{id:uid(),recipe:r,servings:2,step:0,timers:[]})
 assert.deepEqual(result.stock.map(i=>i.amount),[.1,0,100])
})
test('Danske formater og vareafdelinger',()=>{
 assert.equal(fmt(null),'')
 assert.equal(fmt(.5,'dl'),'0,5 dl')
 assert.equal(fmt(2500,'ml'),'2,5 l')
 assert.equal(department('Fløde'),'Mejeri og æg')
 assert.equal(department('Æbler'),'Frugt og grønt')
})


test('Pakningsforslag beregnes efter delvist lagerfradrag',()=>{
 const r=recipe('2 dl fløde')
 const days=[plate(r,2,'2026-12-14'),plate(r,2,'2026-12-15')]
 const plan=share([r],days,[item('fløde',75,'ml',{pack:250})])[0]
 assert.match(plan,/I alt 400 ml.*75 ml på lager.*Mangler 325 ml.*2 pakker à 250 ml.*175 ml tilovers/)
})
test('Lokal idé bruger udtrykkeligt ønske om cremet mad og respekterer uden fløde',()=>{
 assert.ok(idea('Kylling til to',{Konsistens:5}).ingredients.some(i=>i.name==='fløde'))
 assert.ok(!idea('Kylling til to uden fløde',{Konsistens:5}).ingredients.some(i=>i.name==='fløde'))
 assert.equal(parseIngredient('1l mælk').amount,1)
})

test('Mine tilpasninger holder løg, hvidløg, peber og peberfrugt adskilt',()=>{
 const r=recipe('1 løg','1 fed hvidløg','2 g peber','1 peberfrugt','2 tomater')
 const v=adjust(r,'Tredobbelt hvidløg og dobbelt peberfrugt og halver tomaterne')
 assert.deepEqual(v.ingredients.map(i=>i.amount),[1,3,2,2,1])
 assert.deepEqual(r.ingredients.map(i=>i.amount),[1,1,2,1,2])
})
test('Søgetid kan angives i timer, hele minutter eller begge dele',()=>{
 assert.deepEqual(filters('pasta under 1 time'),['Under 60 min','Pasta'])
 assert.deepEqual(filters('maks. 1 time og 20 minutter'),['Højst 80 min'])
 assert.deepEqual(filters('1½ timer'),['Højst 90 min'])
 assert.deepEqual(filters('under ½ time'),['Under 30 min'])
 assert.equal(matches({...recipe('200 g pasta'),minutes:60},filters('under 1 time')),false)
})
test('Navn med ca- bevares, og cirka-mængder læses stadig',()=>{
 assert.equal(parseIngredient('cashewnødder efter smag').name,'cashewnødder')
 assert.equal(parseIngredient('ca.250 g mel').amount,250)
})
test('Et interval bruger samme enhed før og efter omregning til kg eller liter',()=>{
 assert.equal(rangeLabel(500,1500,'g'),'0,5–1,5 kg')
 assert.equal(rangeLabel(1500,2000,'ml'),'1,5–2 l')
 assert.equal(rangeLabel(2,3,'fed'),'2–3 fed')
 assert.equal(rangeLabel(250,undefined,'g'),'250 g')
})
test('Afslutning bruger kun krydserne fra det færdige måltid og bevarer egne varer',()=>{
 const r=recipe('250 g mel','salt efter smag')
 const meals=[plate(r),plate(r)]
 const d=data([r],meals,[])
 d.manual=[{id:uid(),name:'kaffe',checked:true}]
 for(const n of needs([r],meals,[])) d.checks[n.key]=n.amount??0
 const cook:Cook={id:uid(),recipe:r,servings:2,step:0,timers:[],mealId:meals[0].id}
 const one=consume(d,cook)
 assert.equal(one.checks['mel|g'],250)
 assert.equal(d.checks['mel|g'],500)
 assert.equal(Object.keys(one.checks).length,2)
 const both=consume(one,{...cook,id:uid(),mealId:meals[1].id})
 assert.deepEqual(both.checks,{})
 assert.deepEqual(both.manual,d.manual)
})
test('En bekræftelse af køb og en bekræftelse af lagerforbrug er separate',()=>{
 const r=recipe('250 g mel'),meals=[plate(r),plate(r)],d=data([r],meals,[item('mel',100,'g')])
 d.checks={'mel|g':400}
 const c:Cook={id:uid(),recipe:r,servings:2,step:0,timers:[],mealId:meals[0].id}
 const actual=consume(d,c,true),skipped=consume(d,c,false)
 assert.equal(actual.stock[0].amount,0)
 assert.equal(skipped.stock[0].amount,100)
 assert.equal(actual.checks['mel|g'],250)
 assert.equal(skipped.checks['mel|g'],150)
 assert.equal(consume({...d,checks:{'mel|g':250}},c,true).checks['mel|g'],100)
})

test('Kombinerede danske søgefiltre, alternativer, undtagelser og tidsgrænser',()=>{
 const a={...recipe('2 kartofler','1 fed hvidløg','2 dl fløde'),tags:['Frokost'],favorite:true}
 const b=recipe('150 g rigatoni','3 løg','1 chili')
 const c=recipe('200 g pasta','1 tsk. parmesan')
 const all=[a,b,c],index=searchIndex(all)
 const find=(s:string)=>searchRecipes(all,filters(s),index)
 assert.deepEqual(find('vis mine favoritter med kartoffel indenfor en halv time'),[a])
 assert.deepEqual(find('kartoffel eller pasta uden ost eller løg'),[a])
 assert.deepEqual(find('staerk pasta med loeg under en halv time'),[b])
 assert.deepEqual(find('frokost med floede uden ost'),[a])
 assert.deepEqual(find('pasta med ost under tre kvarter'),[c])
 assert.deepEqual(find('pasta under et kvarter'),[])
 assert.deepEqual(find('pasta uden løg eller ost'),[])
 assert.deepEqual(find('constructor'),[])
 const updated={...a,favorite:false,ingredients:[parseIngredient('1 dl mælk')]}
 assert.deepEqual(searchRecipes([updated],['Favoritter'],index),[])
 assert.deepEqual(searchRecipes([updated],['Mælk'],index),[updated])
})
test('Lageropslag summerer kompatible mål og holder usikre pakker og dubletter ude',()=>{
 const r=recipe('200 g mel','2 dl fløde')
 const batch=item('mel',.1,'kg')
 const shelf=inventory([batch,batch,item('mel',1,'dl'),item('fløde',null,'ml',{confirmed:false,pack:250}),item('fløde',50,'ml')])
 const raw=requirements([r],[plate(r)])
 const snapshot=structuredClone(raw)
 const rows=allocate(raw,shelf)
 assert.deepEqual(rows.map(x=>[x.name,x.amount,x.check]),[['mel',100,true],['fløde',150,true]])
 assert.equal(rows[1].pack,250)
 assert.deepEqual(raw,snapshot)
 assert.equal(allocate(raw,inventory([]))[0].amount,200)
})
test('Forslag prioriterer dækningsgrad og brug af bekræftede rester',()=>{
 const small=recipe('10 g spinat'),enough=recipe('100 g spinat'),large=recipe('500 g spinat')
 const shelf=[item('spinat',100,'g',{first:true})]
 const ranked=stockMatches([large,small,enough],shelf,priorities[0])
 assert.equal(ranked[0].r.id,enough.id)
 assert.deepEqual(ranked[0].first,['spinat'])
 assert.equal(ranked[0].missing.length,0)
 assert.equal(ranked.find(x=>x.r===large)?.missing[0]?.amount,400)
 assert.equal(stockMatches([large,recipe('120 g spinat')],shelf,priorities[1])[0].missing[0].amount,20)
 const unknown=[item('spinat',null,'g',{first:true,confirmed:false})]
 assert.equal(rank(small,unknown,priorities[0]),rank(small,[],priorities[0]))
 assert.equal(stockMatches([small],unknown,priorities[0])[0].missing[0].check,true)
})
test('Domino bruger resten af en kendt pakke i forslaget uden at opfinde lager',()=>{
 const a=recipe('½ bakke à 250 g champignoner'),b=recipe('125 g champignoner'),c=recipe('150 g tomater')
 const locked={...plate(a,2,'2027-02-01'),locked:true}
 const recipes=[a,c,b]
 const preview=domino(recipes,[],[locked],['2027-02-01','2027-02-02'],priorities[1])
 assert.equal(preview[1].recipeId,b.id)
 const row=needs(recipes,preview,[])[0]
 assert.deepEqual([row.amount,row.used,row.pack],[250,0,250])
 const shelf=[item('tomater',150,'g')]
 const noSpare={...locked,servings:4}
 assert.equal(domino(recipes,shelf,[noSpare],['2027-02-01','2027-02-02'],priorities[1])[1].recipeId,c.id)
 assert.equal(shelf[0].amount,150)
})
test('Samme varenavn i vægt og rumfang giver adskilte forklaringer',()=>{
 const r=recipe('100 g mel','1 dl mel')
 const lines=sharedDetails([r],[plate(r,2,'2027-02-01'),plate(r,2,'2027-02-02')],[])
 assert.deepEqual(lines.map(x=>x.row.unit).sort(),['g','ml'])
 for(const {text,row} of lines)assert.ok(text.includes(fmt(row.total,row.unit)))
})
