// Count rendered, decoded and visible assets on real screens. Never pair or visit a live site.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {initial,validate} from '../src/store.ts'
import {blank,emptyStock} from '../src/types.ts'
import {parseIngredient} from '../src/domain.ts'
import {art,actions,extraActions,badges,tools,foods} from '../src/koekken/design.ts'

const base=new URL(process.argv[2]||'http://127.0.0.1:4173/')
assert(['127.0.0.1','localhost'].includes(base.hostname))
const symbols=Object.keys({...actions,...foods,...tools,...extraActions})
const expected={art:Object.keys(art),badge:Object.keys(badges),icon:symbols,
 mk:['MealSlot','PortionStepper','IngredientRow','PantryItem','MatchBar','KitchenTimer','IllustratedEmpty','TasteNote','RecipeCard','CheckAtHome']}
const found=Object.fromEntries(Object.keys(expected).map(k=>[k,new Map()]))
const dishes=['Pasta med tomat','Æbletærte','Kaffe','Surdejsbrød','Suppe','Spejlæg','Kagedej','Tærtedej','Snitning af grønt','Basilikum','Smør','Tomatsalat','Citron','Gulerødder','Chili','Champignon','Rester fra i går','Kolonialvarer','Familiens opskrift','Gulerodssuppe med chili','Mormors frikadeller']
const list='tomater chili hvidløg løg citron champignon broccoli peberfrugt kartofler avocado ærter basilikum jordbær brød parmesan smør spaghetti ris kylling rejer olie salt honning chokolade mælk'.split(' ')
const steps=['Brug kniv og skærebræt.','Find piskeriset og en kagerulle.','Brug en paletkniv og en suppeske.','Varm en stegepande på komfuret.','Sæt fadet i ovnen med ovnhandsker.','Varm i mikroovnen.','Brug en airfryer.','Kør saucen i en blender.','Kom mel i røremaskinen.','Brug et målebæger og en måleske.','Riv ost på et rivejern.','Hæld gennem et dørslag.','Ælt i en røreskål.','Rør og lad simre.','Grill i 3 minutter. Sæt et minutur.']
const recipes=dishes.map((title,i)=>({...blank(title),id:'ret-'+i,minutes:i===2?30:45,servings:2,
 favorite:i===0,ingredients:[parseIngredient('200 g spaghetti')],steps:[{text:'Servér.',photos:[]}]}))
recipes[1].originalId=recipes[0].id
recipes[0].ingredients=list.map(s=>parseIngredient('10 g '+s))
recipes[0].steps=steps.map(text=>({text,photos:[]}))
const stock=['Tomater','Ærter','Mælk'].map((name,i)=>({...emptyStock(),name,id:'vare-'+i,
 place:i===1?'Fryser':'Køleskab',date:'2027-01-03',first:i===0,confirmed:i!==2,unit:'g',amount:i===2?null:5}))
