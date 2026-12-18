// From the project root: node tests/design-upgrade.mjs <prior-build-folder> [--shots <folder>] [--before] [--dist-only|--docs-only]
// prior-build-folder contains an unchanged dist/ and docs/. Only disposable profiles and loopback are used.
import {chromium} from 'playwright'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {readFileSync,readdirSync,mkdirSync,writeFileSync} from 'node:fs'
import {extname,join,resolve} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {isDeepStrictEqual} from 'node:util'

const args=process.argv.slice(2)
assert(args[0]&&!args[0].startsWith('-'),'Provide an unmodified directory containing the previous dist/ and docs/')
const old=resolve(args[0]),candidate=process.cwd(),before=args.includes('--before')
assert.notEqual(old,candidate)
const shots=args.includes('--shots')?resolve(args[args.indexOf('--shots')+1]):null
if(shots)mkdirSync(shots,{recursive:true})
const sha=b=>createHash('sha256').update(b).digest('hex')
const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2','.wasm':'application/wasm'}
assert(!(args.includes('--dist-only')&&args.includes('--docs-only')),'Use one target flag or omit both')
const builds=[['dist','/'],['docs','/Mit-Koekken/']].filter(([folder])=>!args.includes(folder==='dist'?'--docs-only':'--dist-only'))
const screens=[
 ['home','hjem'],['cookbook','kogebog'],['recipe/pasta','opskrift'],['fridge','koeleskab'],
 ['matches','match'],['plan','madplan'],['list','indkoeb'],['cook','madlavning'],['finish','smagsnote'],
 ['cookbook','tablet-moerk',924,1480,true],['list','mobil',390,844],
]
function files(dir,base){
 const response=new Map()
 for(const f of readdirSync(dir,{recursive:true,withFileTypes:true})){
   if(!f.isFile())continue
   const full=join(f.parentPath,f.name)
   const url=base+full.slice(dir.length+1).replaceAll('\\','/')
   response.set(url,readFileSync(full))
 }
 assert(response.has(base+'sw.js')&&response.has(base+'index.html'))
 return response
}
function stats(build,base){
 const sw=build.get(base+'sw.js').toString()
 const key=sw.match(/const key='([^']+)'/)[1]
 const cached=JSON.parse(sw.match(/files=(\[.*?\]);/)[1])
 for(const name of cached)assert(build.has(name),name)
 return {key,files:build.size,bytes:[...build.values()].reduce((s,b)=>s+b.length,0),
   cached:cached.length,cacheBytes:cached.reduce((s,n)=>s+build.get(n).length,0)}
}
function testData(build,base){
 const now=Date.now(),date=(offset=0)=>{
   const d=new Date(now);d.setDate(d.getDate()+offset)
   return d.toLocaleDateString('sv-SE',{timeZone:'Europe/Copenhagen'})
 }
 const image=n=>'data:image/webp;base64,'+build.get(base+'photos/'+n+'.webp').toString('base64')
 const photo=(id,img)=>({id,original:img,src:img,thumb:img})
 const i=(name,amount,unit,note='')=>({name,amount,unit,note,group:'',raw:[amount,unit,name].join(' ')})
 const make=(id,title,minutes,ingredients,steps,extra={})=>({
   id,title,minutes,ingredients,steps:steps.map(text=>({text,photos:[]})),servings:2,prep:null,notes:'',
   source:'Egen opskrift',sourceText:'',tags:['Aftensmad'],difficulty:'Let',favorite:false,taste:'',
   collection:'Hverdagsmad',photos:[],updated:now,...extra,
 })
 const pasta=make('pasta','Chilipasta med basilikum',25,[
   i('Pasta',200,'g'),i('Tomater',300,'g'),i('Hvidløg',2,'fed'),i('Basilikum',1,'bundt'),i('Chili',1,'stk','uden kerner'),
 ],['Kog pastaen i letsaltet vand.','Svits hvidløg og chili på en pande. Vend pastaen med tomaterne.','Drys med frisk basilikum inden servering.'],
 {taste:'Stærk',favorite:true,notes:'Gem lidt kogevand til saucen.',photos:[photo('cover',image('chili'))]})
 pasta.steps[1].photos.push(photo('step',image('pasta')))
 const soup=make('suppe','Tomatsuppe',30,[i('Tomater',500,'g'),i('Hvidløg',1,'fed'),i('Løg',1,'stk')],['Skær grønt i tern. Kog det mørt og blend suppen.'],{photos:[photo('soup','/photos/suppe.webp')]})
 const pie=make('taerte','Svampetærte',50,[i('Champignon',150,'g'),i('Smør',50,'g'),i('Æg',3,'stk')],['Bag tærten i ovnen.'],{collection:'Til gæster'})
 const bread=make('broed','Koldhævet brød',65,[i('Hvedemel',500,'g')],['Lad dejen hæve natten over.'],{tags:['Bagning'],collection:'Bagværk'})
 const version={...soup,id:'ny',title:'Tomatsuppe med bagte løg',originalId:'suppe',photos:[],minutes:45}
 const draft=make('kladde','Citronkage med valmuefrø',null,[],[],{sourceImages:[image('pandekager')]})
 const entry=(id,name,amount,unit,extra={})=>({id,name,amount,unit,pack:null,place:'Køleskab',date:'',first:false,confirmed:true,updated:now,...extra})
 return {version:1,recipes:[pasta,pie,soup,bread,version],drafts:[draft],stock:[
    entry('a','Tomater',350,'g',{first:true,date:date(1)}),entry('b','Hvidløg',null,'fed',{confirmed:false}),
    entry('c','Pasta',150,'g',{pack:500,place:'Skab'}),entry('d','Basilikum',1,'bundt',{first:true}),
    entry('e','Chili',2,'stk'),entry('f','Smør',125,'g',{date:date(5)}),entry('g','Æg',6,'stk'),
 ],meals:[
   {id:'m1',recipeId:'pasta',date:date(),locked:true,servings:4},
   {id:'m2',recipeId:'suppe',date:date(1),servings:2},
   {id:'m3',recipeId:'taerte',date:date(2),servings:3},
 ],cook:{id:'tilberedning',recipe:pasta,servings:4,mealId:'m1',step:1,finishNote:'Prøv også med lidt citronsaft.',
   timers:[{id:'t1',name:'Sauce',end:now+27*60000},{id:'t2',name:'Pasta',end:now+420000,left:360000}]},
 manual:[{id:'egen',name:'Kaffe',checked:true}],checks:{},consumed:['forrige'],
 collections:['Hverdagsmad','Til gæster','Bagværk'],mode:{Køleskab:'Spørg mig'},preferences:{Styrke:3},theme:'system',updated:now}
}

