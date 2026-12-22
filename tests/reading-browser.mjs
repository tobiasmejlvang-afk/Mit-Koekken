// Run from the project root after the Pages build. The synthetic PDF is local.
// Optional --public uses a blank browser profile and an offline, previously installed PWA.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {resolve,sep} from 'node:path'
import {readFileSync,existsSync} from 'node:fs'
const root=resolve('docs'),base='https://tobiasmejlvang-afk.github.io/Mit-Koekken/'
const published=process.argv.includes('--public')
const browser=await chromium.launch({channel:process.env.QA_CHANNEL||'msedge',headless:true,timeout:140000})
const ctx=await browser.newContext({locale:'da-DK',viewport:{width:924,height:1480},hasTouch:true,serviceWorkers:published?'allow':'block'})
const issues=[]
await ctx.route('**/*',async r=>{
 const req=r.request(),url=req.url()
 if(!url.startsWith(base)||req.method()!=='GET'){issues.push(req.method()+' '+new URL(url).origin);return r.abort()}
 if(published)return r.continue()
 const file=resolve(root,decodeURIComponent(new URL(url).pathname.slice(new URL(base).pathname.length))||'index.html')
 if(file.startsWith(root+sep)&&existsSync(file))return r.fulfill({path:file})
 issues.push('not found '+file)
 return r.fulfill({status:404})
})
const page=await ctx.newPage()
const button=name=>page.getByRole('button',{name,exact:true})
const shot=async label=>{if(process.env.QA_OUT)await page.screenshot({path:resolve(process.env.QA_OUT,label+'.png')})}
const fixture=f=>resolve('tests/scanner-files/'+f)
const width=async()=>{
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&[...document.querySelectorAll('dialog[open]')].every(d=>d.scrollWidth<=d.clientWidth+1)))
}
page.setDefaultTimeout(95000)
page.on('pageerror',err=>issues.push(err.message))
page.on('response',r=>{if(r.status()>=400)issues.push([new URL(r.url()).pathname,r.status()])})
try{
 await page.goto(base+'#file')
 await page.locator('main h1').first().waitFor()
 if(published){
  const name=readFileSync(resolve(root,'sw.js'),'utf8').match(/mit-koekken-[a-f0-9]{20}/)[0]
  await page.waitForFunction(()=>navigator.serviceWorker.controller?.state==='activated',null,{timeout:240000})
  assert((await page.evaluate(()=>caches.keys())).includes(name))
  await ctx.setOffline(true)
  assert((await page.reload()).fromServiceWorker())
  console.log('Offline live worker',name)
 }
 const input=page.locator('input[type=file]').first()
 await input.setInputFiles(fixture('kogebog.pdf'))
 const nums=page.getByLabel('Sidetal',{exact:true})
 await nums.fill('1-10')
 await button('Hent valgte sider').click()
 await page.getByText('Der er plads til 8 sider.',{exact:false}).first().waitFor()
 await nums.fill('9')
 await button('Hent valgte sider').click()
 await page.locator('.scanPreview canvas').waitFor()
 await page.getByText('Ingredienser og fremgangsmåde læses spaltevis.').waitFor()
 await button('Læs og gennemgå').click()
 const text=page.getByLabel('Ret teksten her')
 const original=await text.inputValue()
 assert(original.startsWith('Tomatsuppe med basilikum'),original)
 assert.match(original,/2 fed hvidløg\n1½ dl fløde\n800 g tomater\n1 potte basilikum\nFremgangsmåde/)
 assert.match(await page.locator('.scanDigest').innerText(),/4 ingredienser · 4 trin/)
 await width()
 await shot('opskrift-fra-bog')
 await page.locator('.scanDraftLine').filter({hasText:'tomater'}).first().click()
 const field=page.getByLabel('Ret linjen',{exact:true})
 assert.equal(await field.inputValue(),'800 g tomater')
 await page.locator('dialog .scanClip canvas').waitFor()
 await field.fill('750 g tomater')
 await button('Godkend linje').click()
 assert((await text.inputValue()).includes('750 g tomater'))
 await button('Fortryd linjerettelse').click()
 assert.equal(await text.inputValue(),original)
 await button('Tilbage til sider').click()
 await button('Fortsæt gennemgang').click()
 assert.equal(await text.inputValue(),original)
 await button('Tilbage til sider').click()
 await button('Læs og gennemgå').click()
 await page.getByText('Genbrugte 1 uændret side.').waitFor()
 await button('Tilbage til sider').click()
 await button('Fjern side 1').click()
 console.log('PASS page range, column order, field grouping, source crop, edit, undo, resume, reuse')
 await page.setViewportSize({width:390,height:844})
 const data=readFileSync(fixture('side1.png')).toString('base64')
 await page.evaluate(data=>{
  const dt=new DataTransfer()
  dt.items.add(new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],'skærm.png',{type:'image/png'}))
  window.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}))
 },data)
 await page.locator('.scanPreview canvas').waitFor()
 await width()
 await shot('mobil-scan')
 await button('Læs og gennemgå').click()
 const read=await text.inputValue({timeout:180000})
 assert.match(read,/Chilipasta med mælk/i)
 assert.match(read,/1½ dl mælk/)
 assert.match(read,/0,5 tsk\. salt/)
 await width()
 await shot('mobil-resultat')
 await page.locator('.scanDraftLine').filter({hasText:'mælk'}).first().click()
 await page.locator('dialog .scanClip canvas').waitFor()
 await width()
 await shot('mobil-linjetjek')
 await field.fill('2 dl mælk')
 await button('Godkend linje').click()
 assert((await text.inputValue()).includes('2 dl mælk'))
 for(const [w,h] of [[320,740],[390,844],[1480,924],[924,1480],[1440,900]]){
  await page.setViewportSize({width:w,height:h})
  for(const size of [100,200]){await page.evaluate(size=>document.documentElement.style.fontSize=size+'%',size);await width()}
 }
 await button('Bekræft og redigér').click()
 assert.match(await page.getByLabel('Ingrediens 1',{exact:true}).inputValue(),/2 dl mælk/)
 await page.locator('footer').getByText(/Gemt på enheden/).waitFor()
 await page.reload()
 await page.locator('#title').waitFor()
 assert.match(await page.getByLabel('Ingrediens 1',{exact:true}).inputValue(),/2 dl mælk/)
 const dataSaved=await page.evaluate(async()=>{
  const db=await new Promise(ok=>{const r=indexedDB.open('bisses-koekken');r.onsuccess=()=>ok(r.result)})
  const result=await new Promise(ok=>{const r=db.transaction('kitchen').objectStore('kitchen').get('main');r.onsuccess=()=>ok(r.result)})
  db.close()
  return result
 })
 assert.equal(dataSaved.drafts.length,1)
 assert.equal(dataSaved.drafts[0].sourceImages.length,1)
 assert.equal(dataSaved.drafts[0].sourceImages[0],'data:image/png;base64,'+data)
 assert(!dataSaved.drafts[0].sourceText.includes('2 dl mælk'))
 assert.equal(dataSaved.drafts[0].ingredients[0].amount,2)
 assert.equal(dataSaved.drafts[0].ingredients[0].uncertain,false)
 assert.deepEqual(issues,[])
 console.log('PASS paste, actual OCR, fraction, manual confirmation, 10 widths/zoom combinations, one persisted draft, original image and text, no external calls')
} catch(e){
 console.error(page.url(),(await page.locator('body').innerText()).slice(-1400),issues)
 throw e
} finally{await browser.close()}
