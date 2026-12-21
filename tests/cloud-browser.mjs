// node tests/cloud-browser.mjs · Node 24, Vite and Edge (or BK_TEST_BROWSER).
// Disposable users and in-memory HTTP fixtures only. No Supabase connection.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { createHash, randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { setTimeout as sleep } from 'node:timers/promises'
import { createServer } from 'vite'
import { chromium } from 'playwright'
import { initial } from '../src/store.ts'
import { blank } from '../src/types.ts'

const endpoint='https://test.invalid/functions/v1/kitchen'
process.env.VITE_KITCHEN_URL=endpoint
const code='MK-'+randomBytes(32).toString('hex')
const digest=createHash('sha256').update('kitchen-auth-v1:'+code).digest('hex')
const src='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
const photo={id:'foto',original:src,src,thumb:src}
const recipe={...blank('Prøveret med citron'),id:'test',notes:'Original smagsnote',photos:[photo],steps:[{text:'Smag til',photos:[photo]}],servings:2,minutes:20}
const seed={...initial(),recipes:[recipe],manual:[{id:'frugt',name:'Æbler',checked:true}],updated:Date.now()}
const secrets=[src.slice(-40),code,recipe.title,recipe.notes,'recipes','Æbler','Citronskal','Flagesalt','Timian','Persille','Chili','Ny lokal note']
const appDir=fileURLToPath(new URL('../',import.meta.url))
const base='/test-koekken/'
const vite=await createServer({
  root:appDir,base,configFile:false,envFile:false,logLevel:'error',cacheDir:'node_modules/.vite-cloud-browser-test',
  define:{'import.meta.env.VITE_KITCHEN_URL':JSON.stringify(process.env.VITE_KITCHEN_URL)},
  server:{host:'127.0.0.1',port:0,open:false,hmr:false,watch:null},
})
let browser,origin
const pending=new Map(), faults=[], calls={head:0,part:0,put:0,commit:0}
let revision=0, parts=[], holdHead
const head=()=>({revision,parts:parts.length})
const offline=new Set()

// Implement the same compare-and-swap contract at the HTTP boundary. Keys are
// checked at every request. Only opaque strings are persisted by this fixture.
async function intercept(route,device) {
  const request=route.request()
  const url=new URL(request.url())
  if(url.origin===origin)return route.continue()
  if(!url.href.startsWith(endpoint+'/')) {
    faults.push('Unexpected request outside the test service')
    return route.abort()
  }
  if(offline.has(device))return route.abort('internetdisconnected')
  const headers={
    'access-control-allow-origin':origin,'access-control-allow-methods':'GET,POST,OPTIONS',
    'access-control-allow-headers':'x-kitchen-key,content-type','cache-control':'no-store',
  }
  const reply=(status,json)=>route.fulfill({status,headers,json})
  const method=request.method()
  if(method==='OPTIONS')return route.fulfill({status:204,headers})
  try {
    assert.ok(request.headers()['x-kitchen-key']===digest,'Invalid pairing proof')
    for(const secret of secrets) {
      const transfer=request.url()+JSON.stringify(request.headers())+(request.postData()||'')
      assert.ok(!transfer.includes(secret),'Plaintext detected on the wire')
    }
    const action=url.pathname.split('/').at(-1)
    assert.ok(Object.hasOwn(calls,action),'Unsupported endpoint')
    calls[action]++
    if(action==='head'&&method==='GET'){
      if(holdHead?.device===device){
        holdHead.started=true
        await holdHead.promise
      }
      return reply(200,head())
    }
    if(action==='part'&&method==='GET') {
      const part=Number(url.searchParams.get('index'))
      if(Number(url.searchParams.get('revision'))!==revision)return reply(409,head())
      assert.ok(Number.isInteger(part)&&typeof parts[part]==='string','Invalid requested part')
      return route.fulfill({status:200,headers,contentType:'text/plain',body:parts[part]})
    }
    assert.equal(method,'POST')
    const body=request.postDataJSON()
    if(body.base!==revision)return reply(409,head())
    assert.ok(typeof body.upload==='string'&&body.upload.length>0)
    if(action==='put') {
      assert.ok(Number.isSafeInteger(body.index)&&body.index>=0)
      assert.ok(typeof body.payload==='string'&&body.payload.length>0)
      if(!pending.has(body.upload))pending.set(body.upload,new Map())
      pending.get(body.upload).set(body.index,body.payload)
      return reply(200,{ok:true})
    }
    assert.equal(action,'commit')
    const blocks=pending.get(body.upload)
    assert.ok(blocks&&blocks.size===body.parts)
    parts=Array.from({length:body.parts},(_,i)=>blocks.get(i))
    assert.ok(parts.every(Boolean),'Upload incomplete')
    pending.delete(body.upload)
    revision++
    return reply(200,head())
  } catch(e) {
    faults.push(e.message)
    return reply(400,{error:'Test service rejected the request.'})
  }
}

