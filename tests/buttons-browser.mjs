// Standalone browser regression. Pass a running local app URL.
// Uses an isolated browser context with fixture data, never an existing profile.
import {createRequire} from 'node:module'
import {fileURLToPath} from 'node:url'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {resolve,dirname,join} from 'node:path'
const here=dirname(fileURLToPath(import.meta.url)),root=resolve(here,'..')
const require=createRequire(import.meta.url)
const playwright=(()=>{try{return require('playwright')}catch{return require(resolve(dirname(process.execPath),'../node_modules/playwright'))}})()
const url=process.argv[2]||'http://127.0.0.1:4173'
if(!['localhost','127.0.0.1','[::1]'].includes(new URL(url).hostname))throw Error('Kun lokal prøveadresse tilladt.')
const out=resolve(process.argv[3]||join(root,'testresultater'))
const images=join(out,'skærmbilleder')
mkdirSync(images,{recursive:true})
const screens=JSON.parse(readFileSync(join(root,'src/screens.json'),'utf8')).slice(0,34)
const csv=(r)=>r.map(arr=>arr.map(x=>'"'+String(x??'').replaceAll('"','""')+'"').join(';')).join('\r\n')
const rows=[['Nr.','Visning','ID','Browser','CSS-pixel','Tema','Prøve','Forventet','Resultat','Status','Bemærkning']]
const selected=process.env.QA_SCREENS?.split(',')
const widths=(process.env.QA_WIDTHS||'320,390,820,1280,1440').split(',').map(Number)
const heights={320:700,390:844,800:1280,820:1180,1280:800,1440:950}
const mode=process.env.QA_SHOTS??'key'
const browser=await playwright.chromium.launch({headless:true,...(process.env.QA_CHANNEL==='chromium'?{}:{channel:process.env.QA_CHANNEL||'msedge'})})
const agent=(process.env.QA_CHANNEL||'msedge')+' '+browser.version()
const context=await browser.newContext({viewport:{width:1440,height:950},colorScheme:'light',reducedMotion:'reduce',locale:'da-DK',timezoneId:'Europe/Copenhagen',hasTouch:true,permissions:[],serviceWorkers:"block"})
const page=await context.newPage()
const failures=[],external=[]
const write=()=>{
 writeFileSync(join(out,'layout.csv'),'\uFEFF'+csv(rows),'utf8')
 writeFileSync(join(out,'fejl.json'),JSON.stringify({failures,external},null,2))
}
page.on('pageerror',e=>failures.push({page:page.url().split('#')[1],error:e.message}))
page.on('request',req=>{
 const dest=new URL(req.url())
 if(['http:','https:'].includes(dest.protocol)&&dest.origin!==new URL(url).origin)external.push(dest.origin)
})
page.setDefaultTimeout(45000)
const show=async(id,key='')=>{
 const title=screens.find(s=>s.id===id).title
 await page.evaluate(hash=>{location.hash=hash},'#'+id+(key?'/'+encodeURIComponent(key):''))
 await page.waitForFunction(title=>document.title.startsWith(title+' · '),title)
 await page.evaluate(()=>window.scrollTo(0,0))
}

