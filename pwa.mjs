import {readFileSync as read, writeFileSync as write, readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
const pages=process.argv[2]==='docs',base=pages?'/Mit-Koekken/':'/'
if(pages)process.chdir('docs');else process.chdir('dist')
const {name}=JSON.parse(read('../brand.json'))
const manifest={name,short_name:name,lang:"da",id:base,start_url:base,scope:base,display:"standalone",theme_color:"#153F33",background_color:"#F9F7F1",icons:[192,512,'maskable-512'].map(x=>({src:base+'brand/app-icon-'+x+'.png',sizes:(Number(x)||512)+'x'+(Number(x)||512),type:'image/png',purpose:typeof x==='string'?'maskable':'any'}))}
write('manifest.webmanifest',JSON.stringify(manifest))
const list=readdirSync('.',{recursive:true,withFileTypes:true}).filter(x=>x.isFile()&& x.name!=='sw.js'&&x.name!=='.nojekyll'&&(!/\.(md|txt)$/i.test(x.name)||x.parentPath.endsWith('vision'))).map(x=>[x.parentPath.replaceAll('\\','/').replace(/^\.\/?/,''),x.name].filter(Boolean).join('/'))
const optional=list.filter(x=>/^vision\/(?:hurtig|rec_hw_latin|small6|latin5|encoder_model_quantized|decoder_model_quantized)\.onnx$/.test(x))
const hash=createHash('sha256').update('offline-3.2:'+base)
for(const x of list)hash.update(x).update(read(x))
if(pages)write('.nojekyll','')
write('sw.js',"const key='mit-koekken-"+hash.digest('hex').slice(0,20)+"',files="+JSON.stringify(list.filter(x=>!optional.includes(x)).map(x=>base+x))+`;
const optional=${JSON.stringify(optional.map(x=>base+x))};
self.addEventListener('install',e=>e.waitUntil(caches.open(key).then(c=>c.addAll(files))))
self.addEventListener('activate',e=>e.waitUntil(Promise.all([clients.claim(),caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('mit-koekken-')&&k!==key).map(k=>caches.delete(k))))])))
self.addEventListener('message',e=>{if(e.data==='update')self.skipWaiting()})
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url)
 if(u.origin!==location.origin||e.request.method!=='GET'||u.pathname==='/adgang'||u.pathname.startsWith('/api/'))return
 if(optional.includes(u.pathname)){
   e.respondWith(caches.open(key).then(async c=>{
     const hit=await c.match(e.request)
     if(hit)return hit
     const r=await fetch(e.request)
     if(r.status===200)try{await c.put(e.request,r.clone())}catch{}
     return r
   }))
   return
 }
 e.respondWith(caches.open(key).then(async c=>await c.match(e.request.mode==='navigate'&&u.pathname===new URL(self.registration.scope).pathname?new URL('index.html',self.registration.scope).href:e.request,{ignoreSearch:true,ignoreVary:true})||fetch(e.request)))
})
`)


