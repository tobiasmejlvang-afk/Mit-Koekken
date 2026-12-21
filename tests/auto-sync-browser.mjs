// Run after the local Windows build with Node 24 and Edge or BK_TEST_BROWSER.
// All files and network responses come from this process. No real pairing,
// profile, database, or external network access is required.
import assert from 'node:assert/strict'
import {createHash,randomBytes} from 'node:crypto'
import {existsSync} from 'node:fs'
import {readFile} from 'node:fs/promises'
import {resolve,sep} from 'node:path'
import {setTimeout as sleep} from 'node:timers/promises'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright'
import {initial} from '../src/store.ts'
import {blank} from '../src/types.ts'
import conf from '../src/cloud.json' with {type:'json'}

const dist=fileURLToPath(new URL('../dist',import.meta.url))
const home='http://127.0.0.1:4173', endpoint='https://test.invalid/functions/v1/kitchen'
const code='MK-'+randomBytes(32).toString('hex')
const sha=value=>createHash('sha256').update(value).digest('hex')
const proof=sha('kitchen-auth-v1:'+code)
const faults=[],uploads=new Map(),calls={head:0,part:0,put:0,commit:0}
let revision=0,parts=[]
const head=()=>({revision,parts:parts.length})
assert.ok(conf.endpoint,'Build needs the project cloud configuration')

async function handle(route,device){
  const req=route.request(),url=new URL(req.url())
  const headers={'access-control-allow-origin':home,'access-control-allow-methods':'GET,POST,OPTIONS',
    'access-control-allow-headers':'x-kitchen-key,content-type','cache-control':'no-store'}
  const reply=(status,json)=>route.fulfill({status,headers,json})
  try {
    if(url.origin===home){
      if(url.pathname==='/api/status')return reply(200,{sync:false,ai:false,provider:''})
      const file=resolve(dist,'.'+(url.pathname==='/'?'/index.html':decodeURIComponent(url.pathname)))
      assert.ok(file.startsWith(dist+sep))
      // Substitute a reserved test host before the browser sees the bundle.
      if(file.endsWith('.js'))return route.fulfill({contentType:'text/javascript',
        body:(await readFile(file,'utf8')).replaceAll(conf.endpoint,endpoint)})
      return route.fulfill({path:file})
    }
    assert.ok(url.href.startsWith(endpoint+'/'),'Unexpected network request')
    if(device.offline)return route.abort('internetdisconnected')
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers})
    const op=url.pathname.split('/').at(-1)
    assert.ok(Object.hasOwn(calls,op))
    assert.ok(req.headers()['x-kitchen-key']===proof,'Unexpected test authentication')
    assert.doesNotMatch(req.postData()||'',/data:image|Prøvebagning|recipes|MK-[0-9a-f]{64}/)
    calls[op]++
    if(op==='head')return reply(200,head())
    if(op==='part'){
      if(Number(url.searchParams.get('revision'))!==revision)return reply(409,head())
      const body=parts[Number(url.searchParams.get('index'))]
      assert.ok(body)
      return route.fulfill({status:200,headers,contentType:'text/plain',body})
    }
    assert.equal(req.method(),'POST')
    const data=req.postDataJSON()
    if(data.base!==revision)return reply(409,head())
    if(op==='put'){
      if(!uploads.has(data.upload))uploads.set(data.upload,[])
      uploads.get(data.upload)[data.index]=data.payload
      return reply(200,{ok:true})
    }
    const next=uploads.get(data.upload)
    assert.equal(next?.length,data.parts)
    for(const chunk of next)assert.ok(chunk)
    parts=next
    revision++
    uploads.clear()
    return reply(200,head())
  }catch(error){
    faults.push(error.message)
    return route.abort()
  }
}

