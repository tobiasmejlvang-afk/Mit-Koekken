// Real model, UI and local storage. Use a built app, not the Vite dev server.
// node tests/vision-browser.mjs [http://127.0.0.1:4912/Mit-Koekken/] food-01 food-02
// BASE_URL and VISION_DIR are optional. Keep fixtures and expected.json outside Git.
// expected.json is an array of {file:"food-01.jpg",expected:["æble"]}. No URL is fetched.
// Use --shelf for the multi-item detector. An empty expected array means no detection.
import assert from 'node:assert/strict'
import {readFileSync,realpathSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {basename,extname,resolve,relative,isAbsolute,sep} from 'node:path'
import {chromium} from 'playwright'
import {art,badges} from '../src/koekken/design.ts'

// Only the bundled files, still requiring a local GET without query or body.
const designAssets=new Set([
 'koekken/ai.svg',
 ...Object.keys(art).map(id=>'koekken/'+id+'.webp'),
 ...Object.keys(badges).map(id=>'koekken/maerker/'+id+'.svg')
])

const args=process.argv.slice(2)
const base=new URL(/^https?:\/\//.test(args[0])?args.shift():process.env.BASE_URL||'http://127.0.0.1:4173/')
if(!base.pathname.endsWith('/'))base.pathname+='/'
const local=['127.0.0.1','localhost','[::1]'].includes(base.hostname)
assert.ok(local||base.href==='https://tobiasmejlvang-afk.github.io/Mit-Koekken/','Use localhost or the published Mit Køkken app.')
assert.ok(!base.username&&!base.password&&!base.search&&!base.hash)
const shelf=args.includes('--shelf')
const ids=args.filter(s=>s!=='--shelf')
if(!ids.length)ids.push('food-01','food-02')
assert.ok(ids.length<=8,'Max. eight images per batch.')
const root=realpathSync(fileURLToPath(new URL('../',import.meta.url)))
const dir=realpathSync(process.env.VISION_DIR||resolve(root,'../../work/vision-test'))
const inside=(dir,file)=>{
  const rel=relative(dir,file)
  return rel!=='..'&&!rel.startsWith('..'+sep)&&!isAbsolute(rel)
}
assert.ok(!inside(root,dir),'Keep test photos outside the repository.')
const manifest=JSON.parse(readFileSync(resolve(dir,'expected.json'),'utf8'))
const normalize=s=>s.toLocaleLowerCase('da-DK').normalize('NFC').trim()
const cases=ids.map(id=>{
  const row=manifest.find(({file})=>file===id||basename(file,extname(file))===id)
  assert.ok(row&&Array.isArray(row.expected),'Select a named fixture in expected.json.')
  const path=realpathSync(resolve(dir,row.file))
  assert.ok(inside(dir,path)&&!inside(root,path)&&/\.(png|jpe?g|webp)$/i.test(path))
  return {path,expected:row.expected.map(normalize)}
})

const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true,timeout:120000})
try{
  const ctx=await browser.newContext({locale:'da-DK',viewport:{width:390,height:844},hasTouch:true,isMobile:true,
    serviceWorkers:'block',permissions:[],reducedMotion:'reduce'})
  const errors=[],models=[],workers=[]
  // Only serve static files and the local capability check. No sign-in, external API,
  // image upload, WebSocket, pre-existing profile or access to a real household.
  await ctx.route('**/*',route=>{
    const r=route.request(),u=new URL(r.url()),path=u.pathname.slice(base.pathname.length)
    if(['blob:','data:'].includes(u.protocol))return route.continue()
    const asset=designAssets.has(path)||!path||path==='api/status'||/^(?:index\.html|manifest\.webmanifest|favicon\.ico|(?:assets|brand|icons|fonts|photos|vision|ocr)\/[\w./-]+)$/.test(path)
    if(u.origin!==base.origin||!u.pathname.startsWith(base.pathname)||u.search||!asset||r.method()!=='GET'||r.postDataBuffer()!==null){
      errors.push('Blocked unexpected network request ('+r.method()+')')
      return route.abort()
    }
    if(path.endsWith('.onnx'))models.push(basename(path))
    return route.continue()
  })
  await ctx.routeWebSocket('**/*',socket=>{errors.push('Blocked unexpected WebSocket');return socket.close()})
  const page=await ctx.newPage()
  page.setDefaultTimeout(90000)
  page.on('pageerror',err=>errors.push(err.message))
  page.on('worker',worker=>{if(worker.url().endsWith('/vision/worker.mjs'))workers.push(worker)})
  const button=name=>page.getByRole('button',{name,exact:true})
  const tap=async locator=>{
    await locator.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}))
    await locator.tap()
  }
  const names=()=>page.locator('.scanStock input[aria-label^="Råvare "]').evaluateAll(nodes=>nodes.map(e=>e.value))
  const checkboxes=page.locator('.scanStock input[aria-label^="Medtag vare "]')
  const sizes=[[320,700],[820,1180],[1280,800],[1440,950],[390,844]]
  async function layout(stage){
    for(const [width,height] of sizes){
      await page.setViewportSize({width,height})
      const result=await page.evaluate(async()=>{
        await document.fonts.ready
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
        const doc=document.documentElement
        return [innerWidth,innerHeight,doc.scrollWidth-doc.clientWidth]
      })
      assert.deepEqual(result,[width,height,0],stage+' at '+width+'×'+height)
    }
  }
  async function scan(repeat){
    await tap(button(shelf?'Flere varer':'Nærbillede'))
    assert.equal(await button(shelf?'Flere varer':'Nærbillede').getAttribute('aria-pressed'),'true')
    assert.equal(await page.getByLabel('Læs også etiketter').isChecked(),false)
    if(repeat)assert.equal(await page.evaluate(()=>navigator.onLine),false,'Offline rescan expected')
    const start=performance.now()
    await tap(button('Genkend råvarer'))
    const failure=page.locator('.scanRoot [role="alert"]')
    await page.locator('.visionResult').or(failure).first().waitFor({timeout:135000*cases.length})
    const elapsed=Math.round(performance.now()-start)
    if(await failure.isVisible())throw Error(await failure.innerText())
    const meta=await page.locator('.scanAside small').filter({hasText:'Kun på enheden'}).innerText()
    assert.equal(meta.includes(cases.length+' genbrugt'),repeat,meta)
    assert.ok(await button('Bekræft udvalg (0)').isDisabled())
    assert.equal(await checkboxes.evaluateAll(nodes=>nodes.some(e=>e.checked)),false)
    console.log(meta,repeat?'Offline rescan':'First scan',elapsed+' ms from tap to results')
    return names()
  }
  await page.goto(base.href+'#fridgeScan',{waitUntil:'domcontentloaded',timeout:120000})
  await page.locator('.visionModes').waitFor()
  assert.ok(await button('Genkend råvarer').isDisabled())
  await page.locator('.scanRoot input[type=file]').setInputFiles(cases.map(c=>c.path))
  await page.locator('.scanPage').nth(cases.length-1).waitFor()
  await page.locator('.scanPreview canvas').waitFor()
  await layout('capture')
  const first=await scan(false)
  assert.ok(workers.length>0&&models.length>0,'Expected to load the real local image model.')
  const calls=models.length
  await tap(button('Tag nyt billede'))
  await page.locator('.scanPreview canvas').waitFor()
  await ctx.setOffline(true)
  try{assert.deepEqual(await scan(true),first)}finally{await ctx.setOffline(false)}
  assert.equal(models.length,calls,'An identical rescan must not fetch another model.')
  await layout('suggestions')

  const choices=new Map()
  for(const [index,{expected}] of cases.entries()){
    if(cases.length>1)await tap(button('Foto '+(index+1)))
    const photo=page.locator('.visionPhoto img')
    await photo.evaluate(i=>i.decode())
    const marks=page.locator('.visionMarks button')
    const labels=(await marks.allTextContents()).map(s=>normalize(s.replace(/^\d+\s*·\s*/,'')))
    if(!expected.length){
      assert.equal(labels.length,0,'Unexpected suggestion on negative control '+(index+1))
      assert.equal(await page.locator('.visionPhoto .visionBox').count(),0)
      continue
    }
    const match=labels.findIndex(name=>expected.includes(name))
    assert.ok(match>=0,'Photo '+(index+1)+' expected '+expected.join('/')+', found '+labels.join(', '))
    const mark=marks.nth(match)
    const n=parseInt(await mark.innerText(),10)
    assert.equal(normalize(first[n-1]),labels[match])
    await tap(mark)
    assert.equal(await mark.getAttribute('aria-pressed'),'true')
    const box=page.locator('.visionPhoto .visionBox.isChosen').first()
    await box.waitFor()
    const valid=await box.evaluate(e=>{
      const p=e.parentNode.querySelector('img').getBoundingClientRect(),b=e.getBoundingClientRect(),style=getComputedStyle(e)
      return b.width>2&&b.height>2&&b.left>=p.left-2&&b.top>=p.top-2&&b.right<=p.right+2&&b.bottom<=p.bottom+2&&
        style.position==='absolute'&&+style.opacity>0&&(parseFloat(style.borderWidth)>0||parseFloat(style.outlineWidth)>0||style.boxShadow!=='none')
    })
    assert.ok(valid,'The highlight must be visible and aligned with its photo.')
    await tap(button('Gå til '+first[n-1]))
    assert.ok(await checkboxes.nth(n-1).evaluate(e=>e===document.activeElement&&!e.checked))
    choices.set(n,first[n-1])
  }
  const selected=[...choices].slice(0,2)
  if(selected.length){
    await tap(button('Vælg alle'))
    assert.ok(await checkboxes.evaluateAll(nodes=>nodes.every(e=>e.checked)))
    await tap(button('Fravælg alle'))
    assert.ok(await checkboxes.evaluateAll(nodes=>nodes.every(e=>!e.checked)))
    for(const [i,[n]] of selected.entries()){
      await tap(checkboxes.nth(n-1))
      const card=page.locator('.scanStock').nth(n-1)
      for(const field of ['Restmængde','Enhed','Pakningsstørrelse','Aflæst dato, valgfri']){
        assert.equal(await card.getByLabel(field,{exact:true}).inputValue(),'','No inferred '+field)
      }
      if(i===1){
        await card.getByLabel('Restmængde').fill('250')
        await card.getByLabel('Enhed',{exact:true}).fill('g')
        await card.getByLabel('Placering').selectOption({label:'Skab'})
        await tap(card.getByLabel('Brug først'))
      }
    }
    await layout('confirmation')
    await tap(button('Bekræft udvalg ('+selected.length+')'))
    const stock=page.locator('.stock')
    await stock.first().waitFor()
    await page.locator('footer').getByText(/Gemt på enheden/).waitFor()
    await page.reload({waitUntil:'domcontentloaded'})
    await stock.first().waitFor()
    assert.equal(await stock.count(),selected.length)
    for(const [i,[,name]] of selected.entries()){
      const saved=stock.filter({has:page.getByText(name,{exact:true})})
      const value=await saved.innerText()
      if(i===0){assert.match(value,/Ukendt/);assert.match(value,/Tjek hjemme/)}
      else {assert.match(value,/250\s*g/);assert.match(value,/Skab/);assert.match(value,/Brug først/)}
    }
    await layout('pantry')
  }
  assert.deepEqual(errors,[],'No external requests, uploads or page errors allowed.')
  console.log('PASS',browser.version(),{models,pictures:cases.length,selected:selected.map(([,name])=>name),sizes})
}finally{await browser.close()}
