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
const context=await browser.newContext({viewport:{width:1440,height:950},colorScheme:'light',reducedMotion:'reduce',locale:'da-DK',timezoneId:'Europe/Copenhagen',hasTouch:true})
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
async function inspect(){
 return await page.evaluate(async()=>{
  await document.fonts.ready
  await Promise.all([...document.images].map(img=>img.decode().catch(()=>{})))
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))
  const doc=document.documentElement
  const clipped=doc.scrollWidth-doc.clientWidth
  const visible=e=>e.getClientRects().length>0&&e.getBoundingClientRect().width>0
  const images=[...document.images].filter(visible)
  const missing=images.filter(i=>!i.complete||!i.naturalWidth).map(i=>i.alt||'uden navn')
  const uses=[...document.querySelectorAll('svg.i use')].filter(e=>visible(e.parentNode))
  const broken=uses.filter(e=>{try{return !e.getBBox().width}catch{return true}}).map(e=>e.getAttribute('href'))
  const bounds=[...document.querySelectorAll('header *,main *,nav *')].filter(visible).filter(e=>{
   const rect=e.getBoundingClientRect()
   return rect.right>doc.clientWidth+1 || rect.left< -1
  }).map(e=>e.tagName+'.'+e.getAttribute('class')+' '+e.textContent?.slice(0,25)).slice(0,6)
  const text=document.querySelector('main')?.innerText||''
  const fonts=['DM Sans','Fraunces'].filter(name=>[...document.fonts].some(f=>f.family.replace(/["']/g,'')===name&&f.status==='loaded'))
  return {clipped,missing,broken,bounds,theme:doc.dataset.theme,empty:text.length<35,head:document.querySelector('main h1')?.innerText||'',
    excerpt:text.slice(0,100),src:images.length,icons:uses.length,fonts:fonts.length}
 })
}
async function matrix(s){
 const id=s.id, index=screens.findIndex(x=>x.id===id)+1
 if(selected&&!selected.includes(id))return
 await show(id,keys[id])
 const themes=['light','dark']
 for(const theme of themes){
  await page.emulateMedia({colorScheme:theme})
  await page.waitForFunction(x=>document.documentElement.dataset.theme===x,theme)
  for(const width of widths){
   const height=heights[width]||900
   await page.setViewportSize({width,height})
   let result=await inspect()
   // A narrow picture source can switch after a resize. Await its new decode.
   for(let retry=0;retry<3 && (result.missing.length||result.broken.length||result.fonts<2);retry++) {
    await page.waitForTimeout(200)
    result=await inspect()
   }
   const errors=[
    ...(result.empty?['Tom visning']:[]),
    ...(result.clipped>1?['Vandret rulning '+result.clipped+' px']:[]),
    ...(result.missing.length?['Billede mangler']:[]),
    ...(result.broken.length?['Ikon mangler']:[]),
    ...(result.fonts<2?['Skrifttype mangler']:[]),
    ...(result.excerpt.includes('Vælg en kilde først')?['Udkast mangler']:[]),
    ...(id==='amount'&&result.head!=='Hvorfor denne mængde?'?['Beregning ikke åbnet']:[])
   ]
   if(errors.length){failures.push({id,theme,width,errors,result});console.warn('FEJL',id,theme,width,errors,result.bounds)}
   const name=String(index).padStart(2,'0')+'-'+id+'-'+width+'-'+theme
   const featured=['home','cookbook','recipe','review','fridge','matches','plan','list','cook']
   const take=mode==='all'||mode==='key'&&(theme==='light'&&width===1440||featured.includes(id)&&((width===390||width===820)&&theme==='light'||width===1280&&theme==='dark'))
   if(take||errors.length)await page.screenshot({path:join(images,name+'.jpg'),fullPage:true,quality:78,animations:'disabled',timeout:30000})
   rows.push([index,s.title,id,agent,width+' × '+height,theme==='light'?'Lys':'Mørk','Emuleret visning med prøvedata','Indhold, to skrifter, synlige billeder og ikoner indlæst uden vandret siderulning',result.src+' billeder · '+result.icons+' ikoner · '+result.fonts+' skrifter · '+result.clipped+' px vandret overløb',errors.length?'Fejlet':'Bestået',errors.join(', ')])
  }
 }
 write()
 console.log(id,rows.length-1,'prøver',failures.length,'fejl')
}
try{
 await page.goto(url,{waitUntil:'domcontentloaded',timeout:60000})
 await page.locator('main').waitFor()
 await matrix(screens.find(s=>s.id==='welcome'))
 await seed()
 for(const s of screens.filter(s=>s.id!=='welcome'))await matrix(s)
 console.log('Færdig',rows.length-1,'prøver',failures.length,'fejl',external.length,'eksterne kald')
 if(failures.length||external.length)process.exitCode=1
} finally {
 write()
 await browser.close()
}

