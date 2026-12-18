// node tests/ocr-browser.mjs [baseline SHA]. No persistent app build or test profile.
// Only an explicitly trusted, local Git revision can be used as a comparison.
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
import {build} from 'vite'
import {chromium} from 'playwright'
const root=fileURLToPath(new URL('../',import.meta.url))
const ref=process.argv[2]
if(ref)assert.match(ref,/^[0-9a-f]{7,40}$/)
const old=ref&&execFileSync('git',['show',ref+':src/scanner/ocr.ts'],{cwd:root,encoding:'utf8'})
const entry=resolve(root,'src/scanner/ocr-probe.ts').replaceAll('\\','/')
const previous=entry.replace('-probe','-previous')
const base='/Mit-Koekken/'
const bundle=await build({root,base,publicDir:false,configFile:false,logLevel:'error',
  plugins:[{name:'ocr-probe',enforce:'pre',resolveId(id){if(id===entry||id===previous)return id;if(id==='./ocr-previous.ts')return previous},
    load(id){
      if(id===previous&&old)return old
      if(id===entry)return [
        "export {readLocal as current} from './ocr.ts'",
        "export {makePage} from './media.ts'",
        old?"export {readLocal as previous} from './ocr-previous.ts'":''
      ].join('\n')
    }}],
  build:{write:false,target:'es2022',rollupOptions:{input:entry,preserveEntrySignatures:'strict',output:{entryFileNames:'ocr-probe.js'}}}
})
const assets=new Map(bundle.output.map(x=>[base+x.fileName,x.type==='chunk'?x.code:x.source]))
for(const name of ['dan.traineddata','worker.min.js','tesseract-core-lstm.wasm.js']){
  assets.set(base+'ocr/'+name,readFileSync(resolve(root,'public/ocr',name)))
}
for(const name of ['side1','side2','karton_a','karton_b']){
  assets.set(base+name+'.png',readFileSync(resolve(root,'tests/scanner-files',name+'.png')))
}
const server=createServer((req,res)=>{
  const url=req.url
  res.setHeader('content-security-policy',"default-src 'self'; img-src 'self' data:; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; connect-src 'self' blob: data:")
  if(url===base){res.setHeader('content-type','text/html');res.end('<!doctype html><meta charset="utf-8"><title>OCR</title>');return}
  if(!assets.has(url)){res.writeHead(404);res.end();return}
  res.setHeader('content-type',url.endsWith('js')?'text/javascript':url.endsWith('.png')?'image/png':'application/octet-stream')
  res.setHeader('cache-control','public,max-age=3600')
  res.end(assets.get(url))
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
let browser
try{
  const origin='http://127.0.0.1:'+server.address().port
  browser=await chromium.launch({channel:'msedge',headless:true,timeout:90000})
  const page=await browser.newPage({locale:'da-DK'})
  const errors=[]
  page.context().on('request',req=>{
    const u=new URL(req.url())
    if(u.protocol.startsWith('http')&&u.origin!==origin)errors.push(u.origin)
  })
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',msg=>{if(msg.type()==='log')console.log(msg.text())})
  await page.goto(origin+base,{timeout:90000})
  const results=await page.evaluate(async compare=>{
    const mod=await import('./ocr-probe.js')
    let started=0,stopped=0
    const real=window.Worker
    window.Worker=class extends real {
      constructor(...args){super(...args);started++}
      terminate(){stopped++;super.terminate()}
    }
    const files=await Promise.all(['side1','side2','karton_a','karton_b'].map(async name=>{
      const blob=await (await fetch(name+'.png')).blob()
      return mod.makePage(name,await new Promise(ok=>{
        const reader=new FileReader()
        reader.onload=()=>ok(reader.result)
        reader.readAsDataURL(blob)
      }))
    }))
    function small(font,lines){
      const c=document.createElement('canvas'),ctx=c.getContext('2d')
      c.width=240;c.height=100
      ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height)
      ctx.font=font;ctx.fillStyle='#242424'
      lines.forEach((s,i)=>ctx.fillText(s,9,16+18*i))
      return mod.makePage('Lille skrift',c.toDataURL())
    }
    const faint=['250 g pasta','100 g ost','2 dl mælk','0,5 tsk salt','Rør det hele sammen.']
    const smallLabels=['Mælk 1 L','Fløde 250 ml','Hvedemel 1000 g']
    const recipe=files.slice(0,2),fridge=files.slice(2)
    const tiny=await small('10px Arial',faint),label=await small('11px Arial',smallLabels)
    async function run(key,items,labels=false){
      const start=performance.now(),before=started
      const result=await mod[key](items,()=>{},new AbortController().signal,labels)
      return {ms:Math.round(performance.now()-start),workers:started-before,lines:result.revised.join('\n').split('\n').filter(Boolean)}
    }
    const names=compare?['previous','current']:['current']
    const out={}
    for(const key of names){
      out[key]={first:await run(key,recipe),recipe:[],labels:[],workers:0}
      console.log(key+' first '+JSON.stringify(out[key].first))
    }
    // Alternate execution order to limit load or thermal bias.
    for(let i=0;i<(compare?4:1);i++)for(const key of (i%2?[...names].reverse():names)){
      const result=out[key]
      const a=await run(key,fridge,true),b=await run(key,recipe)
      result.recipe.push(b.ms);result.labels.push(a.ms)
      result.workers+=a.workers+b.workers
      result.last=b.lines
      result.cartons=a.lines
      console.log(key+' timings [labels, recipe] '+JSON.stringify([a.ms,b.ms]))
    }
    for(const key of names){
      const result=out[key]
      const a=await run(key,[tiny]),b=await run(key,[label],true)
      result.tiny=a.lines;result.tinyLabels=b.lines
      result.correct=faint.filter(l=>a.lines.includes(l)).length+smallLabels.filter(l=>b.lines.includes(l)).length
    }
    const ctrl=new AbortController()
    // Cancel during the real asynchronous PNG encoding window. A fixed timer
    // could fire before decoding on slow PCs or after recognition on fast ones.
    const encode=HTMLCanvasElement.prototype.toBlob
    HTMLCanvasElement.prototype.toBlob=function(...args){
      HTMLCanvasElement.prototype.toBlob=encode
      encode.apply(this,args)
      ctrl.abort()
    }
    const reading=mod.current(recipe,()=>{},ctrl.signal)
    let cancelled=false
    try {await reading}catch{cancelled=ctrl.signal.aborted}
    const restart=await run('current',fridge,true)
    const before=started
    let preCancelled=false
    try {await mod.current(recipe,()=>{},ctrl.signal)}catch{preCancelled=started===before}
    const text='1½ dl mælk'
    const layer=await run('current',[{...tiny,layer:text}])
    window.dispatchEvent(new Event('pagehide'))
    await new Promise(ok=>setTimeout(ok,25))
    return {out,cancelled,preCancelled,restart,layer,started,stopped}
  },!!ref)
  console.log(JSON.stringify({version:browser.version(),...results},null,2))
  assert.deepEqual(errors,[])
  const {current,previous}=results.out
  function average(ms){return Math.round(ms.reduce((a,b)=>a+b)/ms.length)}
  if(previous){
    for(const mode of ['recipe','labels']){
      const old=average(previous[mode]),now=average(current[mode])
      console.log(mode,old,'→',now,'ms on average.',Math.round(100*(old-now)/old)+'% less time.')
    }
    assert.ok(current.correct>=previous.correct)
  }
  assert.match(current.last.join('\n'),/1½ dl mælk/)
  assert.match(current.last.join('\n'),/0,5 tsk\. salt/)
  assert.match(current.last.join('\n'),/Bages ved \?+/)
  assert.match(current.cartons.join('\n'),/Fløde 250 ml/)
  assert.equal(results.cancelled,true)
  assert.equal(results.preCancelled,true)
  assert.equal(results.started,results.stopped)
  assert.ok(current.workers<current.recipe.length+current.labels.length,'Re-use the idle worker across scans')
  assert.equal(results.restart.workers,1)
  assert.deepEqual(results.restart.lines,current.cartons)
  assert.deepEqual(results.layer.lines,['1½ dl mælk'])
  assert.equal(results.layer.workers,0)
} finally {
  await browser?.close()
  server.close()
  server.closeAllConnections()
}