async function until(description,condition,timeout=45000) {
  const end=Date.now()+timeout
  do{
    assert.deepEqual(faults,[])
    if(await condition())return
    await sleep(175)
  }while(Date.now()<end)
  throw new Error(description+' timed out. Revision '+revision+' · '+JSON.stringify(calls))
}
const button=(page,name)=>page.getByRole('button',{name,exact:true}).first()
const click=(page,name)=>button(page,name).click()

async function storage(page,name='main',initialData) {
  return page.evaluate(async ({name,initialData})=>{
    const db=await new Promise((ok,fail)=>{
      const req=indexedDB.open('bisses-koekken')
      req.onsuccess=()=>ok(req.result)
      req.onerror=()=>fail(req.error)
    })
    return await new Promise((ok,fail)=>{
      const tx=db.transaction('kitchen',initialData?'readwrite':'readonly')
      const table=tx.objectStore('kitchen')
      const req=initialData?table.put(initialData,name):table.get(name)
      tx.oncomplete=()=>{db.close();ok(req.result)}
      tx.onabort=()=>fail(tx.error)
    })
  },{name,initialData})
}

async function device(name,width) {
  const context=await browser.newContext({viewport:{width,height:900},hasTouch:width<500,serviceWorkers:'block'})
  await context.route('**/*',route=>intercept(route,name))
  const page=await context.newPage()
  page.on('pageerror',err=>faults.push(err.message))
  page.setDefaultTimeout(45000)
  await page.goto(origin+base+'#connection',{timeout:90000})
  await page.locator('main h1').first().waitFor({timeout:90000})
  return {page,name,context}
}
async function go({page},hash) {
  await page.evaluate(hash=>{location.hash=hash},hash)
}
async function pair({page}) {
  await page.getByLabel('Køkkenkode',{exact:true}).first().fill(code)
  await click(page,'Slå automatisk synkronisering til')
}
async function network(d,online) {
  if(online)offline.delete(d.name)
  else offline.add(d.name)
  await d.context.setOffline(!online)
  await d.page.waitForFunction(value=>navigator.onLine===value,online)
}
const note=async d=>(await storage(d.page))?.recipes[0]?.notes
async function edit(d,text){
  await go(d,'editor/test')
  await d.page.getByLabel('Mine noter').fill(text)
  await click(d.page,'Gem opskrift')
  await until('Local autosave',async()=>await note(d)===text)
  await go(d,'connection')
  await d.page.getByRole('heading',{name:'Forbindelser',exact:true}).waitFor()
}

async function conflict(a,b,fromA,fromB,preferCloud) {
  await network(b,false)
  const before=revision
  await edit(b,fromB)
  assert.equal(revision,before,'Offline writes must stay local')
  await edit(a,fromA)
  await until('Auto-upload on the first device',()=>revision>before)
  assert.equal(await note(b),fromB)
  await network(b,true)
  const chooseCloud=button(b.page,'Brug skyens kopi')
  const chooseLocal=button(b.page,'Brug denne enheds kopi')
  const force=button(b.page,'Synkronisér nu')
  if(!await chooseCloud.isVisible()&&await force.isVisible()&&await force.isEnabled()) {
    await force.click({timeout:4000}).catch(()=>{})
  }
  await until('Explicit conflict choice',async()=>await chooseCloud.isVisible()&&await chooseLocal.isVisible())
  assert.equal(await note(b),fromB,'Cloud replaced an unsaved change')
  assert.equal(await note(a),fromA)
  const original=revision
  const choice=preferCloud?chooseCloud:chooseLocal
  // Save another edit while the action is waiting for its revision check.
  // The earlier choice must not apply to a copy the user has not reviewed.
  const {put,commit}=calls
  holdHead={device:b.name,...Promise.withResolvers()}
  try{
    await choice.click()
    await until('Revision check in flight',()=>holdHead.started)
    fromB='Ny lokal note · '+fromB
    await edit(b,fromB)
  }finally{
    holdHead.resolve()
    holdHead=undefined
  }
  const status=text=>b.page.locator('p[role="status"]').filter({hasText:text}).waitFor()
  await status('Din lokale kopi er ændret. Sammenlign igen, før du vælger.')
  assert.equal(await note(b),fromB,'A stale choice discarded a newer edit')
  assert.equal(await note(a),fromA)
  const reads=calls.head
  await click(b.page,'Opdatér sammenligning')
  await status('Sammenligningen er opdateret.')
  assert.ok(calls.head>reads,'Refresh must check the current server revision')
  assert.equal(await note(b),fromB)
  assert.equal(revision,original,'A stale choice or a refresh overwrote the server')
  assert.deepEqual({put:calls.put,commit:calls.commit},{put,commit},'A stale choice or a refresh uploaded a copy')
  assert.ok(await chooseCloud.isVisible()&&await chooseLocal.isVisible(),'Both copies must stay available for review')
  console.log('PASS edit during '+(preferCloud?'download':'upload')+' decision leaves both copies intact')
  await choice.click()
  if(preferCloud){
    await until('Download after conflict',async()=>await note(b)===fromA)
  }else{
    await until('Upload after conflict',()=>revision>original)
    if(await button(a.page,'Synkronisér nu').isEnabled())await click(a.page,'Synkronisér nu')
    await until('Read the accepted device version',async()=>await note(a)===fromB)
  }
  const expected=preferCloud?fromB:fromA
  await until('Retained rejected copy',async()=>(await storage(b.page,'history'))?.some(x=>x.data.recipes[0]?.notes===expected))
  console.log('PASS offline divergence, '+(preferCloud?'cloud':'local')+' chosen, rejected version retained')
}

