// Node 24, Edge and a disposable Vite server. No profile, filesystem export or real backend.
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {initial,validate} from '../src/store.ts'
import {blank,emptyStock} from '../src/types.ts'
import {scale} from '../src/domain/kitchen.ts'

const ingredient=(name,amount,unit='g')=>({name,amount,unit,group:'',note:'',raw:''})
const recipe=(id,title,...ingredients)=>({...blank(title),id,servings:2,minutes:20,ingredients})
const stock=(id,name,amount,confirmed=true)=>({...emptyStock(),id,name,amount,confirmed,unit:'g'})
const tomato=recipe('tomato','Aftensalat',ingredient('tomat',200))
const temperature=ingredient('Temperatur',180,'°C')
assert.equal(scale({...tomato,ingredients:[temperature]},4)[0].amount,180)
assert.equal(scale(tomato,4)[0].amount,400)

const seed=validate({...initial(),updated:123,
 recipes:[
  tomato,recipe('onion','Løgsuppe',ingredient('løg',200)),
  recipe('bean','Bønner',ingredient('bønner',100)),
  recipe('salt','En knivspids',ingredient('salt',null)),
  recipe('scan','Scannet opskrift',{...ingredient('bønner',80),uncertain:true}),
  recipe('empty','Kræver ingredienser')
 ],
 stock:[{...stock('t','tomat',150),first:true},stock('l','løg',150,false),stock('b','bønner',100)]
})
const vite=await createServer({
 root:fileURLToPath(new URL('../',import.meta.url)),configFile:false,envFile:false,logLevel:'error',
 cacheDir:'node_modules/.vite-plan-design',
 define:{'import.meta.env.VITE_KITCHEN_URL':JSON.stringify('https://test.invalid')},
 server:{host:'127.0.0.1',port:0,open:false,hmr:false,watch:null}
})
let browser
try {
 await vite.listen()
 const base='http://127.0.0.1:'+vite.httpServer.address().port
 browser=await chromium.launch({channel:process.env.QA_CHANNEL||'msedge',headless:true,timeout:120000})
 const p=await browser.newPage({locale:'da-DK',timezoneId:'Europe/Copenhagen',hasTouch:true,viewport:{width:390,height:844},serviceWorkers:'block'})
 p.setDefaultTimeout(75000)
 await p.clock.setFixedTime(new Date('2026-03-25T13:00:00Z'))
 const problems=[]
 p.on('pageerror',err=>problems.push(err.message))
 await p.route('**/*',route=>{
  if(new URL(route.request().url()).origin===base)return route.continue()
  problems.push('Eksternt kald')
  return route.abort()
 })
 const button=name=>p.getByRole('button',{name,exact:true})
 const tap=async name=>button(name).tap()
 const ready=async()=>p.waitForFunction(()=>document.querySelector('footer')?.innerText.includes('Gemt på enheden'))
 async function data(value){
  await ready()
  return p.evaluate(async value=>{
   const db=await new Promise((ok,fail)=>{
    const req=indexedDB.open('bisses-koekken',1)
    req.onsuccess=()=>ok(req.result)
    req.onerror=()=>fail(req.error)
   })
   const result=await new Promise((ok,fail)=>{
    const tx=db.transaction('kitchen',value?'readwrite':'readonly')
    const store=tx.objectStore('kitchen')
    const req=value?store.put(value,'main'):store.get('main')
    tx.oncomplete=()=>ok(req.result)
    tx.onabort=()=>fail(tx.error)
   })
   db.close()
   return result
  },value)
 }
 const edit=async(id,times)=>{
  await p.locator('dialog select').selectOption(id)
  for(let n=0;n<times;n++)await tap('Flere personer')
  await tap('Tilføj til madplan')
  await p.locator('dialog').waitFor({state:'hidden'})
  await ready()
 }
 const plan=()=>p.getByRole('link',{name:'Madplan',exact:true}).tap()
 const slot=p.locator('[data-mk="MealSlot"]').filter({has:p.locator('time[datetime="2026-03-26"]')})
 const undo=()=>p.locator('footer').getByRole('button',{name:'Fortryd',exact:true}).tap()
 const amount=(name,grams)=>button('Se beregning for '+name+' '+grams+' g')
 await p.goto(base+'/#matches',{waitUntil:'domcontentloaded',timeout:180000})
 await data(seed)
 await p.reload()
 const bar=name=>p.locator('.w-match').filter({has:p.getByRole('heading',{name,exact:true})}).locator('[data-mk="MatchBar"]')
 await bar('Aftensalat').waitFor()
 assert.match(await bar('Aftensalat').innerText(),/150 g af 200 g/)
 assert.match(await bar('Aftensalat').innerText(),/Brug først/)
 for(const title of ['Aftensalat','Løgsuppe','En knivspids'])assert.equal(await bar(title).locator('progress').getAttribute('value'),'0')
 assert.match(await bar('Løgsuppe').innerText(),/Tjek hjemme/)
 assert.match(await bar('Scannet opskrift').innerText(),/Tjek opskriften/)
 assert.equal(await bar('Scannet opskrift').locator('progress').getAttribute('value'),'0')
 assert.equal(await bar('Bønner').locator('progress').getAttribute('value'),'1')
 assert.equal(await bar('Kræver ingredienser').locator('progress').count(),0)
 await tap('Kan laves nu')
 assert.deepEqual(await p.locator('.recipeCard h3').allTextContents(),['Bønner'])
 await p.getByLabel('Søg blandt retter fra lageret').fill('løgsuppe')
 await tap('Vis alle retter')
 assert.equal(await p.locator('.recipeCard').count(),6)
 assert.deepEqual(await data(),seed)
 console.log('PASS MatchBar, tom, ukendt, delvis og fuld dækning samt visning uden ændret tilstand')

 await plan()
 await slot.locator('img[src$="/box.svg"]').waitFor()
 await slot.locator('.w-day').press('Enter')
 await edit('tomato',2)
 const [first]=(await data()).meals
 assert.equal(first.date,'2026-03-26')
 assert.equal(first.servings,4)
 assert.equal(await slot.locator('img[src$="/box.svg"]').count(),0)
 await slot.locator('button[aria-pressed=false]').press('Space')
 const locked=(await data()).meals[0]
 assert.equal(locked.locked,true)
 assert.equal(await slot.locator('[aria-label^="Byt "]').count(),0)
 await tap('Se indkøbsliste')
 await amount('tomat',250).tap()
 await p.getByText('400 g',{exact:true}).first().waitFor()
 assert.match(await p.locator('main').innerText(),/150 g/)
 await tap('Tilbage til listen')
 await plan()
 await slot.locator('[aria-label^="Tilføj endnu"]').tap()
 await edit('tomato',0)
 const both=await data()
 assert.equal(both.meals.length,2)
 assert.deepEqual(both.meals[0],locked)
 assert.notEqual(both.meals[1].id,first.id)
 assert.equal(both.meals[1].date,first.date)
 assert.equal(await slot.count(),2)
 await tap('Se indkøbsliste')
 await amount('tomat',450).tap()
 await p.getByText('600 g',{exact:true}).first().waitFor()
 assert.equal(await p.getByRole('button',{name:/^Aftensalat/}).count(),2)
 await tap('Tilbage til listen')
 await tap('Tilføj vare')
 await p.getByLabel('Egen vare').fill('Filterkaffe')
 await p.locator('form').getByRole('button',{name:'Tilføj',exact:true}).tap()
 await p.getByRole('checkbox',{name:/Filterkaffe/}).check()
 await p.getByRole('checkbox',{name:/tomat/i}).check()
 const bought=await data()
 assert.deepEqual(bought.stock,seed.stock)
 assert.equal(bought.manual[0].checked,true)
 assert.deepEqual(Object.values(bought.checks),[450])
 await tap('Nulstil afkrydsninger')
 assert.deepEqual((await data()).checks,{})
 assert.equal((await data()).manual[0].checked,false)
 await undo()
 assert.deepEqual((await data()).checks,bought.checks)
 assert.deepEqual((await data()).manual,bought.manual)
 console.log('PASS 200 → 400 g, 150 g lager, 250 g indkøb, 450 g ved to måltider, forklaring, egne varer og fortrydelse')

 await plan()
 await slot.nth(1).locator('.w-day').tap()
 await p.waitForURL('**/#recipe/tomato~'+both.meals[1].id)
 await tap('Tilbage')
 await slot.nth(1).locator('button[aria-label^="Byt "]').tap()
 await tap('Fjern måltid')
 await p.locator('dialog').waitFor({state:'hidden'})
 assert.deepEqual((await data()).meals,[locked])
 await undo()
 assert.deepEqual((await data()).meals,both.meals)
 await slot.nth(1).locator('button[aria-label^="Byt "]').tap()
 await p.locator('dialog select').selectOption('onion')
 await tap('Flere personer')
 await tap('Flere personer')
 await tap('Gem ændringer')
 await p.locator('dialog').waitFor({state:'hidden'})
 await tap('Se indkøbsliste')
 await amount('løg',400).tap()
 await p.getByText(/Tjek hjemme/).first().waitFor()
 assert.match(await p.locator('main').innerText(),/0 g/)
 await tap('Tilbage til listen')
 await plan()
 await slot.nth(1).locator('button[aria-label^="Byt "]').tap()
 await button('Flere personer').focus()
 for(let n=4;n<25;n++)await p.keyboard.press('Enter')
 await tap('Gem ændringer')
 await p.locator('dialog').waitFor({state:'hidden'})
 const final=await data()
 assert.equal(final.meals[1].servings,25)
 assert.equal(final.meals[1].id,both.meals[1].id)
 assert.deepEqual(final.meals[0],locked)
 assert.deepEqual(final.stock,seed.stock)
 await p.reload()
 assert.deepEqual(await data(),final)
 for(const colorScheme of ['light','dark']){
  await p.emulateMedia({colorScheme})
  await p.waitForFunction(c=>document.documentElement.dataset.theme===c,colorScheme)
  for(const [width,height] of [[320,740],[390,844],[924,1480],[1480,924],[1366,768],[1920,1080]]){
   await p.setViewportSize({width,height})
   await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
   assert(await p.locator('[data-mk="MealSlot"] button').evaluateAll(nodes=>nodes.every(el=>el.offsetWidth>=44&&el.offsetHeight>=44)))
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1))
  }
 }
 assert.deepEqual(problems,[])
 console.log('PASS Flere retter samme dag, tastatur, lås, åbning via id, fjern, fortryd, byt, ukendt lager, >24 personer og 12 layoutkontroller')
}finally{
 await browser?.close()
 await vite.close()
}