const keys={recipe:'demo-pasta',version:'demo-pasta',gallery:'demo-pasta',editor:'demo-pasta',ingredient:'qa-cream',amount:'fløde|ml'}
async function seed(){
 await show('home')
 await page.getByRole('button',{name:'Vis eksempler'}).click()
 await page.waitForFunction(()=>!!document.querySelector('.recipeCard'))
 await page.waitForFunction(()=>document.querySelector('footer')?.innerText.includes('Gemt på enheden'))
 await page.evaluate(async()=>{
  const db=await new Promise((ok,fail)=>{const req=indexedDB.open('bisses-koekken');req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error)})
  await new Promise((ok,fail)=>{
   const tx=db.transaction('kitchen','readwrite'),os=tx.objectStore('kitchen'),req=os.get('main')
   tx.oncomplete=()=>ok();tx.onabort=()=>fail(tx.error)
   req.onsuccess=()=>{
    const d=req.result
    const pasta=d.recipes.find(r=>r.id==='demo-pasta')
    pasta.collection='Hverdagsmad'
    d.recipes.splice(3,0,{...pasta,id:'qa-long',title:'Hjemmelavet sommerpasta med langtidsbagte cherrytomater, hvidløg og friskreven parmesan fra en virkelig lang opskrift',collection:'Gæstemad'})
    d.recipes.push({...pasta,id:'qa-archived',title:'Penne med krydderurter',archived:true})
    d.collections=['Hverdagsmad','Gæstemad']
    d.stock=[
     ['qa-cream','Fløde',75,'ml',250,true],['qa-milk','Mælk',null,'ml',1000,false],
     ['qa-mushrooms','Champignoner',250,'g',250,true],['qa-tomatoes','Tomater',3,'stk.',6,false],
     ['qa-pepper','Rød chili',1,'stk.',2,false],['qa-chicken','Kyllingebryst',400,'g',500,false],
     ['qa-pasta','Rigatoni',500,'g',500,false],['qa-egg','Æg',6,'stk.',12,false]
    ].map(([id,name,amount,unit,pack,first])=>({id,name,amount,unit,pack,first,date:'',place:id==='qa-pasta'?'Skab':'Køleskab',confirmed:amount!==null,updated:Date.now()}))
    const localDate=(n)=>{const date=new Date();date.setDate(date.getDate()+n);return new Date(+date-date.getTimezoneOffset()*60000).toISOString().slice(0,10)}
    d.meals=['pasta','suppe','risotto','salat'].map((name,i)=>({id:'qa-day'+i,recipeId:'demo-'+name,servings:2,date:localDate(i),locked:i===1}))
    d.cook={id:'qa-cook',recipe:pasta,servings:4,step:0,timers:[{id:'pasta',name:'Pasta',end:Date.now()+600000,left:426000}],mealId:'qa-day0'}
    d.updated=Date.now()
    os.put(d,'main')
   }
  })
  db.close()
 })
 await page.reload({waitUntil:'domcontentloaded'})
 await page.locator('main').waitFor()
 await show('text')
 await page.locator('textarea').first().fill('Pandekager med blåbær\n2 personer · 20 min.\nIngredienser\n1½ dl mælk\n0,5 tsk. salt\n125 g mel\nFremgangsmåde\nRør dejen sammen.\nBages ved ??? °C.')
 await page.getByRole('button',{name:'Gennemgå udkast'}).click()
 await page.waitForURL('**#review')
 await show('fridgeScan')
 const card=await page.evaluate(()=>{
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
  canvas.width=820;canvas.height=520
  ctx.fillStyle='white';ctx.fillRect(0,0,820,520)
  ctx.fillStyle='#153f33';ctx.font='bold 80px Arial';ctx.fillText('MÆLK 1 L',150,190);ctx.fillText('FLØDE 250 ML',100,340)
  return canvas.toDataURL('image/png').split(',')[1]
 })
 const files=[1,2].map(n=>({name:'Prøveetiket-'+n+'.png',mimeType:'image/png',buffer:Buffer.from(card,'base64')}))
 await page.locator('.scanRoot input[type=file]').setInputFiles(files)
 await page.locator('.scanPage').nth(1).waitFor()
 await page.getByRole('button',{name:'Læs etiketter lokalt'}).click()
 await page.waitForURL('**#confirm',{timeout:150000})
 if(!await page.locator('.scanStock').count())await page.getByRole('button',{name:'Tilføj vare',exact:true}).click()
}

