// Run after both builds. Browser, IndexedDB, OCR and image processing are real.
// Production URLs are intercepted before navigation. The optional model is a test double.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {existsSync} from 'node:fs'
import {resolve,sep} from 'node:path'
import {initial,validate} from '../src/store.ts'
import {blank,emptyStock} from '../src/types.ts'
const browser=await chromium.launch({channel:process.env.QA_CHANNEL||'msedge',headless:true,timeout:140000})
const seed=confirmed=>validate({...initial(),updated:123,
 recipes:[{...blank('Ris med urter'),id:'ris',servings:2,minutes:20,ingredients:[{name:'ris',amount:200,unit:'g',group:'',note:'',raw:''}]}],
 stock:[{...emptyStock(),id:'t',name:'ris',amount:150,unit:'g',confirmed}],
 meals:[{id:'m',recipeId:'ris',servings:4,date:''}]
})
async function run(hosted){
 const base=hosted?'https://tobiasmejlvang-afk.github.io/Mit-Koekken/':'http://127.0.0.1:4173/'
 const root=resolve(process.env.QA_BUILD_ROOT||'.',hosted?'docs':'dist'),issues=[],calls=[]
 const context=await browser.newContext({locale:'da-DK',viewport:hosted?{width:390,height:844}:{width:924,height:1480},hasTouch:true,serviceWorkers:'block'})
 const p=await context.newPage()
 p.setDefaultTimeout(75000)
 p.on('pageerror',e=>issues.push(e.message))
 let respond='fail'
 await context.route('**/*',async r=>{
  const req=r.request(),url=req.url()
  if(!url.startsWith(base)){issues.push(new URL(url).origin);return r.abort()}
  const path=decodeURIComponent(new URL(url).pathname.slice(new URL(base).pathname.length))
  if(!hosted&&path==='api/status')return r.fulfill({json:{kitchenScan:true,sync:false,ai:false,link:false}})
  if(!hosted&&path==='api/kitchen/scan'){
   const body=req.postDataJSON()
   calls.push({kind:body.kind,count:body.images.length,consent:body.consent,jpeg:body.images.every(i=>i.startsWith('data:image/jpeg;base64,'))})
   if(respond==='fail')return r.fulfill({status:504,json:{error:'Prøven udløb'}})
   if(respond==='delay'){await new Promise(ok=>setTimeout(ok,2500))}
   const row=(text,alternative=null,image=0)=>({text,alternative,image,reasons:['Tjek tal og bogstaver.'],review:true})
   const items=body.kind==='fridge'?[row('Ris'),row('ris',null,1)]:[row('½ dl mælk','1½ dl mælk'),row('1 tsk salt','1 spsk salt')]
   return r.fulfill({json:{kind:body.kind,warnings:[],items}}).catch(()=>{})
  }
  const file=resolve(root,path||'index.html')
  if(file.startsWith(root+sep)&&existsSync(file))return r.fulfill({path:file})
  issues.push(path)
  return r.fulfill({status:404})
 })
 const seen=new Set()
 async function symbols(){
  for(const name of await p.locator('svg use[href*="#mk-ai-"]').evaluateAll(els=>els.filter(e=>e.getBoundingClientRect().width>0).map(e=>e.getAttribute('href').split('#mk-ai-')[1])))seen.add(name)
 }
 const go=async name=>p.goto(base+'#'+name)
 const btn=name=>p.getByRole('button',{name,exact:true})
 const open=async text=>p.locator('summary').filter({hasText:text}).click()
 const shot=async label=>{if(process.env.QA_OUT)await p.screenshot({path:resolve(process.env.QA_OUT,label+'.png')})}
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

 const file=async names=>p.locator('input[type=file]').first().setInputFiles(names.map(x=>resolve('tests/scanner-files/'+x+'.png')))
 const checkWidth=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
 try{
 await go('file')
 await ready()
 await file(['side1'])
 const review='Tjek håndskrift eller tryk'
 await open(review)
 await symbols()
 const consent=p.getByRole('checkbox',{name:/Brug min pc/}),send=btn('Læs på min pc')
 const input=p.getByLabel('Din aflæsning')
 if(!hosted){
  await consent.waitFor()
  assert(await send.isDisabled())
  assert.equal(calls.length,0)
  async function submit(){
   if(!await consent.isVisible())await open(review)
   assert(!await consent.isChecked())
   await consent.check()
   await send.click()
  }
  await submit()
  await p.getByText('Prøven udløb',{exact:false}).first().waitFor()
  respond='delay'
  await submit()
  await p.waitForTimeout(600)
  await btn('Afbryd').click()
  await p.waitForTimeout(2700)
  assert.equal(await input.count(),0)
  respond='ok'
  await submit()
  await input.waitFor()
  assert.equal(await input.inputValue(),'')
  assert(await btn('Godkend').isDisabled())
  await checkWidth()
  await symbols()
  await shot('linjetjek-simuleret')
  await btn('Forstør').click()
  await btn('Vis hele').click()
  await btn('1½ dl mælk').click()
  await btn('Godkend').click()
  assert.equal(await input.inputValue(),'')
  await input.fill('1 tsk salt')
  await btn('Godkend').click()
  await symbols()
  await btn('Indsæt linje efter').click()
  await symbols()
  await input.fill('Rør rundt')
  await btn('Godkend').click()
  await btn('Gennemgå opskriften →').click()
  assert.equal(await p.getByLabel('Ret teksten her').inputValue(),'1½ dl mælk\n1 tsk salt\nRør rundt')
  await go('fridgeScan')
  await file(['karton_a','karton_b'])
  await open('Tjek billedet eller brug min pc')
  await symbols()
  await consent.check()
  await send.click()
  await btn('Godkend').click()
  await btn('Godkend').click()
  await btn('Tjek mængder →').click()
  const items=p.getByRole('checkbox',{name:/Medtag vare/})
  await items.first().waitFor()
  assert.equal(await items.count(),1)
  assert(!await items.first().isChecked())
  assert.equal((await data())?.stock?.length||0,0)
  assert(calls.every(x=>x.consent&&x.jpeg&&x.count===(x.kind==='fridge'?2:1)))
  assert.equal(calls.at(-1).kind,'fridge')
  console.log('PC consent, timeout, stop, corrections and grouped suggestions OK',calls.length)
 }else{
  assert.equal(await consent.count(),0)
  await checkWidth()
  await btn('Læs på denne enhed').click()
  await input.waitFor({timeout:180000})
  await checkWidth()
  await shot('lokal-laesning')
  await btn('Tilbage uden at gemme').click()
  assert.equal(calls.length,0)
  console.log('Static Pages double OCR on printed sample without PC or external requests OK')
 }
 await data(seed(true))
 await go('cookbook')
 await p.reload()
 await open('Bedste match')
 await btn('Vælg antal personer').click()
 await btn('Flere personer').click()
 await btn('Flere personer').click()
 await p.getByText(/Du mangler 250\s*g ris/).first().waitFor()
 await checkWidth()
 await symbols()
 if(!hosted)assert.deepEqual([...seen].sort(),['compare','confirm','handwriting','print','recipe-search','retake','review','shelf','source','zoom-line'])
 await shot('match-'+(hosted?'mobil':'tablet'))
 await btn('Vis alle 24 opskriftslinks').click()
 assert.equal(await p.locator('.mkai a[target="_blank"][rel="noopener noreferrer"]').count(),24)
 await p.getByLabel(/Søg i 24 danske/).fill('pasta')
 await open('Søg videre på nettet')
 assert(await p.locator('.mkai a[href*="pasta"]').count()>0)
 await data(seed(false))
 await go('list')
 await p.reload()
 const home=p.locator('[data-mk="CheckAtHome"]')
 await home.waitFor()
 assert.match(await home.innerText(),/400\s*g/)
 await checkWidth()
 await shot('tjek-hjemme-'+(hosted?'mobil':'tablet'))
 const yes=btn('Nok hjemme'),no=btn('Mangler')
 await yes.tap()
 assert.equal(await yes.getAttribute('aria-pressed'),'true')
 await yes.tap()
 assert.equal(await yes.getAttribute('aria-pressed'),'false')
 await no.tap()
 await p.locator('footer').getByRole('button',{name:'Fortryd',exact:true}).click()
 assert.equal(await no.getAttribute('aria-pressed'),'false')
 await yes.tap()
 await ready()
 await p.reload()
 await yes.waitFor()
 assert.equal(await yes.getAttribute('aria-pressed'),'true')
 const state=await data()
 assert.equal(state.stock[0].amount,150)
 assert.equal(state.stock[0].confirmed,false)
 await go('cookbook')
 await btn('Tilføj favorit, Ris med urter').click()
 await btn('Fjern favorit, Ris med urter').waitFor()
 await ready()
 await go('list')
 await yes.waitFor()
 assert.equal(await yes.getAttribute('aria-pressed'),'true')
 await btn('Ret mængde').click()
 await p.getByLabel('Jeg har bekræftet restmængden').check()
 await btn('Gem råvare').click()
 await p.waitForURL(/#list$/)
 await ready()
 await p.getByText(/250\s*g/).first().waitFor()
 assert.equal(await home.count(),0)
 const changed=await data()
 assert(!Object.keys(changed.checks).some(k=>k.startsWith('home:')))
 assert.equal(changed.recipes[0].favorite,true)
 assert.equal(changed.stock[0].confirmed,true)
 assert.deepEqual(issues,[])
 console.log(hosted?'Pages':'Windows','amounts, links, home answers and reload OK')
 }catch(e){console.error(p.url(),(await p.locator('body').innerText()).slice(-1550),issues);throw e}
 finally{await context.close()}
}
try{
 for(const target of process.argv.slice(2).length?process.argv.slice(2):['dist','docs'])await run(target==='docs')
}finally{await browser.close()}
