// Accessibility checks in one disposable profile. No hosted app, API or real kitchen.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {fileURLToPath} from 'node:url'
import {initial,validate} from '../src/store.ts'
import {blank,emptyStock} from '../src/types.ts'
import {parseIngredient} from '../src/domain.ts'

const sizes=[[320,740],[390,844],[924,1480],[1480,924],[1366,768],[1920,1080]]
const routes=['home','cookbook','recipe/qa','fridge','matches','plan','list','cook','finish']
const recipe={...blank('Langtidsbagte cherrytomater med friskrevet parmesan og basilikum fra vindueskarmen'),id:'qa',
  servings:2,minutes:25,favorite:true,notes:'Smag til med peber.',
  ingredients:['200 g tomater','100 g parmesan','1 bundt frisk basilikum'].map(parseIngredient),
  steps:[{text:'Fordel tomaterne i en bradepande og bag dem i ovnen.',photos:[]}]}
const today=new Date()
const date=new Date(+today-today.getTimezoneOffset()*60000).toISOString().slice(0,10)
const seed=validate({...initial(),updated:Date.now(),recipes:[recipe],
  meals:[{id:'slot',recipeId:'qa',servings:4,date,locked:true}],
  manual:[{id:'manual',name:'Koldpresset ekstra jomfruolivenolie fra det sydlige Italien',checked:false}],
  stock:[
    {...emptyStock(),name:'tomater',first:true,confirmed:true,amount:150,unit:'g'},
    {...emptyStock(),name:'Langtidsmodnet parmesan med en usædvanlig lang varebetegnelse'}
  ],cook:{id:'cook',recipe,step:0,servings:2,finishNote:'Lidt længere tid i ovnen.',
    timers:[{id:'timer',name:'Langtidsbagte cherrytomater med krydderurter',left:331000,end:Date.now()}]}})
const root=fileURLToPath(new URL('../',import.meta.url))
const server=await createServer({root,configFile:false,envFile:false,cacheDir:'node_modules/.vite-design-touch',
  define:{'import.meta.env.VITE_KITCHEN_URL':JSON.stringify('https://test.invalid')},
  server:{host:'127.0.0.1',port:0,open:false,hmr:false,watch:null}})
