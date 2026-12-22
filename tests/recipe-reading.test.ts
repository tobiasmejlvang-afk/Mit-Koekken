import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as parser from '../src/domain/parse.ts'
import {initial,validate} from '../src/store.ts'

const values=(s:string)=>{const i=parser.parseIngredient(s);return [i.amount,i.unit,i.name]}
const recipe=parser.parseRecipe

test('Mellemrum efter aflæsning ændrer ikke decimaltal eller kildetekst',()=>{
 for(const s of ['1 , 5 dl mælk','1, 5dl mælk','1 . 5 dl mælk','1 1 / 2 dl mælk','1 ¹⁄₂ dl mælk','1\u202f½dl mælk','1½ dI mælk']){
  assert.deepEqual(values(s),[1.5,'dl','mælk'],s)
  assert.equal(parser.parseIngredient(s).raw,s)
 }
 assert.deepEqual(values('1l mælk'),[1,'l','mælk'])
 assert.deepEqual(values('1 d l fløde'),[1,'dl','fløde'])
 assert.deepEqual(values('2 spsk . olie'),[2,'spsk.','olie'])
 assert.deepEqual(values('1 tsk.salt'),[1,'tsk.','salt'])
})

test('Forvrængede tal giver ingen mængde ved delvis læsning',()=>{
 for(const s of ['1O0 g mel','2O g gær','l00 g mel','2?0 g mel','1/0 dl mælk','1/ dl fløde','1,? dl mælk','1 1/0 dl mælk','1 - ? dl mælk','2 % dl mælk','1/2? dl mælk','1O0g mel','1,5O dl mælk','2|0 g smør','1 0 0 g smør']){
  const i=parser.parseIngredient(s)
  assert.equal(i.amount,null,s)
  assert.equal(i.uncertain,true,s)
  assert.equal(i.raw,s)
 }
 assert.deepEqual(values('2 æg'),[2,'','æg'])
 assert.deepEqual(values('1 løg'),[1,'','løg'])
 assert.deepEqual(values('2 l vand'),[2,'l','vand'])
})

test('Tid og portioner kan stå i samme hovedlinje eller efter feltetiketter',()=>{
 const r=recipe('Lun tomatsuppe\nTIL 4 PERSONER  |  ARBEJDSTID: 10 MIN.  |  TILBEREDNING: 25 MIN.  | I ALT 35 MIN.\nIngredienser\n1 dåse tomater\nSådan gør du\nBlend suppen.')
 assert.deepEqual([r.title,r.servings,r.prep,r.minutes],['Lun tomatsuppe',4,10,35])
 const p=recipe('Majsboller\nAntal personer: 6\nForberedelsestid: 15 min. · Bagetid: 20 min.\nIngredienser\n200 g mel')
 assert.deepEqual([p.servings,p.prep,p.minutes],[6,15,35])
 const t=recipe('Frokostsalat\nIngredienser til 4 personer:\n2 avocadoer\nSådan gør du:\nSkær dem i tern.')
 assert.equal(t.servings,4)
 assert.equal(t.ingredients.length,1)
})

test('Usikkert antal personer eller tid kræver brugerens valg',()=>{
 for(const heading of ['4–6 personer','4 - 6 pers.','Til 2 eller 3 personer','Portioner: 2-4']){
  const s='Suppe\n'+heading+'\nIngredienser\n1 løg'
  const r=recipe(s)
  assert.equal(r.servings,null,heading)
  assert.equal(r.ingredients.length,1)
  assert.ok(parser.readRecipe(s).warnings.some(w=>w.line===1))
 }
 const s='Suppen\nTid: 15–20 min.\nIngredienser\n1 løg'
 const p=parser.readRecipe(s)
 assert.equal(p.recipe.minutes,null)
 assert.ok(p.warnings.some(w=>w.line===1))
})

test('Sektionsnavne med OCR-varianter og dekorative overskrifter',()=>{
 const s='**Koldskål**\n4 pers.\nINGREDlENSER:\n2 æg\n2 , 5 dl kærnemælk\nFREMGANGSMADE\n1.Pisk æggene. 2.Tilsæt kærnemælk.\nTIP: Server kold.'
 const r=recipe(s)
 assert.equal(r.title,'Koldskål')
 assert.deepEqual(r.ingredients.map(i=>[i.amount,i.unit,i.name]),[[2,'','æg'],[2.5,'dl','kærnemælk']])
 assert.deepEqual(r.steps.map(i=>i.text),['Pisk æggene.','Tilsæt kærnemælk.'])
 assert.equal(r.notes,'Server kold.')
 assert.equal(r.sourceText,s)
})

test('Råvarer er ikke kommandoer, og tydelige grupper bevares',()=>{
 const r=recipe('Piskefløde med bær\nDet skal du bruge\nTil cremen:\n2 dl fløde\nPiskefløde efter behov\nTil pynt:\nRørsukker\nHakkede nødder\nSådan gør du\nPisk fløden.')
 assert.equal(r.title,'Piskefløde med bær')
 assert.deepEqual(r.ingredients.map(i=>i.group),['Til cremen','Til cremen','Til pynt','Til pynt'])
 assert.deepEqual(r.steps.map(i=>i.text),['Pisk fløden.'])
})

