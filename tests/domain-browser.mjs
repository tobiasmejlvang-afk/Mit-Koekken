// node tests/domain-browser.mjs [http://127.0.0.1:4173/Mit-Koekken/]
// No argument starts a private development server. Never open a live site.
import {chromium} from 'playwright'
import {createServer} from 'vite'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
const root=fileURLToPath(new URL('../',import.meta.url))
const target=process.argv[2]?new URL(process.argv[2]):null
if(target){
 if(!['http:','https:'].includes(target.protocol)||!['127.0.0.1','localhost','[::1]'].includes(target.hostname)
    ||target.username||target.password||target.search||target.hash||!['/','/Mit-Koekken','/Mit-Koekken/'].includes(target.pathname)){
  throw Error('Brug kun en lokal testadresse med stien / eller /Mit-Koekken/.')
 }
 if(!target.pathname.endsWith('/'))target.pathname+='/'
}
const vite=target?null:await createServer({root,configFile:false,envFile:false,cacheDir:'node_modules/.vite-domain-test',
 define:{'import.meta.env.VITE_KITCHEN_URL':JSON.stringify('https://test.invalid')},
 server:{host:'127.0.0.1',port:0,open:false,hmr:false,watch:null}})
let browser
try{
 await vite?.listen()
 const base=target??new URL('http://127.0.0.1:'+vite.httpServer.address().port+'/')
 console.log('Lokal browserprøve',base.href)
 browser=await chromium.launch({channel:process.env.QA_CHANNEL||'msedge',headless:true,timeout:120000})
 const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,locale:'da-DK',timezoneId:'Europe/Copenhagen',serviceWorkers:'block'})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.route('**/*',route=>new URL(route.request().url()).origin===base.origin?route.continue():route.abort())
 p.setDefaultTimeout(75000)
 const tap=name=>p.getByRole('button',{name,exact:true}).tap()
 const nav=name=>p.evaluate(name=>location.hash=name,name)
 const titles=()=>p.locator('.recipeCard h3').allTextContents()
 await p.goto(base.href,{timeout:180000,waitUntil:'domcontentloaded'})
 assert.equal(new URL(p.url()).pathname,base.pathname)
 await tap('Vis eksempler')
 await p.locator('.recipeCard').first().waitFor()
 await nav('cookbook')
 await p.getByRole('searchbox').fill('pizza eller pasta uden kylling')
 assert.deepEqual(await titles(),['Pizza med basilikum'])
 await tap('Uden kylling')
 assert.equal((await titles()).length,2)
 await nav('matches')
 await p.getByLabel('Søg blandt retter fra lageret').fill('suppe eller pasta uden kylling')
 await tap('Højst 25 min.')
 assert.deepEqual(await titles(),['Tomatsuppe'])
 for(const width of [320,390,820,1280,1440]){
  await p.setViewportSize({width,height:900})
  for(const zoom of ['100%','200%']){
   const overflow=await p.evaluate(async z=>{
    document.documentElement.style.fontSize=z
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
    return document.documentElement.scrollWidth-document.documentElement.clientWidth
   },zoom)
   assert.ok(overflow<=1,width+' × '+zoom+' overflows '+overflow)
  }
 }
 await tap('Ryd filtre')
 assert.equal((await titles()).length,6)
 assert.deepEqual(errors,[])
 console.log('OK · Søgning, alternativer, undtagelse, redigering, madforslag med tidsfilter, nulstilling og 10 skærmprøver i Edge.')
}finally{await browser?.close();await vite?.close()}
