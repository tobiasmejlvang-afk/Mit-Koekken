// Separate empty profile. Public GETs, no private pairing and no real kitchen writes.
import {chromium} from 'playwright'
import {readFileSync,existsSync} from 'node:fs'
import {resolve,sep} from 'node:path'
import {strict as assert} from 'node:assert'
const mode=process.argv[2]||'windows'
const live=mode==='pages',local=mode==='windows',base=local?'http://127.0.0.1:49354/':'https://tobiasmejlvang-afk.github.io/Mit-Koekken/'
const server=JSON.parse(readFileSync('src/recipe-public.json','utf8')).url
const browser=await chromium.launch({channel:'msedge',headless:true,timeout:120000})
const errors=[],requests=[]
try{
 const ctx=await browser.newContext({locale:'da-DK',viewport:local?{width:1366,height:840}:{width:1480,height:924},hasTouch:!local,serviceWorkers:live?'allow':'block'})
 const p=await ctx.newPage()
 p.setDefaultTimeout(45000)
 p.on('pageerror',e=>errors.push(e.message))
 p.on('request',req=>{
  if(req.method()!=='POST')return
  assert([server,base+'api/link'].includes(req.url()))
  assert(!req.headers()['x-kitchen-key'])
  assert.deepEqual(Object.keys(req.postDataJSON()),['url'])
  requests.push(req.postDataJSON().url)
 })
 if(!live&&!local)await ctx.route('**/*',async r=>{
  const u=r.request().url()
  if(u===server)return r.continue()
  if(!u.startsWith(base))return r.abort()
  const file=resolve('docs',decodeURIComponent(u.slice(base.length).split('?')[0])||'index.html')
  if(!file.startsWith(resolve('docs')+sep)||!existsSync(file))return r.abort()
  await r.fulfill({path:file})
 })
 const btn=(name)=>p.getByRole('button',{name,exact:true}).first()
 const get=async()=>p.evaluate(()=>new Promise((ok,fail)=>{
   const q=indexedDB.open('bisses-koekken',1)
   q.onsuccess=()=>{const t=q.result.transaction('kitchen').objectStore('kitchen').get('main');t.onsuccess=()=>{ok(t.result);q.result.close()};t.onerror=fail}
 }))
 const field=p.getByLabel('Link til opskrift',{exact:true})
 const jump=async(hash)=>{await p.evaluate(h=>location.hash=h,hash);await p.waitForURL(u=>u.hash==='#'+hash)}
 const width=async()=>{await p.waitForTimeout(200);assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2))}
 const log=async()=>{await p.locator('footer').getByText(/Gemt på enheden/).waitFor();await width();return get()}
 const load=async link=>{await field.fill(link);await btn('Hent opskrift').click()}
 const imported=async(title,n)=>{
   await p.waitForFunction(()=>location.hash.startsWith('#recipe/')||document.querySelector('[role=alert]'))
   if(!p.url().includes('#recipe/'))throw Error(await p.locator('[role=alert]').first().innerText())
   const d=await log(),r=d.recipes.find(x=>x.title===title)
   assert(r,'Missing recipe '+title)
   assert(r.ingredients.length>=n);assert(r.steps.length>0&&r.steps.every(x=>x.text));assert(r.source.startsWith('http')&&r.sourceText.includes('Ingredienser'))
   console.log(mode,title,r.ingredients.length,r.steps.length,r.servings,r.minutes)
   return r
 }
 try{
 await p.goto(base+'#add')
 await p.getByRole('button',{name:/Hent fra et link/}).click()
 await field.waitFor()
 await width()
 await load('Se her https://www.valdemarsro.dk/pandekager/?utm_source=prøve#recipe')
 const r=await imported('Pandekager',8)
 assert.equal(r.servings,null);assert.match(r.notes,/8 stk/);assert.equal(r.minutes,60)
 assert(!requests.at(-1).includes('?'))
 assert(r.ingredients.some(i=>i.amount===.5))
 await p.reload();await p.locator('main h1').first().waitFor()
 assert.equal((await get()).recipes.filter(x=>x.id===r.id).length,1)
 await jump('link')
 await p.setViewportSize({width:390,height:844})
 await load('valdemarsro.dk/pandekager/')
 await btn('Åbn eksisterende').waitFor()
 await width()
 await btn('Åbn eksisterende').click();await p.waitForURL('**#recipe/*')
 assert.equal((await get()).recipes.filter(x=>x.title===r.title).length,1)
 console.log('PASS automatic import, reload, duplicate and tracking removal')
 await jump('link')
 await load('www.arla.dk/opskrifter/lasagne/')
 const lasagne=await imported('Lasagne',12)
 assert.equal(lasagne.servings,4);assert.equal(lasagne.minutes,60)
 await jump('link');await p.getByLabel('Gem direkte i kogebogen').uncheck()
 await load('https://madensverden.dk/frikadeller/')
 await p.locator('#title').waitFor()
 await log()
 assert.equal((await get()).drafts[0].title,'Frikadeller')
 await btn('Gem opskrift').click()
 const balls=await imported('Frikadeller',5)
 assert.match(balls.notes,/12 frikadeller/)
 await jump('link')
 await load('https://127.0.0.1/private')
 await p.locator('[role=alert]').first().waitFor()
 await btn('Indsæt tekst med kilde').click()
 await field.fill('https://example.org/suppe')
 await p.getByLabel('Opskriftstekst').fill('Min suppe\nIngredienser\n1 dl vand\nFremgangsmåde\nKog vandet.')
 await btn('Gennemgå udkast').click()
 await btn('Bekræft og redigér').click()
 await p.locator('#title').waitFor()
 await log()
 assert.equal((await get()).drafts[0].source,'https://example.org/suppe')
 await jump('link')
 await ctx.setOffline(true)
 await load('https://www.arla.dk/opskrifter/lasagne/')
 await p.getByRole('alert').filter({hasText:'offline'}).waitFor()
 await ctx.setOffline(false)
 assert.equal((await get()).recipes.filter(x=>x.source?.includes('https://')).length,3)
 assert.deepEqual(errors,[])
 console.log('PASS draft, save, fallback, offline, private URL rejection, no private credentials')
 }catch(e){console.error(p.url(),(await p.locator('body').innerText({timeout:4000}).catch(()=>'' )).slice(0,420),errors);throw e}
} finally{await browser.close()}
