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
export async function inBrowser(run,ref){
if(ref)assert.match(ref,/^[0-9a-f]{7,40}$/)
const git=file=>execFileSync('git',['show',ref+':src/scanner/'+file],{cwd:root,encoding:'utf8'})
const old=ref&&git('ocr.ts').replace("from './fractions'","from './fractions-previous.ts'")
const fractions=ref&&git('fractions.ts')
const entry=resolve(root,'src/scanner/ocr-probe.ts').replaceAll('\\','/')
const previous=entry.replace('-probe','-previous')
const previousFraction=entry.replace('ocr-probe','fractions-previous')
const base='/Mit-Koekken/'
const bundle=await build({root,base,publicDir:false,configFile:false,logLevel:'error',
  plugins:[{name:'ocr-probe',enforce:'pre',resolveId(id){if(id===entry||id===previous)return id;if(id==='./ocr-previous.ts')return previous;if(id==='./fractions-previous.ts')return previousFraction},
    load(id){
      if(id===previous&&old)return old
      if(id===previousFraction&&fractions)return fractions
      if(id===entry)return [
        "export {readLocal as current} from './ocr.ts'",
        "export {makePage} from './media.ts'",
        "export {fraction} from './fractions.ts'",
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
  browser=await chromium.launch({channel:'msedge',headless:true,timeout:160000})
  const page=await browser.newPage({locale:'da-DK'})
  const errors=[]
  await page.context().route('**/*',route=>{
    const url=new URL(route.request().url())
    if(url.protocol.startsWith('http')&&url.origin!==origin){errors.push(url.origin);return route.abort()}
    return route.continue()
  })

  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',msg=>{if(msg.type()==='log')console.log(msg.text())})
  await page.goto(origin+base,{timeout:160000})
  await run(page,browser)
  assert.deepEqual(errors,[])
} finally {
  await browser?.close()
  server.close()
  server.closeAllConnections()
}
}
