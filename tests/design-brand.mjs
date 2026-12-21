// Probe both actual Vite builds in disposable browser profiles. No outside requests.
import {chromium} from 'playwright'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {extname,resolve,sep} from 'node:path'
import assert from 'node:assert/strict'
import {initial} from '../src/store.ts'
import {blank} from '../src/types.ts'

const widths=[320,365,366,390,680,681,840,841,924,1000,1001,1050,1051,1150,1151,1366,1480,1920]
const root=fileURLToPath(new URL('../',import.meta.url))
const types={'.html':'text/html;charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2'}
const errors=[]
const server=createServer(async (req,res)=>{
 try{
  const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname)
  if(path==='/api/status')return res.writeHead(200,{'Content-Type':'application/json'}).end('{"sync":false,"ai":false,"link":true}')
  const base=path.startsWith('/Mit-Koekken/')?'/Mit-Koekken/':'/'
  const dir=resolve(root,base==='/'?'dist':'docs')
  const file=resolve(dir,path.slice(base.length)||'index.html')
  assert(file.startsWith(dir+sep))
  const data=await readFile(file)
  res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream'}).end(data)
 }catch(e){errors.push(e.message);res.writeHead(404).end()}
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
const origin='http://127.0.0.1:'+server.address().port
const browser=await chromium.launch({channel:process.env.QA_CHANNEL||'msedge',headless:true,timeout:140000})
async function verify(base){
 const context=await browser.newContext({locale:'da-DK',colorScheme:'light',hasTouch:true,serviceWorkers:'block'})
 try{
  const p=await context.newPage()
  await p.route('**/*',r=>{
   if(new URL(r.request().url()).origin===origin)return r.continue()
   errors.push('External request');return r.abort()
  })
  p.on('pageerror',err=>errors.push(err.message))
  p.setDefaultTimeout(75000)
  await p.goto(origin+base,{timeout:150000})
  const home=p.getByRole('link',{name:'Mit Køkken – hjem',exact:true})
  await home.waitFor()
  assert.equal(await home.count(),1)
  assert.equal(await home.getAttribute('href'),'#home')
  assert.equal(await home.innerText(),'')
  const pageStart=await p.evaluate(()=>performance.timeOrigin)
  await p.evaluate(()=>document.fonts.ready)
  let views=0
  for(const route of ['home','settings']){
   await p.evaluate(r=>{location.hash=r},route)
   if(route==='settings')await p.getByRole('heading',{name:'Indstillinger',exact:true}).waitFor()
   for(const width of widths){
    await p.setViewportSize({width,height:width===924?1480:width===1480?924:860})
    for(const theme of ['dark','light']){
     await p.emulateMedia({colorScheme:theme})
     await p.waitForFunction(t=>document.documentElement.dataset.theme===t,theme)
     const file=(width<=365?'mark':'mit-koekken')+(theme==='dark'?'-inverse':'')+'.svg'
     const url=origin+base+'brand/'+file
     await p.waitForFunction(u=>document.querySelector('.mk-brand img')?.currentSrc===u,url)
     const problems=await p.evaluate(async ({compact,actions})=>{
      const doc=document.documentElement,img=document.querySelector('.mk-brand img')
      await img.decode()
      const out=[]
      const rect=el=>el.getBoundingClientRect()
      const bar=document.querySelector('.bar')
      for(const size of [100,200]){
       doc.style.fontSize=size+'%'
       const issue=(...args)=>out.push([size,...args])
       const ratio=compact?1:542/128
       if(Math.abs(rect(img).width/rect(img).height-ratio)>0.01)issue('ratio',rect(img).width,rect(img).height)
       if(doc.scrollWidth>doc.clientWidth+1)issue('overflow',doc.scrollWidth,doc.clientWidth)
       const buttons=[...bar.querySelectorAll('button,a')].filter(el=>el.checkVisibility())
       if(buttons.filter(el=>el.tagName==='BUTTON').length!==actions)issue('actions')
       const order=buttons.sort((a,b)=>rect(a).left-rect(b).left)
       for(let i=0;i<order.length;i++){
        const el=order[i],r=rect(el),name=el.ariaLabel||el.textContent
        if(r.width<43.99||r.height<43.99||r.left<0||r.right>doc.clientWidth+1)issue('bounds',name,r.width,r.height,r.right)
        if(i>0&&rect(order[i-1]).right>r.left+0.1)issue('overlap',name)
        if(el.scrollWidth>el.clientWidth+1)issue('clipped',name,el.clientWidth,el.scrollWidth)
       }
      }
      doc.style.removeProperty('font-size')
      return out
     },{compact:width<=365,actions:route==='home'?3:4})
     assert.deepEqual(problems,[],[base,route,width,theme,JSON.stringify(problems)].join(' '))
     views+=2
    }
   }
  }
  await p.locator('header .row button').first().focus()
  await p.keyboard.press('Shift+Tab')
  await home.focus()
  assert(await home.evaluate(el=>el.matches(':focus-visible')&&parseFloat(getComputedStyle(el).outlineWidth)>=2))
  await p.keyboard.press('Enter')
  await p.waitForURL(/#home$/)
  const theme=p.locator('header').getByRole('button',{name:'Skift tema'})
  await theme.tap()
  await p.waitForFunction(()=>document.querySelector('.mk-brand img').currentSrc.endsWith('mit-koekken-inverse.svg'))
  await theme.tap()
  await p.waitForFunction(()=>document.querySelector('.mk-brand img').currentSrc.endsWith('mit-koekken.svg'))
  assert.equal(pageStart,await p.evaluate(()=>performance.timeOrigin))
  console.log('PASS',base,views,'brand views, light/dark/system, 100/200% text, all buttons, keyboard and touch')

  // Two same-title recipes must remain independent, including their cover photos and badges.
  await p.waitForFunction(()=>document.querySelector('footer')?.innerText.includes('Gemt på enheden'))
  const title='Gulerodssuppe med appelsin og langtidsristede græskarkerner'
  const img='/photos/pasta.webp'
  const pair=[{...blank(title),id:'first',photos:[{id:'p',src:img,thumb:img,original:img}]},{...blank(title),id:'second'}]
  await p.evaluate(seed=>new Promise((ok,fail)=>{
   const open=indexedDB.open('bisses-koekken')
   open.onsuccess=()=>{
    const db=open.result,tx=db.transaction('kitchen','readwrite')
    tx.objectStore('kitchen').put(seed,'main')
    tx.oncomplete=()=>{db.close();ok()}
    tx.onabort=()=>fail(tx.error)
   }
  }),{...initial(),recipes:pair,updated:Date.now()})
  await p.reload()
  await p.locator('main h1').first().waitFor()
  await p.evaluate(()=>{location.hash='cookbook'})
  const cards=p.locator('.libraryGrid [data-mk=RecipeCard]')
  await cards.first().waitFor()
  assert.equal(await cards.count(),2)
  await cards.first().locator('img[src$="/photos/pasta.webp"]').evaluate(i=>i.decode())
  await cards.last().locator('[data-art=carrot-soup]').evaluate(i=>i.decode())
  await cards.last().getByRole('button').tap()
  await cards.last().locator('[data-badge=favorite]').waitFor()
  assert.equal(await cards.first().getByRole('button').getAttribute('aria-pressed'),'false')
  assert.match(p.url(),/#cookbook$/)
  await cards.last().getByRole('link').tap()
  await p.waitForURL(/#recipe\/second$/)
  await p.goBack()
  await cards.last().waitFor()
  await p.reload()
  await cards.last().locator('[data-badge=favorite]').waitFor()
  assert.equal(await cards.first().getByRole('button').getAttribute('aria-pressed'),'false')
  console.log('PASS',base,'same title, independent favourite, photo priority, illustration, detail, history and reload')
 }finally{await context.close()}
}
try{
 for(const base of ['/','/Mit-Koekken/'])await verify(base)
 assert.deepEqual(errors,[])
 console.log('PASS logo C',browser.version())
}finally{await browser.close();server.closeAllConnections();server.close()}