try{
  await vite.listen()
  origin='http://127.0.0.1:'+vite.httpServer.address().port
  const edge='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
  const executablePath=process.env.BK_TEST_BROWSER||(existsSync(edge)?edge:undefined)
  browser=await chromium.launch({executablePath,headless:true,timeout:90000})
  const a=await device('desktop',1440)
  await storage(a.page,'main',seed)
  await a.page.reload()
  await pair(a)
  await until('First encrypted upload',()=>revision>0)
  const b=await device('mobile',390)
  await pair(b)
  await until('Initial transfer to a blank profile',async()=>await note(b)===recipe.notes)
  const copy=await storage(b.page)
  assert.deepEqual(copy.recipes[0].photos,[photo])
  assert.deepEqual(copy.recipes[0].steps[0].photos,[photo])
  assert.deepEqual(copy.manual,seed.manual)
  console.log('PASS two isolated Edge contexts, initial pairing, photos, steps, shopping checks')
  const before=revision
  await edit(a,'Citronskal')
  await until('Automatic upload',()=>revision>before)
  await click(b.page,'Synkronisér nu')
  await until('Synchronise now',async()=>await note(b)==='Citronskal')
  console.log('PASS automatic upload, explicit refresh on second device')
  await conflict(a,b,'Flagesalt','Timian',true)
  await conflict(a,b,'Persille','Chili',false)
  // Two tabs share localStorage and IndexedDB but not in-memory React state.
  const stale=await a.context.newPage()
  await stale.goto(origin+base+'#connection')
  await button(stale,'Synkronisér nu').waitFor()
  const old=revision
  await edit(a,'Basilikum')
  await until('Save in first tab',()=>revision>old)
  // On a slow machine a draft can upload before the final save. Wait for
  // the exact persisted recipe, not just for the first new remote revision.
  await until('Acknowledge saved version',async()=>{
    const saved=await storage(a.page)
    const pos=await a.page.evaluate(()=>JSON.parse(localStorage.getItem('mit-koekken:parring:v1:last')))
    return !saved.drafts.length&&pos.local===saved.updated&&pos.revision===revision
  })
  const saved=revision
  const changes=[]
  function record(page,label){
    page.on('request',req=>{if(req.url()===endpoint+'/commit')changes.push(label)})
  }
  record(a.page,'active')
  record(b.page,'mobile')
  record(stale,'stale')
  await click(stale,'Synkronisér nu')
  await button(stale,'Genindlæs denne fane').waitFor()
  await sleep(2200)
  assert.deepEqual(changes,[],'Unexpected cloud write after focusing the stale tab')
  assert.equal(revision,saved,'Stale tab must never overwrite its sibling')
  await click(stale,'Genindlæs denne fane')
  await button(stale,'Synkronisér nu').waitFor()
  assert.equal((await storage(stale)).recipes[0].notes,'Basilikum')
  await stale.close()
  console.log('PASS stale tab blocked and refreshed')
  assert.deepEqual(faults,[])
  assert.ok(Object.values(calls).every(n=>n>0))
  console.log('PASS no plaintext fixture data sent, all cloud requests mocked',calls,browser.version())
}finally{
  await browser?.close()
  await vite.close()
}
