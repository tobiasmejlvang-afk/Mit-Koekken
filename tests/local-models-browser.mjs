// Real model loading, with local-only image processing in a fresh browser.
import {chromium} from 'playwright'
import {strict as assert} from 'node:assert'
import {resolve} from 'node:path'
const base=process.argv[2]||'http://127.0.0.1:49352/'
assert(['localhost','127.0.0.1'].includes(new URL(base).hostname)||base==='https://tobiasmejlvang-afk.github.io/Mit-Koekken/')
const food=resolve(process.argv[3]||'../../work/vision-test/food-01.jpg')
const pen=resolve(process.argv[4]||'tests/scanner-files/side1.png')
const browser=await chromium.launch({channel:'msedge',headless:true,timeout:140000})
const ctx=await browser.newContext({locale:'da-DK',viewport:{width:924,height:1480},hasTouch:true})
const p=await ctx.newPage(),issues=[]
p.setDefaultTimeout(155000)
const btn=name=>p.getByRole('button',{name,exact:true}).first()
const upload=f=>p.locator('.scanRoot input[type=file]').first().setInputFiles(f)
p.on('request',req=>{if(/^https?:/.test(req.url())&&(!req.url().startsWith(base)||req.method()!=='GET'))issues.push(req.method()+' '+new URL(req.url()).origin)})
p.on('pageerror',err=>issues.push(err.message))
const check=async locator=>{
 const err=p.locator('.scanError')
 await locator.or(err).first().waitFor()
 if(await err.count())throw Error(await err.innerText())
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2))
}
try{
 await p.goto(base+'#fridgeScan')
 await p.waitForFunction(()=>navigator.serviceWorker.controller?.state==='activated',null,{timeout:260000})
 await upload(food)
 await btn('Lynscan').click()
 await check(p.locator('.visionResult'))
 assert.equal(await p.locator('.scanStock input:checked').count(),0)
 const hits=await p.locator('.visionBox').count()
 console.log('Lynscan',hits,'boxes')
 await btn('Tag nyt billede').click()
 await ctx.setOffline(true)
 await btn('Lynscan med lup').click()
 await check(p.locator('.visionResult'))
 console.log('Lup offline',await p.locator('.visionBox').count(),'boxes')
 await ctx.setOffline(false)
 await p.evaluate(()=>location.hash='file')
 await btn('Læs etiketter lokalt').waitFor({state:'hidden'})
 await upload(pen)
 await btn('Læs hele opskriften').waitFor()
 const methods=process.argv.includes('--all')?['htr-pagep','htr-page6','htr-ink','htr-latin5','htr-small6','htr-pleias','htr-trocr']:['htr-pagep','htr-page6']
 for(const method of methods){
  await p.getByLabel('Lokal model').selectOption(method)
  await btn('Læs hele opskriften').click()
  await check(p.locator('.scanDigest'))
  const value=await p.getByLabel('Ret teksten her').inputValue()
  assert(value.trim().length>4)
  console.log(method,value.length,value.split('\n').length,'lines')
  await btn('Tilbage til sider').click()
 }
 const cached=await p.evaluate(async()=>{let names=await caches.keys(),files=await(await caches.open(names.find(v=>v.startsWith('mit-koekken-')))).keys();return files.map(f=>new URL(f.url).pathname.split('/').pop())})
 for(const name of ['rec_hw_latin.onnx','small6.onnx','hurtig.onnx'])assert(cached.includes(name),name)
 await ctx.setOffline(true)
 await p.reload()
 await upload(pen)
 await btn('Læs hele opskriften').click()
 await check(p.locator('.scanDigest'))
 assert.deepEqual(issues,[])
 console.log('PASS model checks, no photos sent, offline reload')
}finally{await browser.close()}
