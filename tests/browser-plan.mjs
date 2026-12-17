// Run against a locally started app in an isolated profile.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const url=process.argv[2]||'http://127.0.0.1:4173'
if(!['localhost','127.0.0.1','[::1]'].includes(new URL(url).hostname))throw Error('Kun lokal prøveadresse tilladt.')
const browser=await chromium.launch({channel:process.env.QA_CHANNEL||'msedge',headless:true})
try{
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,locale:'da-DK',timezoneId:'Europe/Copenhagen',serviceWorkers:'block'})
 const warnings=[]
 page.on('pageerror',err=>warnings.push(err.message))
 page.setDefaultTimeout(45000)
 const button=name=>page.getByRole('button',{name,exact:true})
 const tap=async name=>button(name).tap()
 const ready=async()=>page.waitForFunction(()=>document.querySelector('footer')?.innerText.includes('Gemt på enheden'))
 const get=async()=>{await ready();return await page.evaluate(async()=>{
  const db=await new Promise((ok,fail)=>{const req=indexedDB.open('bisses-koekken');req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error)})
  const data=await new Promise((ok,fail)=>{const req=db.transaction('kitchen').objectStore('kitchen').get('main');req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error)})
  db.close()
  return data
 })}
 await page.goto(url)
 await tap('Vis eksempler')
 await page.locator('.recipeCard').first().waitFor()
 await page.getByRole('link',{name:'Madplan',exact:true}).tap()
 assert.ok(await page.locator('.w-title small').evaluate(x=>x.clientWidth>150), 'Ugedato skal kunne læses på mobil')
 if(process.env.QA_IMAGE_PLAN)await page.screenshot({path:process.env.QA_IMAGE_PLAN})
 await tap('Næste uge')
 await page.locator('.w-day').first().tap()
 await page.locator('dialog select').selectOption('demo-risotto')
 await tap('Flere personer')
 await tap('Tilføj til madplan')
 await page.locator('dialog').waitFor({state:'hidden'})
 await page.locator('.w-actions button[aria-pressed=false]').first().tap()
 const initial=await get()
 assert.equal(initial.meals[0].servings,3)
 assert.equal(initial.meals[0].locked,true)
 await tap('Køleskabsdomino')
 await page.locator('select').first().selectOption({label:'Mere variation'})
 await page.locator('.w-choice input').first().uncheck()
 await tap('Gem forslag i madplanen')
 await page.locator('.w-day').first().waitFor()
 let after=await get()
 assert.equal(after.meals.length,6)
 assert.deepEqual(initial.meals[0],after.meals.find(x=>x.id===initial.meals[0].id))
 assert.deepEqual(initial.stock,after.stock)
 await page.locator('.w-actions [aria-label^="Byt "]').first().tap()
 await page.locator('dialog select').selectOption('demo-suppe')
 await tap('Gem ændringer')
 await page.locator('dialog').waitFor({state:'hidden'})
 after=await get()
 assert.ok(after.meals.some(m=>m.recipeId==='demo-suppe'))
 assert.deepEqual(initial.meals[0],after.meals.find(x=>x.id===initial.meals[0].id))
 await page.reload()
 await page.locator('.w-day').first().waitFor()
 assert.deepEqual((await get()).meals,after.meals)
 await tap('Se indkøbsliste')
 await page.locator('button[aria-label^="Se beregning"]').first().waitFor()
 console.log('OK · Mobilberøring, plan, uge, portionsvalg, lås, fravalg, bytte, lager, genstart og indkøb')
 for(const route of ['plan','domino','matches','recipe/demo-pasta','list']){
  for(const size of [320,390,640,800,820,1280]){
   await page.setViewportSize({width:size,height:900})
   await page.evaluate(route=>{location.hash=route;document.documentElement.style.fontSize='200%'},route)
   await page.waitForFunction(()=>!!document.querySelector('main h1'))
   const overflow=await page.evaluate(async()=>{
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))
    return document.documentElement.scrollWidth-document.documentElement.clientWidth
   })
   assert.ok(overflow<=1,route+' ved '+size+' px og 200 % grundskrift har '+overflow+' px overløb')
  }
 }
 assert.equal(warnings.length,0)
 console.log('OK · 30 prøver med 200 % grundskrift i fem visninger ved 320, 390, 640, 800, 820 og 1280 CSS-pixel. Ingen browserfejl.')
}finally{await browser.close()}