function sameData(a,b,label,ignoreTime=false){
 const normalized=JSON.parse(JSON.stringify(a))
 if(ignoreTime)normalized.updated=b.updated
 // Avoid printing embedded photo bytes if an assertion fails.
 const differences=[...new Set([...Object.keys(normalized),...Object.keys(b)])].filter(k=>!isDeepStrictEqual(normalized[k],b[k]))
 assert.deepEqual(differences,[],label)
}
async function stored(p){
 return p.evaluate(()=>new Promise((resolve,reject)=>{
  const db=indexedDB.open('bisses-koekken',1)
  db.onerror=()=>reject(db.error)
  db.onsuccess=()=>{
    const store=db.result.transaction('kitchen').objectStore('kitchen')
    const data=store.get('main'),history=store.get('history')
    store.transaction.oncomplete=()=>{db.result.close();resolve({data:data.result,history:history.result||[]})}
    store.transaction.onabort=()=>reject(store.transaction.error)
  }
 }))
}
async function change(p,hash){
 await p.evaluate(hash=>{location.hash=hash},hash)
 await p.evaluate(async()=>{
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
   window.scrollTo(0,0)
   await document.fonts.ready
   await Promise.all([...document.images].filter(i=>i.loading!=='lazy').map(i=>i.decode()))
 })
}
async function load(p,url){
 await p.goto(url,{waitUntil:'domcontentloaded',timeout:180000})
 await p.locator('main h1').first().waitFor()
 await p.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:210000})
}
const click=(p,name)=>p.getByRole('button',{name,exact:true}).click()
async function restore(p,bytes){
 await change(p,'backup')
 await p.locator('input[aria-label="Vælg backupfil"]').setInputFiles({name:'prøve.json',mimeType:'application/json',buffer:bytes})
 await click(p,'Gendan denne kopi')
 await p.getByText('Din kopi er gendannet.',{exact:false}).first().waitFor()
 await p.reload({waitUntil:'domcontentloaded'})
 await p.getByText('Gemt på enheden',{exact:false}).first().waitFor()
}
async function exportBook(p){
 await change(p,'backup')
 const download=p.waitForEvent('download')
 await click(p,'Eksportér til fil')
 return readFileSync(await (await download).path())
}
async function capture(p,stamp){
 await p.mouse.move(0,0)
 for(const [hash,name,width=1440,height=1000,dark=false] of screens){
   await p.setViewportSize({width,height})
   await p.emulateMedia({colorScheme:dark?'dark':'light'})
   await change(p,hash)
   const el=p.locator('main h1').first()
   await el.waitFor()
   await p.waitForFunction(theme=>document.documentElement.dataset.theme===theme,dark?'dark':'light')
   await p.screenshot({path:join(shots,stamp+'-'+name+'.png'),animations:'disabled'})
 }
 await p.setViewportSize({width:1440,height:1000})
 await p.emulateMedia({colorScheme:'light'})
}
async function checkCache(p,summary){
 const observed=await p.evaluate(async key=>{
  const names=(await caches.keys()).filter(n=>n.startsWith('mit-koekken-'))
  const cache=await caches.open(key)
  const paths=await cache.keys()
  return {names,count:paths.length}
 },summary.key)
 assert.deepEqual(observed,{names:[summary.key],count:summary.cached})
}
async function verifyOffline(p,base){
 await p.context().setOffline(true)
 await p.reload({waitUntil:'domcontentloaded'})
 await p.getByText('Offline · Du arbejder lokalt',{exact:false}).first().waitFor()
 const counts=await p.evaluate(async base=>{
  const [key]=await caches.keys().then(keys=>keys.filter(v=>v.startsWith('mit-koekken-')))
  const cache=await caches.open(key)
  const paths=(await cache.keys()).map(req=>new URL(req.url).pathname)
  const art=paths.filter(path=>path.startsWith(base+'koekken/')&&path.endsWith('.webp'))
  const badges=paths.filter(path=>path.startsWith(base+'koekken/maerker/')&&path.endsWith('.svg'))
  for(const path of [...art,...badges]){
    const img=new Image()
    img.src=path
    await img.decode()
    if(!img.naturalWidth||!img.naturalHeight)throw Error('Offline decoding failed '+path)
  }
  const sprite=await fetch(base+'icons/sprite.svg')
  const xml=new DOMParser().parseFromString(await sprite.text(),'image/svg+xml')
  const ids=[...xml.querySelectorAll('symbol')].map(e=>e.id)
  return [art.length,badges.length,ids.length,new Set(ids).size]
 },base)
 assert.deepEqual(counts,[24,8,167,167],'All illustrations, badges and symbols are available offline')
 await change(p,'cookbook')
 await p.locator('[data-art]').first().waitFor()
 await p.locator('[data-badge="favorite"]').first().waitFor()
 await p.waitForFunction(()=>[...document.querySelectorAll('svg.i use')].some(s=>s.getBBox().width>0))
 const visible=await p.evaluate(base=>{
  const paths=[...document.images].filter(el=>el.naturalWidth>0).map(el=>el.src)
  return [paths.some(x=>x.startsWith('data:image/')),paths.some(x=>x.includes(base+'koekken/maerker/')),paths.some(x=>x.includes(base+'koekken/')&&x.endsWith('.webp')),paths.some(x=>x.includes(base+'photos/'))]
 },base)
 assert.deepEqual(visible,[true,true,true,true],'Offline recipe photo, badge, illustration and embedded example photo')
 await change(p,'cook')
 assert.equal(await p.getByRole('timer').count(),2)
 const step=await p.locator('main img').first().getAttribute('src')
 assert(step?.startsWith('data:image/'))
 await change(p,'finish')
 assert.equal(await p.getByLabel('Smagsnote',{exact:true}).inputValue(),'Prøv også med lidt citronsaft.')
}