async function until(label,check,timeout=70000){
  const end=Date.now()+timeout
  do{
    assert.deepEqual(faults,[])
    if(await check())return
    await sleep(250)
  }while(Date.now()<end)
  throw new Error(label+' timed out, revision '+revision+' '+JSON.stringify(calls))
}
const button=(d,name)=>d.page.getByRole('button',{name,exact:true}).first()
const click=(d,name)=>button(d,name).click()
const landscape={width:1480,height:924},portrait={width:924,height:1480}
let browser
async function profile(tablet=false){
  const context=await browser.newContext({locale:'da-DK',viewport:tablet?landscape:{width:1440,height:900},
    hasTouch:tablet,isMobile:tablet,serviceWorkers:'block'})
  const device={context,offline:false}
  await context.route('**/*',route=>handle(route,device))
  const page=device.page=await context.newPage()
  page.on('pageerror',err=>faults.push(err.message))
  page.setDefaultTimeout(45000)
  await page.goto(home+'/#connection')
  await page.getByLabel('Køkkenkode',{exact:true}).waitFor()
  return device
}
async function pair(d){
  await d.page.getByLabel('Køkkenkode',{exact:true}).fill(code)
  await click(d,'Slå automatisk synkronisering til')
}
async function offline(d,value){
  d.offline=value
  await d.context.setOffline(value)
  await d.page.waitForFunction(value=>navigator.onLine!==value,value)
}
// Return small summaries in the polling loop, and full copies only for byte checks.
async function read(d,kind='state',seed){
  return d.page.evaluate(async({kind,seed})=>{
    const db=await new Promise((ok,fail)=>{
      const req=indexedDB.open('bisses-koekken')
      req.onsuccess=()=>ok(req.result)
      req.onerror=()=>fail(req.error)
    })
    return new Promise((ok,fail)=>{
      const tx=db.transaction('kitchen',seed?'readwrite':'readonly')
      const table=tx.objectStore('kitchen')
      const req=seed?table.put(seed,'main'):table.get(kind==='history'?'history':'main')
      tx.oncomplete=()=>{
        db.close()
        if(kind!=='state'||seed)return ok(req.result)
        const data=req.result,recipe=data?.recipes[0]
        const pos=JSON.parse(localStorage.getItem('mit-koekken:parring:v1:last')||'{}')
        ok({note:recipe?.notes,version:pos.local===data?.updated&&!data?.drafts.length?pos.revision:null,
          image:recipe?.steps[0].photos[0]?.id})
      }
      tx.onabort=()=>fail(tx.error)
    })
  },{kind,seed})
}
async function synced(d,note){
  await until('Automatic sync of '+note,async()=>{
    const s=await read(d)
    return revision>0&&s.version===revision&&s.note===note
  })
}
async function png(d,color){
  return d.page.evaluate(color=>{
    const c=document.createElement('canvas'),g=c.getContext('2d')
    c.width=color?160:720
    c.height=color?90:620
    if(color){
      g.fillStyle=color
      g.fillRect(0,0,c.width,c.height)
    }else{
      // Incompressible synthetic cover to exercise multiple encrypted blocks.
      const noise=g.createImageData(c.width,c.height)
      for(let i=0;i<noise.data.length;i+=65536)crypto.getRandomValues(noise.data.subarray(i,i+65536))
      g.putImageData(noise,0,0)
    }
    return c.toDataURL()
  },color)
}
async function edit(d,note,color){
  await d.page.evaluate(()=>{location.hash='editor/test'})
  await d.page.getByLabel('Mine noter').fill(note).catch(async error=>{
    console.error('Editor state',d.page.url(),await d.page.locator('main h1').allTextContents(),faults)
    throw error
  })
  if(color){
    const src=await png(d,color)
    await d.page.getByLabel('Vælg trin 1',{exact:true}).setInputFiles(
      {name:'trin.png',mimeType:'image/png',buffer:Buffer.from(src.split(',')[1],'base64')})
    await d.page.getByAltText('trin 1 1',{exact:true}).waitFor({state:'attached'})
  }
  await click(d,'Gem opskrift')
  await d.page.waitForURL(/#recipe\//)
  await until('Save '+note,async()=>(await read(d)).note===note)
  await d.page.evaluate(()=>{location.hash='connection'})
  await d.page.getByRole('heading',{name:'Forbindelser',exact:true}).waitFor()
}
const hashes=photo=>['original','src','thumb'].map(key=>sha(photo[key]))
const step=data=>data.recipes[0].steps[0].photos[0]

try{
  const edge='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
  browser=await chromium.launch({executablePath:process.env.BK_TEST_BROWSER||(existsSync(edge)?edge:undefined),headless:true,timeout:90000})
  const a=await profile(),b=await profile(true)
  const src=await png(a,'#613a18')
  const cover={id:'cover',original:await png(a),src,thumb:src}
  const r={...blank('Prøvebagning'),id:'test',photos:[cover],sourceImages:[src],
    steps:[{text:'Rør dejen',photos:[]}],notes:'Grundopskrift',servings:2,minutes:20}
  await read(a,'main',{...initial(),recipes:[r],updated:Date.now()})
  await a.page.reload()
  await pair(a)
  await synced(a,r.notes)
  assert.ok(parts.length>1)
  assert.equal(Buffer.from(parts[0],'base64').length,1024*1024)
  await pair(b)
  await synced(b,r.notes)
  const first=(await read(b,'main')).recipes[0]
  assert.deepEqual(hashes(first.photos[0]),hashes(cover))
  assert.deepEqual(first.sourceImages,r.sourceImages)
  console.log('PASS isolated profiles, multipart encrypted transfer, cover and source image')
  // Let both clients poll on their own wall clocks, without forcing a sync.
  await edit(a,'Fra Windows')
  const saved=performance.now()
  await synced(a,'Fra Windows')
  const sent=performance.now()
  await synced(b,'Fra Windows')
  const received=performance.now()
  console.log('PASS Windows save to acknowledgement',Math.round(sent-saved),'ms, to tablet',Math.round(received-saved),'ms')
  const old=revision
  await offline(b,true)
  await b.page.setViewportSize(portrait)
  await edit(b,'Fra tablet')
  assert.equal(revision,old)
  const resumed=performance.now()
  await offline(b,false)
  await synced(b,'Fra tablet')
  const uploaded=performance.now()
  await synced(a,'Fra tablet')
  console.log('PASS automatic polling both ways, tablet reconnect to acknowledgement',Math.round(uploaded-resumed),'ms, to Windows',Math.round(performance.now()-resumed),'ms')
  await offline(b,true)
  await edit(b,'Fra tablet','#317319')
  await edit(a,'Fra tablet','#c71321')
  await until('Windows step upload',async()=>{
    const s=await read(a)
    return s.image&&s.version===revision
  })
  const local=step(await read(b,'main')),remote=step(await read(a,'main'))
  assert.notEqual(sha(local.thumb),sha(remote.thumb))
  await offline(b,false)
  const choose='Brug denne enheds kopi'
  await button(b,choose).waitFor()
  await button(b,'Brug skyens kopi').waitFor()
  const details=b.page.locator('.sync-difference details')
  await b.page.getByText('Billederne er forskellige.',{exact:false}).first().waitFor()
  const summaries=details.locator('summary').filter({hasText:'Vis indhold'})
  assert.equal(await summaries.count(),2,'One comparison per side')
  for(const summary of await summaries.all())await summary.click()
  for(const size of [portrait,landscape]){
    await b.page.setViewportSize(size)
    for(const [side,photo] of [['Enhed',local],['Server',remote]]){
      const image=details.locator('img[data-sync-photo=step][alt$="'+side+'"]')
      await image.waitFor({state:'visible',timeout:10000})
      const source=await image.evaluate(async el=>{await el.decode();return el.src})
      assert.equal(sha(source),sha(photo.thumb),'Wrong thumbnail for '+side)
      const figure=b.page.locator('.sync-photo').filter({has:b.page.locator('img[data-sync-photo=step][alt$="'+side+'"]')})
      const summary=figure.locator('summary')
      await summary.tap()
      const full=figure.locator('details img')
      await full.waitFor({state:'visible'})
      assert.equal(sha(await full.evaluate(async el=>{await el.decode();return el.src})),sha(photo.original),'Wrong original for '+side)
      await summary.tap()
    }
    assert.ok(await b.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Horizontal overflow')
  }
  const downloads=calls.part
  await click(b,'Opdatér sammenligning')
  await b.page.getByText('Sammenligningen er opdateret.',{exact:true}).first().waitFor()
  assert.equal(calls.part,downloads,'Unchanged cloud revision should not require another download')
  console.log('PASS distinct step-only changes visible on both sides in both orientations, unchanged comparison uses cached images')
  await edit(a,'Nyere skyversion')
  await synced(a,'Nyere skyversion')
  const before=revision
  await click(b,choose)
  await b.page.locator('.sync-difference').getByText('Nyere skyversion',{exact:true}).waitFor()
  assert.equal(revision,before,'Stale decision wrote to cloud')
  assert.equal((await read(b)).image,local.id)
  assert.equal((await read(b)).note,'Fra tablet')
  await click(b,choose)
  await synced(b,'Fra tablet')
  await synced(a,'Fra tablet')
  assert.deepEqual(hashes(step(await read(a,'main'))),hashes(local))
  await b.page.reload()
  await button(b,'Afbryd på enheden').waitFor()
  assert.deepEqual(hashes(step(await read(b,'main'))),hashes(local))
  const history=await read(b,'history')
  const retained=history.find(x=>x.title==='Fravalgt fra server'&&x.data.recipes[0]?.notes==='Nyere skyversion')
  assert.ok(retained,'Latest rejected copy missing from local history after reload')
  assert.deepEqual(hashes(step(retained.data)),hashes(remote))
  assert.deepEqual(hashes(retained.data.recipes[0].photos[0]),hashes(cover))
  assert.deepEqual(faults,[])
  console.log('PASS stale choice rejected, accepted version auto-received, original, preview and thumbnail retained in history after reload')
  console.log('Browser',browser.version(),'Windows desktop and emulated touch tablet 1480x924 and 924x1480',calls)
}finally{
  await browser?.close()
}