let browser
try {
  await server.listen()
  const origin='http://127.0.0.1:'+server.httpServer.address().port
  browser=await chromium.launch({channel:process.env.QA_CHANNEL||'msedge',headless:true,timeout:120000})
  const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,locale:'da-DK',colorScheme:'light',
    serviceWorkers:'block',reducedMotion:'reduce'})
  const issues=[]
  p.on('pageerror',e=>issues.push(e.message))
  await p.route('**/*',route=>{
    if(new URL(route.request().url()).origin===origin)return route.continue()
    issues.push('Uventet netværkskald')
    return route.abort()
  })
  p.setDefaultTimeout(75000)
  await p.goto(origin,{timeout:150000})
  await p.locator('main').waitFor()
  await p.evaluate(seed=>new Promise((resolve,reject)=>{
    const req=indexedDB.open('bisses-koekken')
    req.onerror=()=>reject(req.error)
    req.onsuccess=()=>{
      const db=req.result
      const tx=db.transaction('kitchen','readwrite')
      tx.objectStore('kitchen').put(seed,'main')
      tx.oncomplete=()=>{db.close();resolve()}
      tx.onabort=()=>reject(tx.error)
    }
  }),seed)
  await p.reload()
  await p.locator('main').waitFor()
  const btn=name=>p.getByRole('button',{name,exact:true})
  const jump=route=>p.evaluate(route=>{location.hash=route},route)
  await jump('recipe/qa')
  await btn('Flere personer').waitFor()
  await p.evaluate(()=>document.querySelector('main').focus())
  const keyboardTarget=async()=>{
    return p.evaluate(()=>{
      const el=document.activeElement,rect=el.getBoundingClientRect(),style=getComputedStyle(el)
      const bottom=document.querySelector('nav.mobile')?.getBoundingClientRect()
      return el.matches(':focus-visible')&&style.outlineStyle!=='none'&&parseFloat(style.outlineWidth)>=2&&
        rect.top>=0&&rect.bottom<=(bottom?.height?bottom.top:innerHeight)+1
    })
  }
  await p.keyboard.press('Tab')
  assert(await keyboardTarget(),'Efter Tab skal første kontrol og fokusrammen være synlige over bundmenuen')
  await btn('Færre personer').focus()
  await p.keyboard.press('Tab')
  assert(await btn('Flere personer').evaluate(b=>b===document.activeElement))
  assert(await keyboardTarget(),'Portionstrin skal være synligt ved tastaturfokus')
  await p.keyboard.press('Space')
  assert.match(await p.locator('.count').first().innerText(),/3 pers/)
  await jump('cook')
  await btn('Stop').waitFor()
  await btn('Stop').focus()
  await p.keyboard.press('Enter')
  await p.locator('dialog[open]').waitFor()
  assert(await p.evaluate(()=>!!document.activeElement.closest('dialog')))
  await p.keyboard.press('Escape')
  await p.locator('dialog[open]').waitFor({state:'detached'})
  const restored=await btn('Stop').evaluate(async b=>{
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
    return b===document.activeElement
  })
  if(!restored)issues.push('Dialog skal gendanne fokus')
  console.log('PASS tastatur, portionsvalg, fokus over bundmenu og Escape. Gendannet fokus',restored)

  const failures=new Set()
  let views=0,controls=0
  for(const [width,height] of sizes){
    await p.setViewportSize({width,height})
    for(const theme of ['light','dark']){
      await p.emulateMedia({colorScheme:theme})
      await p.waitForFunction(t=>document.documentElement.dataset.theme===t,theme)
      const report=await p.evaluate(async routes=>{
        const out={problems:[],views:0,controls:0},doc=document.documentElement
        const frame=()=>new Promise(resolve=>requestAnimationFrame(()=>resolve()))
        for(const route of routes){
          location.hash=route
          await new Promise(resolve=>addEventListener('hashchange',resolve,{once:true}))
          await frame()
          await frame()
          await document.fonts.ready
          const issue=(...args)=>out.problems.push([route,...args].join(' · '))
          if(document.activeElement!==document.querySelector('main'))issue('Manglende hovedfokus')
          for(const zoom of [100,200]){
            doc.style.fontSize=zoom+'%'
            out.views++
            const visible=el=>el.getClientRects().length&&el.getBoundingClientRect().width
            const label=el=>(el.getAttribute('aria-label')||el.innerText||el.title||el.className||el.tagName).trim().slice(0,40)
            const elements=[...document.querySelectorAll('button:not(.skip),a,summary,select,input,textarea')].filter(visible)
            for(const el of elements){
              const hit=el.matches('input[type="checkbox"],input[type="radio"]')?el.closest('label')||el:el
              const {width:w,height:h,left,right}=hit.getBoundingClientRect()
              if(w<43.99||h<43.99)issue(zoom,label(hit),Math.round(w)+'×'+Math.round(h))
              if(left< -1||right>doc.clientWidth+1)issue(zoom,label(hit),'Uden for skærmen')
              if(el.matches('button,a,summary')&&!(el.innerText.trim()||el.title||el.getAttribute('aria-label')||el.querySelector('img[alt]:not([alt=""])')))issue(zoom,label(el),'Navn mangler')
              out.controls++
            }
            if(doc.scrollWidth>doc.clientWidth+1){
              const bad=[...document.querySelectorAll('body *')].filter(e=>visible(e)&&e.getBoundingClientRect().right>doc.clientWidth+1)
              issue(zoom,'Overløb '+(doc.scrollWidth-doc.clientWidth),bad.slice(0,3).map(e=>e.tagName+'.'+e.getAttribute('class')).join(' '))
            }
          }
          doc.style.removeProperty('font-size')
        }
        return out
      },routes)
      views+=report.views
      controls+=report.controls
      for(const problem of report.problems){
        const key=width+' · '+problem
        if(!failures.has(key)&&failures.size<30)console.log(key)
        failures.add(key)
      }
    }
    console.log(width+'×'+height,views,'visninger',controls,'trykflader',failures.size,'unikke fejl')
  }
  assert.deepEqual(issues,[])
  assert.equal(failures.size,0)
  console.log('PASS 100 og 200 % tekststørrelse i systemstyret lys og mørk visning',browser.version())
} finally {
  await browser?.close()
  await server.close()
}
