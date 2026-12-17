import assert from 'node:assert/strict'
import {createHash,randomBytes} from 'node:crypto'
import {readFileSync} from 'node:fs'

const auth=randomBytes(32).toString('hex')
const origin="https://tobiasmejlvang-afk.github.io"
const env={SUPABASE_URL:'https://test.invalid',SUPABASE_SERVICE_ROLE_KEY:'server-test-value'}
let fn
globalThis.Deno={serve:cb=>fn=cb,env:{get:k=>env[k]}}
const head={revision:0,parts:0,verifier:createHash('sha256').update(auth).digest('hex')},chunks=[]
const data=val=>Response.json(val)
globalThis.fetch=async (url,params)=>{
 assert.equal(params.headers.apikey,env.SUPABASE_SERVICE_ROLE_KEY)
 const u=new URL(url)
 assert.equal(u.hostname,'test.invalid')
 const op=u.pathname.replace('/rest/v1/','')
 if(op==='kitchen_head')return data([head])
 const body=params.body&&JSON.parse(params.body)
 if(op==='kitchen_chunks'){
 if(body){chunks[body.idx]={payload:body.payload};return new Response(null,{status:201})}
 return data([chunks[+u.searchParams.get('idx').slice(3)]])
 }
 if(op==='rpc/kitchen_commit'){
 if(body.expected!==head.revision||chunks.length!==body.n)return data(-1)
 head.upload=body.next_id;head.parts=body.n;head.revision++;return data(head.revision)
 }
 throw Error('unexpected path')
}
await import(new URL('../supabase/functions/kitchen/index.ts',import.meta.url))
const send=(name,body,token=auth,source=origin)=>fn(new Request('https://test.invalid/functions/v1/kitchen/'+name,{headers:{origin:source,'x-kitchen-key':token,'content-type':'application/json'},method:body?'POST':'GET',body:body?JSON.stringify(body):undefined}))
assert.equal((await send('head',null,auth,'https://other.invalid')).status,403)
assert.equal((await send('head',null,'')).status,401)
assert.equal((await send('head',null,'a'.repeat(64))).status,403)
assert.deepEqual(await (await send('head')).json(),{revision:0,parts:0})
const payload=randomBytes(1048576).toString('base64')
const upload=crypto.randomUUID(),base=0
assert.equal((await send('put',{base,upload,index:0,payload})).status,200)
assert.equal((await send('commit',{base,upload,parts:2})).status,409)
const tail=randomBytes(1).toString('base64')
const migration=readFileSync(new URL('../supabase/migrations/202612170001_kitchen.sql',import.meta.url),'utf8')
const bounds=/octet_length\(payload\) between (\d+) and (\d+)/i.exec(migration)
assert.ok(bounds&&tail.length>=Number(bounds[1])&&payload.length<=Number(bounds[2]),'Column must accept the full range of encoded chunks')
assert.equal((await send('put',{base,upload,index:1,payload:tail})).status,200)
assert.equal((await send('commit',{base,upload,parts:2})).status,200)
assert.equal(await (await send('part?revision=1&index=1')).text(),tail)
assert.equal((await send('put',{base,upload,index:0,payload})).status,409)
assert.equal((await send('part?revision=1&index=0')).status,200)
assert.equal(await (await send('part?revision=1&index=0')).text(),payload)
assert.equal((await send('recipe',{url:'http://localhost/internal'})).status,422)
console.log('PASS Edge handler + mocked storage/REST: origin, denied, bad code, initial head, 1MiB block + one byte, incomplete, commit, concurrent, retrieval, bad link.')


