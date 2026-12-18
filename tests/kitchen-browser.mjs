// Isolated Edge test with no external services and no existing profile.
import {chromium} from 'playwright'
import {createServer} from 'vite'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'

const root=fileURLToPath(new URL('../',import.meta.url))
const vite=await createServer({root,configFile:false,envFile:false,cacheDir:'node_modules/.vite-kitchen-test',
  define:{'import.meta.env.VITE_KITCHEN_URL':JSON.stringify('https://test.invalid')},
  server:{host:'127.0.0.1',port:0,open:false,hmr:false,watch:null}})
let browser
try{
 await vite.listen()
 const base='http://127.0.0.1:'+vite.httpServer.address().port
 browser=await chromium.launch({channel:process.env.QA_CHANNEL||'msedge',headless:true,timeout:90000})
 const p=await browser.newPage({viewport:{width:820,height:1180},hasTouch:true,locale:'da-DK',timezoneId:'Europe/Copenhagen',serviceWorkers:'block'})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort())
 p.setDefaultTimeout(45000)
 const btn=name=>p.getByRole('button',{name,exact:true})
 const tap=name=>btn(name).tap()
 const idle=()=>p.waitForFunction(()=>document.querySelector('footer')?.innerText.includes('Gemt på enheden'))
 await p.goto(base,{timeout:90000})
 await tap('Vis eksempler')
 await p.locator('.recipeCard').first().waitFor()
 await idle()
 await p.evaluate(()=>new Promise((resolve,reject)=>{
  const req=indexedDB.open('bisses-koekken')
  req.onsuccess=()=>{
   const db=req.result,tx=db.transaction('kitchen','readwrite'),os=tx.objectStore('kitchen'),read=os.get('main')
   tx.oncomplete=()=>{db.close();resolve()}
   tx.onabort=()=>reject(tx.error)
   read.onsuccess=()=>{
    const d=read.result
    d.mode['Indkøb']='Manuel'
    d.meals=[{id:'prove',recipeId:'demo-risotto',servings:2,locked:true,date:'2027-01-03'}]
    os.put(d,'main')
   }
  }
 }))
 await p.reload()
 await p.locator('main h1').first().waitFor()
 await p.evaluate(()=>location.hash='recipe/demo-risotto~prove')
 await tap('Medtag madplanen på listen')
 assert.equal(await p.getByLabel('Medtag madplanen',{exact:true}).isChecked(),true)
 await p.getByRole('checkbox',{name:/champignoner/i}).check()
 await p.getByRole('button',{name:/Svamperisotto.*pers/}).tap()
 await tap('Start madlavning')
 await p.getByLabel('Navn',{exact:true}).fill('Simre')
 await p.getByLabel('Minutter',{exact:true}).fill('5')
 await tap('Start timer')
 await tap('Sæt på pause · Simre')
 await btn('Fortsæt · Simre').waitFor()
 const paused=await p.getByRole('timer').innerText()
 await idle()
 await p.reload()
 await btn('Fortsæt · Simre').waitFor()
 assert.equal(await p.getByRole('timer').innerText(),paused)
 await tap('Fortsæt · Simre')
 await btn('Sæt på pause · Simre').waitFor()
 await p.evaluate(()=>location.hash='list')
 await tap('I gang')
 for(let i=0;i<3;i++)await tap('Næste trin')
 await tap('Afslut')
 await tap('Gem og afslut')
 await p.locator('main .homeHero').waitFor()
 await idle()
 await p.evaluate(()=>location.hash='recipe/demo-risotto')
 await tap('På listen')
 assert.equal(await p.getByRole('checkbox',{name:/champignoner/i}).isChecked(),false)
 assert.deepEqual(errors,[])
 console.log('OK · Manuel liste, låst måltid, timerpause på tværs af genstart, tilbage til madlavning og frisk vare uden gammelt kryds.')
}finally{
 await browser?.close()
 await vite.close()
}