const report=[],seen=new Set()
await context.route('**/*',route=>{
 const u=new URL(route.request().url())
 if(u.origin!==new URL(url).origin||route.request().method()!=='GET')return route.abort()
 return route.continue()
})
await context.addInitScript(()=>{
 window.__nativeEvents=[]
 for(const key of ['SpeechRecognition','webkitSpeechRecognition'])Object.defineProperty(window,key,{value:undefined})
 if(navigator.mediaDevices)navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('Denied','NotAllowedError')}
 window.print=()=>window.__nativeEvents.push('print')
 window.open=()=>{window.__nativeEvents.push('open');return null}
 document.addEventListener('click',e=>{if(e.target instanceof HTMLInputElement&&e.target.type==='file')window.__nativeEvents.push('file')},true)
 window.__list=()=>[...document.querySelectorAll('button,summary,[role=button]')].filter(el=>!el.matches(':disabled')&&el.getClientRects().length&&el.closest('[hidden]')===null)
 window.__label=el=>(el.getAttribute('aria-label')||el.getAttribute('title')||el.innerText||el.className||'?').trim().replace(/\s+/g,' ').slice(0,86)
 window.__snapshot=()=>[location.hash,document.body.innerText,JSON.stringify(window.__nativeEvents),[...document.querySelectorAll('input,textarea,select,button,details')].map(e=>[e.value,e.checked,e.open,e.disabled,e.className,e.getAttribute('aria-pressed'),e.getAttribute('aria-expanded')].join('|')).join('/')].join('|')
})
page.on('dialog',async dialog=>{await dialog.dismiss()})
page.on('filechooser',()=>{})
async function probe(id){
 const visit=async()=>{if(page.url().split('#')[1]?.split('/')[0]===id)await show(id==='home'?'settings':'home')
 await show(id,keys[id])}
 await visit()
 const targets=await page.evaluate(()=>window.__list().map(b=>[window.__label(b),b.closest('header,footer,nav')?.tagName||'main',b.getAttribute('aria-pressed')]))
 for(const [name,section,pressed] of targets){
   const key=(section==='main'?id:section)+'|'+name.replace(/\d+/g,'#')
   if(seen.has(key)||pressed==='true'||id==='welcome'&&name.includes('Vis eksempler'))continue
   seen.add(key)
   const result=await page.evaluate(async(name)=>{
     const btn=window.__list().find(e=>window.__label(e)===name)
     if(!btn)return 'changed'
     btn.scrollIntoView({block:'center',behavior:'instant'})
     const before=window.__snapshot(),y=scrollY
     let click=false
     btn.addEventListener('click',()=>click=true,{once:true})
     btn.click()
     for(let i=0;i<5;i++){
       await new Promise(resolve=>requestAnimationFrame(resolve))
       if(window.__snapshot()!==before||Math.abs(scrollY-y)>4)return click?'response':'blocked'
     }
     return click?'inspect':'blocked'
   },name)
   report.push([id,name,result])
   await page.keyboard.press('Escape')
   await visit()
 }
 console.log(id,targets.length,report.length,failures.length)
 writeFileSync(join(out,'buttons.json'),JSON.stringify({report,failures,external},null,2))
}
try{
 await page.goto(url+'#welcome');await page.locator('main').waitFor()
 await probe('welcome')
 await seed()
 const ids=screens.map(s=>s.id).filter(k=>!['welcome','new','editor','finish','cook','recipe','confirm','review','version','fridge','ingredient','amount','gallery'].includes(k))
 for(const id of ['review','confirm','gallery','version','amount',...ids,'fridge','ingredient','recipe','editor','new','cook','finish']){
  try{await probe(id)}catch(e){failures.push([id,e.message.slice(0,200)]);console.log('problem',id,e.message.slice(0,110))}
 }
 console.log('Calls',report.length,'to check',report.filter(r=>r[2]!=='response').length,'errors',failures.length)
 if(failures.length||report.some(r=>r[2]==='blocked'))process.exitCode=1
}finally{
 writeFileSync(join(out,'buttons.json'),JSON.stringify({report,failures,external},null,2))
 await browser.close()
}
