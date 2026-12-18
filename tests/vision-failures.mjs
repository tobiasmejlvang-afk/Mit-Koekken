// Run from the repository with a local Windows build and an isolated Edge profile.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
const url=new URL(process.argv[2]||'http://127.0.0.1:4173/')
assert(['127.0.0.1','localhost'].includes(url.hostname))
const browser=await chromium.launch({channel:'msedge',headless:true,timeout:120000})
try{
 const ctx=await browser.newContext({serviceWorkers:'block'})
 const p=await ctx.newPage()
 const errors=[]
 p.on('pageerror',err=>errors.push(err.message))
 let calls=0,release,started
 const pending=new Promise(done=>{release=done})
 const loaded=new Promise(done=>{started=done})
 await ctx.route('**/*',async r=>{
   const u=new URL(r.request().url())
   if(u.origin!==url.origin||r.request().method()!=='GET'){errors.push(u.origin);return r.abort()}
   if(!u.pathname.endsWith('/mobile.onnx'))return r.continue()
   calls++
   if(calls===1){
     started()
     await pending
     return r.abort().catch(()=>{})
   }
   if(calls===2)return r.fulfill({status:200,body:'invalid weights'})
   return r.continue()
 })
 p.setDefaultTimeout(105000)
 const press=t=>p.getByRole('button',{name:t,exact:true}).click()
 await p.goto(url.href+'#fridgeScan')
 await p.locator('.scanRoot input[type=file]').setInputFiles(resolve(process.env.VISION_DIR||'../../work/vision-test',process.argv[3]||'food-02.jpg'))
 await p.locator('.scanPage').waitFor()
 await press('Nærbillede')
 await press('Genkend råvarer')
 await Promise.race([loaded,p.waitForTimeout(60000).then(()=>{throw Error('Missing model request')})])
 await press('Afbryd')
 release()
 assert.equal(await p.locator('.visionResult').count(),0)
 await press('Genkend råvarer')
 await p.getByRole('alert').filter({hasText:'Billedgenkendelsen kunne ikke starte'}).waitFor()
 assert.equal(await p.locator('.visionResult').count(),0)
 await press('Genkend råvarer')
 await p.locator('.visionResult .visionBox').first().waitFor()
 assert.equal(await p.locator('.scanStock input[type=checkbox]:checked').count(),0)
 assert.equal(calls,3)
 assert.deepEqual(errors,[])
 console.log('PASS cancellation, corrupt download rejected, no false results, retry, no outgoing uploads.')
}finally{await browser.close()}
