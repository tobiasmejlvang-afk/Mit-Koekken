// Temporary Edge profile, synthetic recipes and photos, no external traffic or account.
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {initial,validate} from '../src/store.ts'
import {blank,emptyStock} from '../src/types.ts'
import {parseIngredient} from '../src/domain.ts'

const root=fileURLToPath(new URL('../',import.meta.url))
const server=await createServer({
  root,configFile:false,envFile:false,cacheDir:'node_modules/.vite-design-cook',
  define:{'import.meta.env.VITE_KITCHEN_URL':JSON.stringify('https://test.invalid')},
  server:{host:'127.0.0.1',port:0,open:false,hmr:false,watch:null}
})
const dish={
  ...blank('Tomatsuppe i gryde'),id:'b',servings:2,notes:'Tilsæt basilikum.',
  ingredients:[parseIngredient('200 g tomater')],
  steps:[{text:'Rør tomaterne i gryden med en grydeske.',photos:[]}]
}
const other={...dish,id:'a',notes:'Anden udgave.'}
const seed=validate({...initial(),updated:Date.now(),recipes:[other,dish],
  meals:[{id:'slot',recipeId:dish.id,date:'2027-01-03',servings:2,locked:true}],
  stock:[{...emptyStock(),name:'tomater',unit:'g',amount:500,confirmed:true}]
})
const hash='recipe/b~slot'
let browser
try {
  await server.listen()
  const origin='http://127.0.0.1:'+server.httpServer.address().port
  browser=await chromium.launch({channel:process.env.QA_CHANNEL||'msedge',headless:true,timeout:120000})
  const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,locale:'da-DK',serviceWorkers:'block'})
  const issues=[]
  p.on('pageerror',e=>issues.push(e.message))
  await p.route('**/*',route=>{
    if(new URL(route.request().url()).origin===origin)return route.continue()
    issues.push('Uventet trafikkald')
    return route.abort()
  })
  // Count alarm requests without making a real sound or vibrating the device.
  await p.addInitScript(()=>{
    Object.defineProperty(navigator,'vibrate',{value:()=>{
      sessionStorage.setItem('test-alarms',String(1+Number(sessionStorage.getItem('test-alarms'))))
      return true
    }})
    window.AudioContext=undefined
  })
  const epoch=Date.UTC(2027,0,3,14)
  const clock=seconds=>p.clock.setFixedTime(new Date(epoch+seconds*1000))
  await clock(0)
  p.setDefaultTimeout(60000)
  const btn=name=>p.getByRole('button',{name,exact:true})
  const tap=name=>btn(name).tap()
  const field=name=>p.getByLabel(name,{exact:true})
  const navigate=page=>p.evaluate(page=>{location.hash=page},page)
  const idle=()=>p.waitForFunction(()=>document.querySelector('footer')?.innerText.includes('Gemt på enheden'))
  const database=seed=>p.evaluate(seed=>new Promise((resolve,reject)=>{
    const req=indexedDB.open('bisses-koekken')
    req.onerror=()=>reject(req.error)
    req.onsuccess=()=>{
      const db=req.result
      const tx=db.transaction('kitchen',seed?'readwrite':'readonly')
      const store=tx.objectStore('kitchen')
      const action=seed?store.put(seed,'main'):store.get('main')
      tx.oncomplete=()=>{db.close();resolve(action.result)}
      tx.onabort=()=>reject(tx.error)
    }
  }),seed)
  const saved=async()=>{await idle();return validate(await database())}
  const elapsed=name=>p.getByRole('timer',{name,exact:true}).innerText()
  const alarmCount=()=>p.evaluate(()=>Number(sessionStorage.getItem('test-alarms')))
  const fit=async()=>{
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth))
    const small=await p.locator('main :is(button,input:not([type="checkbox"]),textarea):visible').evaluateAll(nodes=>nodes.filter(el=>{
      const r=el.getBoundingClientRect()
      return r.width<44||r.height<44
    }).map(el=>el.ariaLabel||el.textContent))
    assert.deepEqual(small,[])
  }
  await p.goto(origin,{timeout:120000})
  await idle()
  await database(seed)
  await p.goto(origin+'/#'+hash)
  await p.reload()
  await tap('Start madlavning')
  const timer=async(name,min)=>{
    await field('Navn').fill(name)
    await field('Minutter').fill(min)
    await tap('Start timer')
    await btn('Sæt på pause · '+name).waitFor()
    await idle()
  }
  await timer('Sauce','2')
  await timer('Suppe','0,5')
  assert.equal(await p.locator('[data-mk="KitchenTimer"]').count(),2)
  await clock(10)
  await tap('Sæt på pause · Sauce')
  await btn('Fortsæt · Sauce').waitFor()
  const paused=(await saved()).cook
  assert.equal(paused.timers.find(t=>t.name==='Sauce').left,110000)
  assert.equal(await elapsed('Sauce'),'01:50')
  await p.setViewportSize({width:320,height:740})
  await fit()
  await navigate('plan')
  await p.locator('[role="timer"]').first().waitFor({state:'detached'})
  await clock(21)
  await navigate('cook')
  await btn('Fortsæt · Sauce').waitFor()
  await p.reload()
  await btn('Fortsæt · Sauce').waitFor()
  assert.deepEqual((await saved()).cook.timers,paused.timers)
  assert.equal(await elapsed('Sauce'),'01:50')
  assert.equal(await elapsed('Suppe'),'00:09')
  await clock(32)
  await btn('Afslut timer').waitFor()
  await idle()
  assert.equal(await alarmCount(),1)
  await p.reload()
  await btn('Afslut timer').waitFor()
  await p.waitForTimeout(1400)
  assert.equal(await alarmCount(),1)
  await tap('Start igen · Suppe')
  assert(await btn('Start igen').isDisabled())
  await field('Minutter til genstart').fill('0,25')
  await tap('Start igen')
  await btn('Sæt på pause · Suppe').waitFor()
  assert.equal(await elapsed('Suppe'),'00:15')
  await clock(49)
  await btn('Afslut timer').waitFor()
  assert.equal(await alarmCount(),2)
  await tap('Afslut timer')
  await tap('Fortsæt · Sauce')
  await btn('Sæt på pause · Sauce').waitFor()
  await clock(59)
  await tap('Sæt på pause · Sauce')
  assert.equal(await elapsed('Sauce'),'01:40')
  await tap('Fjern timer · Sauce')
  assert.equal((await saved()).cook.timers.length,0)
  console.log('PASS parallelle timere, pause, sideskift, genindlæsning, én alarm pr. udløb, genstart og fjernelse')
  await tap('Stop')
  await tap('Stop uden at registrere forbrug')
  await p.waitForURL('**#home')
  const stopped=await saved()
  assert(!stopped.cook)
  for(const key of ['recipes','meals','stock','consumed'])assert.deepEqual(stopped[key],seed[key])
  console.log('PASS stop uden forbrug')
  await navigate(hash)
  await tap('Start madlavning')
  await tap('Afslut')
  const long='Dobbelt tomater. '+('Næste gang skal tomaterne simre lidt længere. '.repeat(24)).trim()
  await p.locator('[data-mk="TasteNote"]').waitFor()
  await field('Smagsnote').fill(long)
  await p.locator('footer').getByRole('button',{name:'Skift tema'}).tap()
  const draft=await saved()
  assert.equal(draft.cook.finishNote,long)
  await p.reload()
  await field('Smagsnote').waitFor()
  assert.equal(await field('Smagsnote').inputValue(),long)
  await fit()
  await p.setViewportSize({width:1280,height:800})
  await tap('4 stjerner')
  await field('Restportioner i køleskabet').fill('2')
  await field('Bekræft forbrug fra lageret').check()
  await field('Vælg færdig ret').setInputFiles(fileURLToPath(new URL('../public/photos/pasta.webp',import.meta.url)))
  await p.getByAltText('færdig ret 1').waitFor()
  await p.getByText('Tidligere noter',{exact:true}).tap()
  await p.getByText(dish.notes,{exact:true}).waitFor()
  // Trigger twice within the same dispatch, before React gets to remove the source button.
  await btn('Gem og afslut').evaluate(el=>{el.click();el.click()})
  await p.waitForURL('**#home')
  await idle()
  await p.reload()
  const done=await saved()
  assert(!done.cook)
  assert.deepEqual(done.consumed,[draft.cook.id])
  assert.equal(done.meals[0].done,true)
  assert.deepEqual(done.recipes.find(r=>r.id===other.id),seed.recipes[0])
  const result=done.recipes.find(r=>r.id===dish.id)
  assert.equal(result.notes,dish.notes+'\n4 af 5 stjerner · '+long)
  assert.equal(result.photos.length,1)
  assert.match(result.photos[0].original,/^data:image\/webp;base64,/)
  assert.equal(done.stock.length,2)
  assert.equal(done.stock.find(x=>x.id===seed.stock[0].id).amount,300)
  assert.equal(done.stock.find(x=>x.name===dish.title+' · rester').amount,2)
  console.log('PASS lang smagsnote, foto, stjerner, restportioner, dobbelttryk, to ens opskriftsnavne og enkelt forbrug')
  await navigate('recipe/b')
  await tap('Start madlavning')
  await tap('Afslut')
  await field('Smagsnote').fill('Dobbelt tomater')
  await tap('Gem og lav min version')
  await p.waitForURL('**#version/b')
  assert.equal(await p.locator('main textarea').first().inputValue(),'Dobbelt tomater')
  const copy=await saved()
  assert.equal(copy.recipes.find(r=>r.id==='b').notes,result.notes+'\nDobbelt tomater')
  assert.equal(copy.consumed.length,2)
  assert.deepEqual(issues,[])
  console.log('PASS særskilt forløb til Min version med korrekt id og forudfyldt note')
} finally {
  await browser?.close()
  await server.close()
}
