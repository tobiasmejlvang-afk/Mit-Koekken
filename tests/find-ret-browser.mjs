// node tests/find-ret-browser.mjs [http://127.0.0.1:4173/Mit-Koekken/]
// Local test data only. No account, external model, real browser profile or network beyond loopback.
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright'
import {createServer} from 'vite'

const root=fileURLToPath(new URL('../',import.meta.url))
const target=process.argv[2]?new URL(process.argv[2]):null
if(target){
 assert(['localhost','127.0.0.1','[::1]'].includes(target.hostname)&&['http:','https:'].includes(target.protocol)
  &&!target.username&&!target.password&&!target.hash&&!target.search&&['/','/Mit-Koekken/'].includes(target.pathname),
  'Brug en lokal adresse med stien / eller /Mit-Koekken/.')
}
const server=target?null:await createServer({root,configFile:false,envFile:false,cacheDir:process.env.QA_CACHE_DIR||'node_modules/.vite-find-ret',
 define:{'import.meta.env.VITE_KITCHEN_URL':JSON.stringify('https://test.invalid')},
 server:{host:'127.0.0.1',port:0,open:false,hmr:false,watch:null}})
const query=' pølser, bacon og pasta'
const wanted=[/pøls/i,/bacon/i,/pasta/i]
async function stored(p){
 return p.evaluate(async()=>{
  const db=await new Promise((ok,fail)=>{
   const r=indexedDB.open('bisses-koekken')
   r.onsuccess=()=>ok(r.result)
   r.onerror=()=>fail(r.error)
  })
  const store=db.transaction('kitchen').objectStore('kitchen')
  const rows=await Promise.all(['main','history'].map(key=>new Promise((ok,fail)=>{
   const r=store.get(key)
   r.onsuccess=()=>ok(r.result)
   r.onerror=()=>fail(r.error)
  })))
  db.close()
  return rows
 })
}
function assertContents(text){
 for(const term of wanted)assert.match(text,term)
 assert.doesNotMatch(text,/champignon/i)
}
async function check(browser,base,examples){
 const context=await browser.newContext({locale:'da-DK',timezoneId:'Europe/Copenhagen',serviceWorkers:'block',
  viewport:examples?{width:1440,height:940}:{width:390,height:844},hasTouch:true,colorScheme:examples?'dark':'light',reducedMotion:'reduce'})
 const issues=[]
 try{
  await context.route('**/*',route=>{
   const r=route.request()
   if(new URL(r.url()).origin===base.origin&&r.method()==='GET')return route.continue()
   issues.push('Uventet netværkskald')
   return route.abort()
  })
  await context.routeWebSocket('**/*',socket=>{
   const url=new URL(socket.url())
   // Vite starts its own local development socket even without live reloading.
   if(server&&url.protocol==='ws:'&&url.host===base.host)return socket.connectToServer()
   issues.push('Uventet WebSocket')
   return socket.close()
  })
  const p=await context.newPage()
  p.setDefaultTimeout(75000)
  p.on('pageerror',e=>issues.push(e.message))
  const btn=name=>p.getByRole('button',{name,exact:true})
  const input=p.getByLabel('Fortæl om dine ønsker')
  const cards=p.locator('[data-mk="DishIdea"]')
  const saved=p.locator('[data-mk="DishSaved"]')
  const ready=()=>p.locator('footer').getByText(/Gemt på enheden/).waitFor()
  async function search(text){
   await input.fill(text)
   await btn('Find en ret').tap()
   await cards.first().waitFor()
  }
  async function batch(){
   const titles=await cards.evaluateAll(els=>els.map(card=>card.querySelector('h3')?.textContent?.trim()))
   assert.equal(titles.length,3)
   assert(titles.every(Boolean))
   assert.equal(new Set(titles).size,3)
   for(let i=0;i<titles.length;i++){
    const card=cards.nth(i)
    const details=card.locator('details').first()
    if(!await details.evaluate(d=>d.open))await details.locator('summary').tap()
    assertContents((await details.locator('[data-mk="IngredientRow"]').allInnerTexts()).join(' '))
    assertContents(await details.locator('ol').innerText())
    assert(await card.getByRole('button',{name:/Gennemgå forslag/}).isVisible())
   }
   return titles
  }
  await p.goto(base.href,{waitUntil:'domcontentloaded',timeout:150000})
  if(examples){
   await btn('Vis eksempler').tap()
   await p.locator('.recipeCard').first().waitFor()
  }
  await ready()
  const before=await stored(p)
  assert.equal(before[0]?.recipes.length||0,examples?6:0)
  await btn('Køkkenchefen').tap()
  await search(query)
  const first=await batch()
  const retry=btn('Prøv igen')
  const size=await retry.boundingBox()
  assert(size&&size.height>=44&&size.width>=44)
  await retry.press('Enter')
  assert.equal((await input.inputValue()).trim(),query.trim())
  const next=await batch()
  assert(!next.some(t=>first.includes(t)),'Gentagne forslag i anden runde')
  assert.deepEqual(await stored(p),before,'Søgning og nye forslag må ikke skrive i kogebogen')
  console.log(examples?'Med eksempler':'Tom kogebog',first,'→',next)
  if(!examples){
   await retry.tap()
   const third=await batch()
   assert.equal(new Set([...first,...next,...third]).size,9)
   assert.equal(await retry.count(),0)
   await btn('Forrige').tap()
   assert.deepEqual(await batch(),next)
   await retry.tap()
   await btn('Vis de første igen').tap()
   assert.deepEqual(await batch(),first)
   for(const [width,height] of [[320,740],[390,844],[924,1480],[1480,924],[1366,768],[1920,1080]]){
    await p.setViewportSize({width,height})
    for(const scale of ['100%','200%']){
     const overflow=await p.evaluate(async value=>{
      document.documentElement.style.fontSize=value
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
      return document.documentElement.scrollWidth-document.documentElement.clientWidth
     },scale)
     assert(overflow<=1,`${width} px ved ${scale} ruller vandret med ${overflow} px`)
    }
   }
   await p.evaluate(()=>document.documentElement.style.fontSize='')
   await search('kun pølser, bacon og pasta')
   assert.equal(await cards.count(),1)
   assert.equal(await retry.count(),0)
   await search('pasta med pølser til fire personer uden bacon')
   for(const card of await cards.all()){
    const details=card.locator('details').first()
    if(await details.count()&&!await details.evaluate(d=>d.open))await details.locator('summary').tap()
    assert.match(await card.innerText(),/4 pers/)
    assert.doesNotMatch(await card.innerText(),/bacon/i)
   }
   assert.deepEqual(await stored(p),before)
   for(const mode of ['Automatisk','Manuel']){
    await p.evaluate(()=>{location.hash='automation'})
    await p.getByRole('group',{name:'Køkkenchefen',exact:true}).getByRole('button',{name:mode,exact:true}).tap()
    await ready()
    const previous=await stored(p)
    await btn('Køkkenchefen').tap()
    await input.fill(query)
    if(mode==='Manuel')await btn('Find en ret').tap()
    await cards.first().waitFor()
    const start=await batch()
    await retry.tap()
    assert(!(await batch()).some(t=>start.includes(t)))
    assert.deepEqual(await stored(p),previous)
   }
  }else{
   // Open a later suggestion and persist it using the actual editor.
   await cards.nth(1).getByRole('button',{name:/Gennemgå forslag/}).tap()
   await p.locator('#title').waitFor()
   await ready()
   const [draft]=await stored(p)
   assert.deepEqual(draft.recipes,before[0].recipes)
   assert.equal(draft.drafts.length,1)
   const recipe=draft.drafts[0]
   assert.equal(recipe.title,next[1])
   assertContents(recipe.ingredients.map(i=>i.name).join(' '))
   assert(recipe.steps.length>=2)
   assertContents(recipe.steps.map(i=>i.text).join(' '))
   await btn('Gem opskrift').tap()
   await p.waitForURL('**#recipe/**')
   await ready()
   await p.reload({waitUntil:'domcontentloaded'})
   await ready()
   const persisted=await stored(p)
   assert.equal(persisted[0].drafts.length,0)
   assert.equal(persisted[0].recipes.length,7)
   assert.deepEqual(persisted[0].recipes.filter(r=>r.id!==recipe.id),before[0].recipes)
   await btn('Køkkenchefen').tap()
   await search(query)
   await saved.first().waitFor()
   assert.equal(await saved.first().locator('h3').textContent(),recipe.title,'Egen opskrift skal findes igen')
   assert.equal(await cards.count(),2)
   await saved.first().getByRole('button',{name:'Se opskrift'}).tap()
   await p.waitForURL('**#recipe/'+recipe.id)
   assert.deepEqual(await stored(p),persisted)
  }
  assert.deepEqual(issues,[])
 }finally{await context.close()}
}
let browser
try{
 await server?.listen()
 const base=target??new URL('http://127.0.0.1:'+server.httpServer.address().port+'/')
 browser=await chromium.launch({channel:process.env.QA_CHANNEL||'msedge',headless:true,timeout:140000})
 for(const examples of [false,true])await check(browser,base,examples)
 console.log('PASS',browser.version(),'to profiler, tre tilstande, nye forslag, fravalg, 12 skærmprøver, kladde og gemt opskrift')
}finally{await browser?.close();await server?.close()}