async function run(browser,folder,base){
 const prior=files(join(old,folder),base),a=stats(prior,base)
 let current=prior
 const errors=[]
 let offline=false
 const server=createServer((req,res)=>{
   const path=req.url.split('?')[0]
   const name=path===base?base+'index.html':path
   if(offline&&path!==base+'sw.js')errors.push(['Unexpected network fallback while offline',path])
   if(req.method!=='GET'||!current.has(name)){
     errors.push(['local request',req.method,path])
     res.writeHead(404);res.end();return
   }
   const data=current.get(name)
   res.writeHead(200,{'Content-Type':mime[extname(name)]||'application/octet-stream','Cache-Control':'no-cache','Content-Length':data.length})
   res.end(data)
 })
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 const origin='http://127.0.0.1:'+server.address().port
 const url=origin+base
 const profile=async()=>{
   const ctx=await browser.newContext({locale:'da-DK',timezoneId:'Europe/Copenhagen',viewport:{width:1440,height:1000},colorScheme:'light'})
   ctx.setDefaultTimeout(120000)
   await ctx.route(/^https?:/,route=>{
     if(new URL(route.request().url()).origin===origin)return route.continue()
     errors.push('Outside request')
     return route.abort()
   })
   ctx.on('response',r=>{if(r.status()>=400)errors.push([r.status(),new URL(r.url()).pathname])})
   ctx.on('requestfailed',r=>errors.push(['failed',new URL(r.url()).pathname.slice(0,100)]))
   ctx.on('page',p=>{
     p.on('pageerror',e=>errors.push(e.message.slice(0,200)))
     p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))})
   })
   return ctx
 }
 try{
   const ctx=await profile(),p=await ctx.newPage()
   await load(p,url+'#backup')
   await checkCache(p,a)
   const seed=testData(prior,base)
   await restore(p,Buffer.from(JSON.stringify({...seed,cook:undefined})))
   await restore(p,Buffer.from(JSON.stringify(seed)))
   const snap=await stored(p)
   assert(snap.history.length>0)
   sameData(snap.data,seed,'Original restores test data',true)
   const raw=await exportBook(p)
   sameData(JSON.parse(raw),snap.data,'Original export')
   console.log('PASS',folder,'original cache, export',raw.length,'bytes, SHA-256',sha(raw),a)
   if(before){
     if(shots&&folder==='dist'){
       writeFileSync(join(shots,'syntetisk-foer.json'),raw)
       await capture(p,'foer')
     }
     await ctx.close()
     assert.deepEqual(errors,[])
     return
   }
   const next=files(join(candidate,folder),base),b=stats(next,base)
   assert.notEqual(a.key,b.key,'A real update must produce a new cache key')
   assert.deepEqual(JSON.parse(prior.get(base+'manifest.webmanifest')),JSON.parse(next.get(base+'manifest.webmanifest')))
   await change(p,'cook')
   const previousTitle=await p.title()
   // A second idle browser profile must offer an explicit update while the active cook stays on the old build.
   const second=await profile(),fresh=await second.newPage()
   await load(fresh,url+'#backup')
   await checkCache(fresh,a)
   assert.equal((await stored(fresh)).data,undefined)
   current=next
   await Promise.all([p,fresh].map(async tab=>{
     await tab.evaluate(async()=>{
       const reg=await navigator.serviceWorker.getRegistration()
       await reg.update()
     })
     await tab.waitForFunction(async()=>!!(await navigator.serviceWorker.getRegistration()).waiting,null,{timeout:210000})
   }))
   await Promise.all([fresh.waitForEvent('load'),click(fresh,'Opdatér nu')])
   await fresh.locator('main h1').first().waitFor()
   await checkCache(fresh,b)
   assert.equal(await p.title(),previousTitle)
   assert.equal(await p.getByRole('button',{name:'Opdatér nu'}).count(),0)
   assert.equal(await p.getByRole('timer').count(),2)
   assert.deepEqual(await p.evaluate(()=>location.hash),'#cook')
   sameData((await stored(p)).data,snap.data,'Waiting update during active cooking')
   await p.close()
   // Closing the last client should permit the waiting worker to activate naturally.
   const upgraded=await ctx.newPage()
   await load(upgraded,url+'#cook')
   await upgraded.waitForFunction(async key=>{
     const keys=await caches.keys()
     return keys.includes(key)&&keys.filter(k=>k.startsWith('mit-koekken-')).length===1
   },b.key)
   await upgraded.reload({waitUntil:'domcontentloaded'})
   await upgraded.locator('main h1').first().waitFor()
   await checkCache(upgraded,b)
   offline=true
   await verifyOffline(upgraded,base)
   const post=await stored(upgraded)
   sameData(post.data,snap.data,'IndexedDB data and timestamps after update')
   assert(isDeepStrictEqual(post.history,snap.history),'History changed during upgrade')
   const exported=await exportBook(upgraded)
   offline=false
   sameData(JSON.parse(exported),snap.data,'Offline export after update')
   console.log('PASS',folder,'worker upgrade, active session, history, offline, SHA-256',sha(exported),b,
     {buildDelta:b.bytes-a.bytes,cacheDelta:b.cacheBytes-a.cacheBytes})
   if(shots&&folder==='dist'){
     await ctx.setOffline(false)
     await capture(upgraded,'efter')
     sameData((await stored(upgraded)).data,snap.data,'Screen navigation changed saved data')
   }
   await ctx.close()
   assert.equal((await stored(fresh)).data,undefined)
   await restore(fresh,raw)
   sameData((await stored(fresh)).data,snap.data,'New profile imports old export',true)
   sameData(JSON.parse(await exportBook(fresh)),snap.data,'Re-export after restore',true)
   await second.close()
   assert.deepEqual(errors,[])
   console.log('PASS',folder,'separate profile restored all relations, only root updated may differ. No network or console errors.')
 }catch(err){
   console.error(errors.slice(0,5))
   throw err
 }finally{
   server.closeAllConnections()
   await new Promise(resolve=>server.close(resolve))
 }
}
const browser=await chromium.launch({channel:process.env.QA_CHANNEL||'msedge',headless:true,timeout:140000})
try{
 console.log('Browser',browser.version())
 for(const [folder,base] of builds)await run(browser,folder,base)
}finally{await browser.close()}
