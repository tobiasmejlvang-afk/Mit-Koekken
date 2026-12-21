// Start the app first. Run with node tests/scanner-browser.mjs [local URL] [optional screenshot directory].
// Every scenario uses a fresh Edge context, synthetic pages and label charts (not real groceries).
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {mkdir} from 'node:fs/promises'
import {join} from 'node:path'

const url=new URL(process.argv[2]||'http://127.0.0.1:4173/')
assert.ok(['localhost','127.0.0.1','[::1]'].includes(url.hostname),'Brug en lokal testserver.')
if(!url.pathname.endsWith('/'))url.pathname+='/'
url.hash=''
const output=process.argv[3]
if(output)await mkdir(output,{recursive:true})
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true})
const file=name=>fileURLToPath(new URL('./scanner-files/'+name,import.meta.url))
const problems=[]
try {
  const scenarios=['scan','fridgeScan','file','text','voice']
  if(process.env.BK_SCAN_TEST)assert.ok(scenarios.includes(process.env.BK_SCAN_TEST))
  for(const name of scenarios){
    if(process.env.BK_SCAN_TEST&&process.env.BK_SCAN_TEST!==name)continue
    const mobile=name==='voice'
    const ctx=await browser.newContext({locale:'da-DK',colorScheme:mobile?'dark':'light',hasTouch:mobile,isMobile:mobile,
      viewport:mobile?{width:390,height:844}:{width:1440,height:940},permissions:[]})
    const page=await ctx.newPage()
    page.setDefaultTimeout(90000)
    ctx.on('request',req=>{
      const u=new URL(req.url())
      if(u.protocol.startsWith('http')&&(u.origin!==url.origin||!u.pathname.startsWith(url.pathname)||req.method()!=='GET'))problems.push(u.pathname)
    })
    page.on('pageerror',err=>problems.push(err.name+' på '+name))
    const button=text=>page.getByRole('button',{name:text,exact:true})
    const take=async label=>{
      await page.evaluate(()=>document.fonts.ready)
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Bredde på '+label)
      if(output)await page.screenshot({path:join(output,label+'.png'),fullPage:true})
    }
    const files=async(...names)=>page.locator('.scanRoot input[type=file]').setInputFiles(names.map(file))
    await page.goto(url.href+'#'+name)
    await page.locator('.scanRoot').waitFor()
    if(name==='scan'||name==='file'){
      if(name==='scan'){
        await button('Åbn kamera').click()
        await page.locator('.scanRoot [role=alert]').waitFor()
        await take('10-afvist-kamera')
        await files('side1.png','side2.png')
        await button('Flyt op').waitFor()
        await button('Flyt ned').click()
        await button('Flyt op').click()
        await button('Rotér').click()
        await page.locator('.scanCrop summary').first().click()
        await page.getByLabel(/Venstre ·/).press('ArrowRight')
        await page.getByLabel(/Lysstyrke ·/).press('ArrowRight')
        await button('Nulstil udsnit og lys').click()
        await page.locator('.scanCrop summary').first().click()
      } else {
        await page.locator('.scanRoot input[type=file]').setInputFiles({name:'forkert.jpg',mimeType:'image/jpeg',buffer:Buffer.from('ugyldig')})
        await page.getByRole('alert').filter({hasText:'forkert.jpg'}).waitFor()
        await files('lag.pdf')
        await page.getByText('PDF med tekst',{exact:true}).waitFor()
      }
      await page.locator('.scanPreview canvas').waitFor()
      await take(name==='scan'?'10-sider':'11-pdf')
      await button('Læs og gennemgå').click()
      const area=page.getByLabel('Ret teksten her')
      const text=await area.inputValue()
      assert.match(text,/1½ dl mælk/)
      assert.match(text,/0,5 tsk\. salt/)
      assert.match(text,/Bages ved \?+/)
      assert.match(await page.locator('.scanWarnings').innerText(),/Bages ved/)
      if(name==='scan'){
        await take('15-gennemgang')
        await area.fill(text.replace('1 chili','2 chili'))
        await button('Bekræft og redigér').click()
        assert.match(await page.getByLabel('Ingrediens 1',{exact:true}).inputValue(),/1,5 dl mælk/)
        assert.match(await page.getByLabel('Ingrediens 2',{exact:true}).inputValue(),/0,5 tsk\.? salt/)
        assert.match(await page.getByLabel('Ingrediens 3',{exact:true}).inputValue(),/2 chili/)
        assert.match(await page.getByLabel('Trin 3',{exact:true}).inputValue(),/\?+/)
        await page.getByText('Kontrollér dette trin i kilden.',{exact:false}).first().waitFor()
        await page.locator('footer').getByText(/Gemt på enheden/).waitFor()
        await page.reload()
        assert.equal(await page.locator('#title').inputValue(),'Chilipasta med mælk')
        assert.equal(await page.locator('img[alt^="Side "]').count(),2)
        await take('16-kladde')
      }
    } else if(name==='fridgeScan'){
      await files('karton_a.png','karton_b.png')
      await page.locator('.scanPreview canvas').waitFor()
      await take('20-etiketter')
      await button('Læs etiketter lokalt').click()
      await button('Bekræft udvalg (0)').waitFor()
      assert.equal(await page.getByLabel(/^Medtag vare /).count(),2)
      for(const field of await page.getByLabel(/^Medtag vare /).all()){
        assert.equal(await field.isChecked(),false)
        await field.check()
      }
      await button('Bekræft udvalg (2)').waitFor()
      await page.getByText(/2 fund er samlet/).waitFor()
      assert.equal(await page.getByLabel('Råvare 1').inputValue(),'mælk')
      assert.equal(await page.getByLabel('Restmængde').first().inputValue(),'')
      assert.equal(await page.getByLabel('Pakningsstørrelse').first().inputValue(),'1')
      await page.getByLabel('Restmængde').nth(1).fill('125')
      await take('21-bekræft')
      await button('Bekræft udvalg (2)').click()
      await page.locator('.stock').filter({hasText:'mælk'}).filter({hasText:'Tjek hjemme'}).waitFor()
      await page.locator('.stock').filter({hasText:'fløde'}).filter({hasText:'125 ml'}).waitFor()
    } else if(name==='voice') {
      await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark')
      assert.equal(await page.evaluate(async()=>(await navigator.permissions.query({name:'microphone'})).state),'denied')
      await page.getByLabel('Opskriftstekst').fill('Min egen tekst')
      if(await button('Start diktering').count()){
        await page.getByLabel('Tillad ekstern talegenkendelse denne gang').tap()
        await button('Start diktering').tap()
        await page.locator('.scanRoot [role=alert]').waitFor({timeout:20000})
        await page.getByText('Mikrofon slukket',{exact:true}).waitFor()
        console.log('Mikrofon afvist i browserprofilen')
      } else {
        await page.getByText(/understøtter ikke diktering/).waitFor()
        console.log('Browseren tilbyder ikke diktering. Den manuelle vej blev afprøvet.')
      }
      await take('14-mørk-mobil')
      await button('Skriv i stedet').tap()
      await page.waitForURL(/#text$/)
      assert.equal(await page.getByLabel('Opskriftstekst').inputValue(),'Min egen tekst')
      await take('13-tekst-efter-stemme')
    } else {
      const field=page.getByLabel('Opskriftstekst')
      await field.fill('Pasta\n1½ dl mælk\n0,5 tsk. salt\nBages ved ??? °C.')
      await page.reload()
      assert.match(await field.inputValue(),/1½ dl mælk/)
      await button('Gennemgå udkast').click()
      assert.match(await page.getByLabel('Ret teksten her').inputValue(),/Bages ved \?\?\? °C\./)
    }
    console.log('Bestået · '+name)
    await ctx.close()
  }
  assert.deepEqual(problems,[],'Uventede netværkskald eller sidefejl')
  console.log('Bestået · kun lokale GET-kald under importen')
} finally { await browser.close() }

