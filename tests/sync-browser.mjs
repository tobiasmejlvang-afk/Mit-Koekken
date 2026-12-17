// Run after build. Two disposable browser profiles, one ephemeral loopback server.
// Only generated data enters these profiles or the temporary sync directory.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { mkdtemp, cp, rm, readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'
import { once } from 'node:events'
import { randomBytes } from 'node:crypto'
import { chromium } from 'playwright'
import { createApp } from '../server/start.mjs'
import { blank } from '../src/types.ts'
import { initial } from '../src/store.ts'

const key=randomBytes(32).toString('hex')
const temp=await mkdtemp(path.join(tmpdir(),'bk-browser-'))
const dist=fileURLToPath(new URL('../dist',import.meta.url))
const {server}=createApp({BK_SYNC_TOKEN:key},temp)
const errors=[]
let browser, root

async function db(page, name='main', insert) {
  return page.evaluate(async ({name,insert})=>{
    const db=await new Promise((ok,fail)=>{
      const req=indexedDB.open('bisses-koekken',1)
      req.onsuccess=()=>ok(req.result)
      req.onerror=()=>fail(req.error)
    })
    return await new Promise((ok,fail)=>{
      const tx=db.transaction('kitchen',insert?'readwrite':'readonly')
      const store=tx.objectStore('kitchen')
      const req=insert?store.put(insert,name):store.get(name)
      tx.oncomplete=()=>{db.close();ok(req.result)}
      tx.onabort=()=>fail(tx.error)
    })
  },{name,insert})
}

const click=(p,name)=>p.getByRole('button',{name,exact:true}).click()
const showText=(p,value)=>p.getByText(value,{exact:false}).first().waitFor({state:'visible'})
async function visit(p,route) {
  await p.goto(root+'/#'+route)
  await p.locator('main h1').first().waitFor()
}
async function fresh(width) {
  const ctx=await browser.newContext({viewport:{width,height:900},hasTouch:width<500})
  const p=await ctx.newPage()
  p.setDefaultTimeout(90000)
  p.on('pageerror',err=>errors.push(err.message))
  p.on('request',req=>{
    if(/^https?:/.test(req.url())&&new URL(req.url()).origin!==root)errors.push('Uventet netværkstrafik')
  })
  await visit(p,'backup')
  await p.waitForFunction(()=>navigator.serviceWorker.controller || navigator.serviceWorker.ready.then(()=>true))
  await p.reload()
  await showText(p,'Data og backup')
  return p
}
async function compare(p){
  await visit(p,'connection')
  await p.getByLabel('Synkroniseringsnøgle').fill(key)
  await click(p,'Sammenlign kopier')
  await p.getByRole('dialog').waitFor()
}
async function choose(p,server=false){
  await click(p,server?'Brug serverens kopi her':'Send enhedens kopi til serveren')
  await showText(p,'Synkronisering gennemført')
  assert.ok(await p.evaluate(()=>Number(localStorage.getItem('bk-last-sync'))>0))
}
async function editOffline(p,value){
  await p.context().setOffline(true)
  await visit(p,'editor/test')
  await p.getByLabel('Mine noter').fill(value)
  await click(p,'Gem opskrift')
  await showText(p,'Gemt på enheden')
  await p.reload()
  await showText(p,'Offline · Du arbejder lokalt')
  assert.equal((await db(p)).recipes[0].notes,value)
  await p.context().setOffline(false)
}
try {
  assert.ok(existsSync(path.join(dist,'index.html')),'Kør build først')
  await cp(dist,path.join(temp,'dist'),{recursive:true})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  root='http://127.0.0.1:'+server.address().port
  const edge='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
  const executablePath=process.env.BK_TEST_BROWSER || (existsSync(edge)?edge:undefined)
  browser=await chromium.launch({executablePath,headless:true,timeout:90000})
  const a=await fresh(1440)
  const b=await fresh(390)
  const src='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
  const photo={id:'foto',original:src,src,thumb:src}
  const recipe={...blank('Prøveret'),id:'test',notes:'Original',photos:[photo],steps:[{text:'Smag til',photos:[photo]}],servings:2,minutes:20}
  const seed={...initial(),recipes:[recipe],manual:[{id:'frugt',name:'Æbler',checked:true}],updated:Date.now()}
  await db(a,'main',seed)
  await a.reload()
  const file=a.waitForEvent('download')
  await click(a,'Eksportér til fil')
  const download=await file
  const raw=await readFile(await download.path())
  assert.deepEqual(JSON.parse(raw.toString()),seed)
  await b.locator('input[type=file]').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{"version":45}')})
  await showText(b,'ukendt format')
  assert.equal(await db(b),undefined)
  await b.locator('input[type=file]').setInputFiles({name:'backup.json',mimeType:'application/json',buffer:raw})
  await click(b,'Gendan denne kopi')
  await showText(b,'Din kopi er gendannet')
  await b.reload()
  const restored=await db(b)
  // JSON omits optional undefined properties, while IndexedDB keeps them.
  assert.deepEqual(JSON.parse(JSON.stringify({...restored,updated:seed.updated})),seed)
  console.log('PASS export, invalid copy, new-profile import, notes, image bytes, step photo and shopping check')
  await compare(a)
  await choose(a)
  await editOffline(a,'Pc ønsker ekstra citron.')
  await editOffline(b,'Telefon ønsker mindre salt.')
  await compare(a)
  await choose(a)
  await compare(b)
  const dialog=b.getByRole('dialog')
  await showText(dialog,'Pc ønsker ekstra citron.')
  await showText(dialog,'Telefon ønsker mindre salt.')
  assert.equal(await b.evaluate(()=>localStorage.getItem('bk-last-sync')),null)
  await choose(b,true)
  await b.reload()
  assert.equal((await db(b)).recipes[0].notes,'Pc ønsker ekstra citron.')
  assert.ok((await db(b,'history')).some(h=>h.data.recipes[0]?.notes==='Telefon ønsker mindre salt.'))
  assert.ok((await db(a,'history')).some(h=>h.title==='Fravalgt fra server'&&h.data.recipes[0]?.notes==='Original'))
  await visit(a,'taste')
  await a.getByRole('slider',{name:'Styrke',exact:true}).press('End')
  await click(a,'Gem min profil')
  await showText(a,'Gemt på enheden')
  assert.equal((await db(a)).preferences.Styrke,5)
  await click(a,'Nulstil profil')
  await click(a,'Fortryd nulstilling')
  await showText(a,'Gemt på enheden')
  assert.equal((await db(a)).preferences.Styrke,5)
  await visit(b,'automation')
  await click(b.getByRole('group',{name:'Køleskab',exact:true}),'Manuel')
  await showText(b,'Gemt på enheden')
  assert.equal((await db(b)).mode.Køleskab,'Manuel')
  await visit(b,'settings')
  await click(b,'Mørkt')
  await showText(b,'Gemt på enheden')
  assert.equal((await db(b)).theme,'dark')
  console.log('PASS taste slider, profile reset and undo, manual automation and dark theme')
  assert.deepEqual(errors,[])
  console.log('PASS two real browser profiles, offline changes, conflict review, explicit resolution, retained versions on both devices, no outside requests')
  console.log('Browser',browser.version(),'1440 and 390 CSS pixels')
} finally {
  if(browser)await browser.close()
  if(server.listening){server.closeAllConnections();await new Promise(resolve=>server.close(resolve))}
  await rm(temp,{recursive:true,force:true})
}
