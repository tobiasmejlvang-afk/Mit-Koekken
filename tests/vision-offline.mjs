// Test the production service worker without making any kitchen API calls or using existing data.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
const base=new URL(process.argv[2]||'http://127.0.0.1:4173/')
assert(['localhost','127.0.0.1'].includes(base.hostname)||base.href==='https://tobiasmejlvang-afk.github.io/Mit-Koekken/')
const folder=process.env.VISION_DIR||'../../work/vision-test'
const expected=JSON.parse(readFileSync(resolve(folder,'expected.json')))
const food=expected.find(x=>x.file===(process.argv[3]||'food-01.jpg'))
const b=await chromium.launch({channel:'msedge',headless:true,timeout:140000})
const ctx=await b.newContext({locale:'da-DK',viewport:{width:1440,height:940}})
const errors=[]
ctx.on('request',req=>{
  if(req.method()!=='GET'||(!req.url().startsWith(base.href)&&/^https?:/.test(req.url())))errors.push(req.method()+' '+req.url().slice(0,100))
})
const p=await ctx.newPage()
const button=name=>p.getByRole('button',{name,exact:true})
const shot=async n=>{if(process.env.VISION_SHOTS)await p.screenshot({path:resolve(process.env.VISION_SHOTS,n+'.png'),fullPage:true,timeout:90000})}
p.setDefaultTimeout(125000)
p.on('pageerror',e=>errors.push(e.message))
try{
 await p.goto(base.href+'#fridgeScan',{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>navigator.serviceWorker.controller!==null,null,{timeout:210000})
 const files=await p.evaluate(async()=>{
    const k=(await caches.keys()).find(k=>k.startsWith('mit-koekken-'))
    const c=await caches.open(k)
    const v=(await c.keys()).filter(q=>q.url.includes('/vision/')).map(q=>q.url.split('/').pop())
    return {k,v}
 })
 console.log(files)
 for(const name of ['mobile.onnx','fridge.onnx','produce.bin','worker.mjs','imagenet.bin','regions.mjs','info.html','ort-wasm-simd-threaded.wasm'])assert(files.v.includes(name))
 await ctx.setOffline(true)
 await p.reload({waitUntil:'domcontentloaded'})
 await p.locator('.visionModes').waitFor()
 await shot('start')
 const input=p.locator('.scanRoot input[type=file]')
 await input.setInputFiles(resolve(folder,food.file))
 await p.locator('.scanPage').waitFor()
 await button('Nærbillede').click()
 await button('Genkend råvarer').click()
 await p.locator('.visionResult').waitFor()
 const item=await p.locator('.scanStock input[aria-label^="Råvare"]').first().inputValue()
 assert(food.expected.includes(item),item)
 await shot('result')
 await button('Undersøg én vare på fotoet').click()
 await p.locator('.cropTarget').press('ArrowRight')
 await p.locator('.visionResult input[type=range]').press('End')
 await button('Undersøg udsnit').click()
 await p.locator('.visionResult [role=status]').filter({hasText:/Forslag til udsnittet|Intet sikkert forslag/}).first().waitFor()
 const add=p.getByRole('button',{name:/Vis .+ i udvalget/})
 if(await add.count()){
   await add.click()
   if(await p.locator('.visionMarks button').count()===1)assert.equal(await p.locator('.visionBox').count(),1)
 }
 else await button('Annullér').click()
 await p.setViewportSize({width:390,height:844})
 await shot('mobile')
 await button('Tag nyt billede').click()
 await button('Flere varer').click()
 await button('Genkend råvarer').click()
 await p.locator('.visionResult').waitFor()
 console.log('Offline results',item,await p.locator('.visionMarks').innerText())
 await p.goto(new URL('vision/info.html',base).href)
 await p.getByRole('heading',{name:'Sådan ser appen råvarer'}).waitFor()
 assert.deepEqual(errors,[])
 console.log('PASS offline startup, two local models, crop interaction, credits and privacy.')
}finally{await b.close()}
