// Run after "pnpm run pages". All page resources come from docs/ and every
// cloud request passes through the project's Edge handler with an in-memory DB.
import {chromium} from 'playwright'
import {createHash,randomBytes} from 'node:crypto'
import {readFileSync,existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {resolve,sep} from 'node:path'
import {setTimeout as sleep} from 'node:timers/promises'
import assert from 'node:assert/strict'
import {initial} from '../src/store.ts'
import {blank} from '../src/types.ts'

const docs=fileURLToPath(new URL('../docs',import.meta.url))
const endpoint=JSON.parse(readFileSync(new URL('../src/cloud.json',import.meta.url))).endpoint
const app='https://tobiasmejlvang-afk.github.io/Mit-Koekken/'
const code='MK-'+randomBytes(32).toString('hex')
const sha=value=>createHash('sha256').update(value).digest('hex')
const head={parts:0,revision:0,verifier:sha(sha('kitchen-auth-v1:'+code))}
const uploads=new Map(),errors=[]
const env={SUPABASE_URL:'https://mock.invalid',SUPABASE_SERVICE_ROLE_KEY:'test-only'}
let handle
globalThis.Deno={serve:callback=>{handle=callback},env:{get:k=>env[k]}}
const realFetch=globalThis.fetch
globalThis.fetch=async (url,params)=>{
  const u=new URL(url)
  if(u.origin!==env.SUPABASE_URL)throw Error('Network disabled')
  const body=params.body&&JSON.parse(params.body)
  const action=u.pathname.split('/').pop()
  if(action==='kitchen_head')return Response.json([head])
  if(action==='kitchen_chunks'){
    if(body){
      if(!uploads.has(body.upload))uploads.set(body.upload,new Map())
      uploads.get(body.upload).set(body.idx,body.payload)
      return new Response(null,{status:201})
    }
    const payload=uploads.get(head.upload)?.get(+u.searchParams.get('idx').slice(3))
    return Response.json(payload?[{payload}]:[])
  }
  if(action==='kitchen_commit'){
    if(body.expected!==head.revision)return Response.json(-1)
    if(uploads.get(body.next_id)?.size!==body.n)return Response.json(-2)
    head.upload=body.next_id
    head.parts=body.n
    for(const id of uploads.keys())if(id!==head.upload)uploads.delete(id)
    return Response.json(++head.revision)
  }
  throw Error('Unexpected REST call')
}
await import('../supabase/functions/kitchen/index.ts')
const calls={head:0,part:0,put:0,commit:0}
let interrupt='',bytes=0
async function serve(route){
  try{
    const req=route.request(),url=req.url()
    if(url.startsWith(app)){
      const sub=decodeURIComponent(new URL(url).pathname.slice('/Mit-Koekken/'.length))
      const path=resolve(docs,sub||'index.html')
      assert(path.startsWith(docs+sep))
      if(!existsSync(path))return route.fulfill({status:404})
      return route.fulfill({path})
    }
    assert(url.startsWith(endpoint+'/'),'Unexpected network destination')
    const op=new URL(url).pathname.split('/').at(-1)
    const method=req.method()
    if(method!=='OPTIONS'){
      assert(Object.hasOwn(calls,op))
      calls[op]++
      if(op==='put'){
        const data=req.postDataJSON()
        bytes+=data.payload.length
        if(interrupt==='put'&&data.index===1)return route.abort('internetdisconnected')
      }
      if(op==='part'&&interrupt==='missing')return route.fulfill({status:409,headers:{'access-control-allow-origin':new URL(app).origin}})
    }
    const res=await handle(new Request(url,{method,headers:{...req.headers(),origin:new URL(app).origin},body:req.postData()}))
    let body=Buffer.from(await res.arrayBuffer())
    if(method==='POST'&&op==='commit'&&interrupt==='ack')return route.abort('connectionreset')
    if(method==='GET'&&op==='part'&&interrupt==='corrupt')body[5]=body[5]===65?66:65
    return route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body})
  }catch(e){errors.push(e.message);await route.abort().catch(()=>{})}
}
async function device(){
  const context=await browser.newContext({viewport:{width:924,height:1480},hasTouch:true,serviceWorkers:'block'})
  await context.route('**/*',serve)
  // This suite drives retries at specific points. The companion auto-sync
  // suite covers the unmodified polling interval in real time.
  await context.addInitScript(()=>{
    const interval=window.setInterval.bind(window)
    window.setInterval=(callback,ms,...args)=>interval(callback,ms===35000?600000:ms,...args)
  })
  const p=await context.newPage()
  p.setDefaultTimeout(60000)
  p.on('pageerror',err=>errors.push(err.message))
  await p.goto(app+'#connection')
  await p.locator('main h1').first().waitFor()
  return p
}
async function record(p,value){
  return p.evaluate(async value=>{
    const db=await new Promise((ok,fail)=>{
      const req=indexedDB.open('bisses-koekken')
      req.onsuccess=()=>ok(req.result)
      req.onerror=()=>fail(req.error)
    })
    return await new Promise((ok,fail)=>{
      const tx=db.transaction('kitchen',value===undefined?'readonly':'readwrite')
      const table=tx.objectStore('kitchen')
      const req=value===undefined?table.get('main'):value===null?table.delete('main'):table.put(value,'main')
      tx.oncomplete=()=>{db.close();ok(req.result)}
      tx.onabort=()=>fail(tx.error)
    })
  },value)
}
async function waitFor(label,fn){
  const limit=Date.now()+65000
  while(!await fn()){
    assert.deepEqual(errors,[])
    if(Date.now()>limit)throw Error('Timeout '+label+' '+JSON.stringify(calls))
    await sleep(175)
  }
}
const btn=(page,name)=>page.getByRole('button',{name,exact:true}).first()
const click=(page,name)=>btn(page,name).click()
const sync=async p=>{await click(p,'Synkronisér nu')}
const status=async(p,re)=>p.locator('main [role="status"]').filter({hasText:re}).first().waitFor({state:'visible'})
async function pair(page,key){
  await page.getByLabel('Køkkenkode',{exact:true}).fill(key)
  await click(page,'Slå automatisk synkronisering til')
}
const browser=await chromium.launch({channel:process.env.QA_CHANNEL||'msedge',headless:true,timeout:140000})
try{
  const a=await device()
  // Produce real, decodable, non-uniform image files without external assets.
  const [big,small,other]=await a.evaluate(()=>{
    function png(n){
      const canvas=document.createElement('canvas')
      canvas.width=canvas.height=n
      const ctx=canvas.getContext('2d')
      const px=ctx.createImageData(n,n)
      for(let i=0;i<px.data.length;i+=65536)crypto.getRandomValues(px.data.subarray(i,i+65536))
      ctx.putImageData(px,0,0)
      return canvas.toDataURL('image/png')
    }
    return [png(624),png(29),png(48)]
  })
  const photo={id:'p',original:big,src:other,thumb:small}
  const recipe={...blank('Peber'),id:'peber',photos:[photo],steps:[{text:'Rør',photos:[]}],sourceImages:[other]}
  const seed={...initial(),recipes:[recipe],drafts:[{...blank('Peber'),id:'kladde',sourceImages:[small]}],manual:[{id:'m',name:'Mel',checked:false}],updated:Date.now()}
  await record(a,seed)
  await a.reload()
  await pair(a,'MK-'+randomBytes(32).toString('hex'))
  await status(a,/afvist/)
  assert.equal(head.revision,0)
  assert.equal(await a.evaluate(()=>localStorage.getItem('mit-koekken:parring:v1')),null)
  interrupt='put'
  await pair(a,code)
  await status(a,/Ingen kontakt/)
  assert.equal(head.revision,0)
  assert(calls.put>=2)
  assert.equal((await record(a)).recipes[0].photos[0].original===big,true)
  console.log('PASS invalid code, interrupted second block and intact local original')
  interrupt='ack'
  await sync(a)
  await waitFor('lost receipt',()=>head.revision===1)
  await status(a,/Ingen kontakt/)
  interrupt=''
  await sync(a)
  await status(a,/^Synkroniseret$/)
  assert.equal(calls.commit,1)
  assert(head.parts>1)
  console.log('PASS lost commit acknowledgement, no duplicate upload',head.parts,'parts')
  const b=await device()
  interrupt='missing'
  await pair(b,code)
  await status(b,/anden enhed har gemt/)
  assert.equal(await record(b),undefined)
  interrupt='corrupt'
  await sync(b)
  await status(b,/Kunne ikke åbne/)
  assert.equal(await record(b),undefined)
  interrupt=''
  // Fail just the next IndexedDB write, as would happen on a full disk.
  await b.evaluate(()=>{
    const put=IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put=function(...args){
      if(args[1]!=='main')return put.apply(this,args)
      IDBObjectStore.prototype.put=put
      const result=put.apply(this,args)
      this.transaction.abort()
      return result
    }
  })
  await sync(b)
  await status(b,/Kunne ikke gemme kopien/)
  assert.equal(await record(b),undefined)
  await sync(b)
  await status(b,/^Synkroniseret$/)
  const restored=await record(b)
  assert(sha(restored.recipes[0].photos[0].original)===sha(big))
  assert.deepEqual(restored.drafts,seed.drafts)
  assert.deepEqual(restored.recipes[0].sourceImages,[other])
  console.log('PASS missing and corrupt block, aborted local write, valid retry, source and draft images')
  const before={...calls}
  await sync(b)
  await waitFor('only head',()=>calls.head>before.head)
  await btn(b,'Synkronisér nu').waitFor()
  assert.equal(calls.part,before.part)
  assert.equal(calls.put,before.put)
  // Simulate a partially lost test profile: localStorage still has the old cursor.
  await record(b,null)
  await b.reload()
  await status(b,/^Synkroniseret$/)
  assert((await record(b))?.recipes[0]?.photos[0]?.original===big)
  assert.equal(head.revision,1)
  assert.equal(calls.put,before.put)
  console.log('PASS unchanged revision uses metadata only, missing IndexedDB recovered with no overwrite')
  const start=bytes
  const edited=await record(a)
  edited.manual[0].checked=true
  edited.updated++
  await record(a,edited)
  await a.reload()
  await waitFor('check only',()=>head.revision===2)
  console.log('PASS one checkbox',bytes-start,'base64 payload bytes in',head.parts,'parts')
  await sync(b)
  await waitFor('check on b',async()=>(await record(b))?.manual[0].checked)
  await btn(b,'Synkronisér nu').waitFor()
  // Different originals with identical thumbs must be distinguishable.
  const alt=await record(b)
  alt.recipes[0].photos[0].original=other
  alt.updated++
  await record(b,alt)
  edited.recipes[0].photos[0].original=small
  edited.updated++
  await record(a,edited)
  await a.reload()
  await waitFor('replace photo',()=>head.revision===3)
  await b.reload()
  await btn(b,'Brug skyens kopi').waitFor()
  for(const s of await b.locator('.sync-difference summary').filter({hasText:'Vis indhold'}).all())await s.click()
  assert.equal(await b.getByText('Anden original',{exact:true}).count(),2)
  for(const s of await b.locator('.sync-photo summary').all())await s.click()
  await waitFor('view originals',()=>b.locator('.sync-photo details img').evaluateAll(imgs=>imgs.length===4&&imgs.every(i=>i.naturalWidth>0)))
  await click(b,'Brug skyens kopi')
  await status(b,/^Synkroniseret$/)
  const last=await record(b)
  assert.equal(last.recipes[0].photos[0].original,small)
  last.recipes[0].photos=[]
  last.updated++
  await record(b,last)
  await b.reload()
  await waitFor('remove photo',()=>head.revision===4)
  await sync(a)
  await waitFor('removed on first device',async()=>!(await record(a)).recipes[0].photos.length)
  assert.deepEqual(errors,[])
  console.log('PASS same thumbnail with different originals, decoding, replacement and deletion, Edge handler / local REST',calls,browser.version())
}finally{
  await browser.close()
  globalThis.fetch=realFetch
}