const duplicate={...recipes[0],id:'draft'}
const fixture=validate({...initial(),recipes,drafts:[duplicate],stock,updated:Date.now(),theme:'system'})
const browser=await chromium.launch({channel:'msedge',headless:true,timeout:120000})
try{
 const ctx=await browser.newContext({viewport:{width:1440,height:980},serviceWorkers:'block',locale:'da-DK',timezoneId:'Europe/Copenhagen'})
 const p=await ctx.newPage(),errors=[]
 const issues=m=>errors.push(String(m).slice(0,200))
 p.on('pageerror',issues)
 await p.route(/^https?:/,r=>new URL(r.request().url()).origin===base.origin?r.continue():(issues('external'),r.abort()))
 p.setDefaultTimeout(45000)
 await p.clock.setFixedTime(new Date('2026-12-17T11:00:00Z'))
 const goto=async route=>{
  await p.evaluate(key=>location.hash=key,route)
  await p.waitForTimeout(140)
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
 }
 async function collect(where){
  const scene=await p.evaluate(async()=>{
   await Promise.all([...document.querySelectorAll('img')].map(e=>e.decode().catch(()=>{})))
   const icons=Array.from(document.querySelectorAll('svg[data-icon]'))
   for(let i=0;i<60&&icons.some(el=>el.getBoundingClientRect().width&&!el.getBBox().width);i++)await new Promise(r=>setTimeout(r,50))
   const res={}
   for(const key of ['icon','art','badge','mk']){
    res[key]=[...document.querySelectorAll('[data-'+key+']')].filter(el=>{
     const {width:w,height:h}=el.getBoundingClientRect()
     if(w<=0||h<=0||!el.checkVisibility())return false
     if(el instanceof HTMLImageElement)return el.complete&&el.naturalWidth>0
     if(key==='icon')return el.getBBox().width>0
     return true
    }).map(e=>e.dataset[key])
   }
   return res
  })
  for(const [k,values] of Object.entries(scene))for(const id of values)
    if(expected[k].includes(id)&&!found[k].has(id))found[k].set(id,where)
 }
 async function load(data){
  await p.evaluate(d=>new Promise((ok,fail)=>{
   const open=indexedDB.open('bisses-koekken')
   open.onsuccess=()=>{
    const db=open.result,tx=db.transaction('kitchen','readwrite')
    tx.objectStore('kitchen').put(d,'main')
    tx.oncomplete=()=>{db.close();ok()}
    tx.onabort=()=>fail(tx.error)
   }
  }),data)
  await p.reload({waitUntil:'domcontentloaded'})
  await p.locator('main h1').first().waitFor()
 }
 await p.goto(base.href,{waitUntil:'domcontentloaded',timeout:120000})
 await p.locator('main').waitFor()
 for(const s of ['cookbook','fridge','plan','list','fridgeScan','add','assistant','scan','file','settings','taste']){await goto(s);await collect(s+' (tom)')}
 await goto('list')
 await p.getByRole('button',{name:'Tilføj vare',exact:true}).click()
 await collect('list (egen vare)')
 await load(fixture)
 for(const s of ['home','cookbook','fridge','matches','recipe/ret-0','version/ret-0']){await goto(s);await collect(s)}
 await goto('cookbook')
 await p.locator('.recipeCard').first().waitFor()
 assert.equal(await p.locator('.recipeCard').count(),recipes.length)
 await p.getByLabel('Søg på ret eller råvare').fill('zzingen')
 await p.getByRole('button',{name:'Ryd filtre'}).click()
 await p.locator('.recipeCard').first().waitFor()
 const loaded=await p.evaluate(()=>new Promise(ok=>{
  const q=indexedDB.open('bisses-koekken')
  q.onsuccess=()=>{const r=q.result.transaction('kitchen').objectStore('kitchen').get('main');r.onsuccess=()=>ok(r.result)}
 }))
 assert.deepEqual(loaded,fixture,'Just visiting a page must not change user data')
 await goto('editor/draft')
 await p.getByText('Mængde, gruppe og note',{exact:true}).first().click()
 await collect('editor (mængder)')
 await p.getByRole('button',{name:'Gem opskrift',exact:true}).click()
 await p.getByRole('dialog',{name:'Mulig dublet'}).waitFor()
 await collect('editor (dublet)')
 await p.keyboard.press('Escape')
 await goto('backup')
 await p.getByLabel('Vælg backupfil',{exact:true}).setInputFiles({
  name:'test.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))
 })
 await p.getByRole('dialog',{name:'Gendan en kopi'}).waitFor()
 await collect('backup (bekræftelse)')
 await p.keyboard.press('Escape')
 const state=validate({...fixture,meals:recipes.slice(0,2).map((r,i)=>({id:'day-'+i,recipeId:r.id,date:'2026-12-17',servings:3,locked:i===0})),
 cook:{id:'cook',recipe:recipes[0],servings:3,step:0,timers:[{id:'one',name:'Sauce',end:Date.parse('2026-12-17T12:05:00Z')}]}})
 await load(state)
 for(const s of ['plan','list','cook','finish']){
  await goto(s)
  await collect(s)
  if(s==='cook')assert.equal(await p.getByRole('timer',{name:'Sauce'}).innerText(),'01:05:00')
 }
 await p.getByLabel(/Restportioner i køleskabet/).first().fill('2')
 await collect('finish (rest)')
 await p.emulateMedia({colorScheme:'dark'})
 await goto('recipe/ret-0')
 await p.waitForFunction(()=>document.documentElement.dataset.theme==='dark')
 await collect('recipe (mørk)')
 // An invalid but schema-compatible thumbnail, cover and original. A broken image must settle.
 const broken='data:image/png;base64,AAAA'
 const bad={id:'bad',original:broken,src:broken,thumb:broken}
 const copy=structuredClone(fixture)
 copy.recipes[0].photos=[bad]
 copy.recipes[0].steps[0].photos=[bad]
 await load(validate(copy))
 await p.locator('.recipehero [data-art=pasta]').waitFor()
 await p.locator('.step [data-art=pasta]').waitFor()
 assert.equal(await p.locator('img[src^="data:image"]').count(),0)
 const sprite=await p.evaluate(async href=>{
  const svg=await (await fetch(href)).text()
  const xml=new DOMParser().parseFromString(svg,'image/svg+xml')
  const ids=[...xml.querySelectorAll('symbol')].map(e=>e.id)
  const host=document.createElement('div')
  host.setAttribute('aria-hidden','true')
  host.style.cssText='position:fixed;left:0;top:0;pointer-events:none;opacity:0'
  document.body.append(host)
  for(const id of ids){
    const s=document.createElementNS('http://www.w3.org/2000/svg','svg')
    s.setAttribute('class','i')
    s.setAttribute('width','24')
    s.setAttribute('height','24')
    const u=document.createElementNS(s.namespaceURI,'use')
    u.setAttribute('href',href+'#'+id)
    s.append(u);host.append(s)
  }
  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
  for(let i=0;i<150&&[...host.children].some(el=>!el.getBBox().width);i++)await new Promise(r=>setTimeout(r,100))
  const bad=[...host.children].filter(s=>!s.getBBox().width).map(s=>s.firstChild.getAttribute('href'))
  host.remove()
  return {count:ids.length,unique:new Set(ids).size,bad}
 },new URL('icons/sprite.svg',base).href)
 const missing=[]
 for(const k of Object.keys(expected)){
  console.log(k,found[k].size,JSON.stringify(Object.fromEntries(found[k])))
  missing.push(...expected[k].filter(id=>!found[k].has(id)).map(id=>k+'/'+id))
 }
 console.log('Missing',missing)
 assert.deepEqual(sprite,{count:179,unique:179,bad:[]})
 assert.deepEqual(missing,[])
 assert.deepEqual(errors,[])
 console.log('PASS 30 illustrations / 84 icons / 8 badges / 10 components and 179 sprite symbols')
}finally{await browser.close()}