test('En linje med flere varer bevarer komma, decimal og note',()=>{
 const r=recipe('Brød\nIngredienser: 2, 5 dl mælk, 150 g mel • 1 tsk. salt\n1 løg, finthakket\nSådan gør du: Rør sammen.')
 assert.deepEqual(r.ingredients.map(i=>[i.amount,i.name]),[[2.5,'mælk'],[150,'mel'],[1,'salt'],[1,'løg']])
 assert.equal(r.ingredients[3].note,'finthakket')
})

test('Linjeskift i råvarer og nummererede trin spores helt tilbage til originalen',()=>{
 const text='Scones\r\n\r\nIngredienser:\r\n200\r\ng hvede-\r\nmel\r\n1½ dl\r\nmælk\r\n1 dåse hakkede\r\ntomater\r\nFremgangsmåde:\r\n1. Rør mel og\r\nmælk sammen.\r\n2. Bag i ovnen ved\r\n200 °C i 15 minutter.'
 const p=parser.readRecipe(text),r=p.recipe
 assert.equal(r.sourceText,text)
 assert.deepEqual(r.ingredients.map(i=>[i.amount,i.unit,i.name]),[[200,'g','hvedemel'],[1.5,'dl','mælk'],[1,'dåse','hakkede tomater']])
 assert.deepEqual(p.ingredientLines,[[3,4,5],[6,7],[8,9]])
 assert.deepEqual(r.steps.map(i=>i.text),['Rør mel og mælk sammen.','Bag i ovnen ved 200 °C i 15 minutter.'])
 assert.deepEqual(p.stepLines,[[11,12],[13,14]])
 assert.equal(r.minutes,null)
 assert.ok(!r.steps[1].uncertain)
})

test('To spalter med tydelige trinnumre blandes ikke sammen',()=>{
 const s='Grød\nIngredienser    Fremgangsmåde\n100 g havregryn    1. Kog gryn og vand.\n2 dl vand          2. Smag til.\n½ tsk. salt        3. Servér varm.'
 const p=parser.readRecipe(s)
 assert.deepEqual(p.recipe.ingredients.map(i=>i.name),['havregryn','vand','salt'])
 assert.deepEqual(p.recipe.steps.map(i=>i.text),['Kog gryn og vand.','Smag til.','Servér varm.'])
 assert.deepEqual(p.ingredientLines,[[2],[3],[4]])
 assert.deepEqual(p.stepLines,[[2],[3],[4]])
})

test('Nummererede trin, ingrediensintervaller og ovntemperatur holdes adskilt',()=>{
 const r=recipe('Brød\nIngredienser\n2–3 dl vand\n1 tsk. salt\nFremgangsmåde\n1)Ælt dejen. 2) Lad den hvile 10 min. 3) Bag ved 2O0 °C.\n4. Afkøl brødet.')
 assert.deepEqual(r.ingredients.map(i=>[i.amount,i.max]),[[2,3],[1,undefined]])
 assert.equal(r.steps.length,4)
 assert.ok(r.steps[2].uncertain)
 assert.equal(r.minutes,null)
})

test('Store fejltal, ufuldstændige linjer og tom tekst kan stadig gemmes som kladde',()=>{
 const p=parser.readRecipe('Brød\nIngredienser\n'+'9'.repeat(500)+' g mel\n20 g\nSådan gør du\nBag ved __ °C.')
 assert.equal(p.recipe.ingredients[0].amount,null)
 assert.equal(p.recipe.ingredients[1].name,'')
 assert.ok(p.warnings.some(w=>w.line===2))
 assert.ok(p.warnings.some(w=>w.line===3))
 assert.ok(p.warnings.some(w=>w.line===5))
 validate({...initial(),drafts:[p.recipe]})
 assert.equal(recipe('').ingredients.length,0)
})

test('Beskadigede tal holdes adskilt fra læselige enheder og varenavne',()=>{
 for(const s of ['1O0 g mel','2?0 g mel','l00 g mel','1/0 g mel']){
  assert.deepEqual(values(s),[null,'g','mel'])
 }
 const r=recipe('Pandekager\nIngredienser\n1) 2. 5 dl vand\n2) 1 æg\nTilberedning: Steg pandekagerne i 2 min.')
 assert.deepEqual(r.ingredients.map(i=>[i.amount,i.name]),[[2.5,'vand'],[1,'æg']])
 assert.equal(r.steps[0].text,'Steg pandekagerne i 2 min.')
 assert.equal(r.minutes,null)
})

test('Flad PDF-tekst med tydelige overskrifter beholder kildehenvisninger',()=>{
 const line='Boller · 4 pers. · 30 min. Ingredienser: 2 dl mælk, 150 g mel Fremgangsmåde: 1. Rør dejen. 2. Form bollerne. Tip: Servér lune.'
 const p=parser.readRecipe(line),r=p.recipe
 assert.equal(r.title,'Boller')
 assert.equal(r.minutes,30)
 assert.equal(r.servings,4)
 assert.deepEqual(r.ingredients.map(i=>i.name),['mælk','mel'])
 assert.deepEqual(r.steps.map(s=>s.text),['Rør dejen.','Form bollerne.'])
 assert.deepEqual(p.ingredientLines,[[0],[0]])
 assert.deepEqual(p.stepLines,[[0],[0]])
 assert.equal(r.notes,'Servér lune.')
 assert.equal(r.sourceText,line)
})
