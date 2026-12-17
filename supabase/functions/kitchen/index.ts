import {recipeAddress,parsePage} from './recipes.ts'
const allow=['https://tobiasmejlvang-afk.github.io','http://127.0.0.1:4173','http://localhost:4173']
const url=Deno.env.get('SUPABASE_URL')!
const key=JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')||'{}').default||Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
async function db(path:string,body?:object){
 const r=await fetch(url+'/rest/v1/'+path,{method:body?'POST':'GET',headers:{apikey:key,...(key.startsWith('eyJ')?{Authorization:'Bearer '+key}:{}),'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,redirect:'error'})
 if(!r.ok)throw Error('Database')
 return r.status===201||r.status===204?null:r.json()
}
async function bounded(r:Request|Response,n:number){
 if(!r.body||Number(r.headers.get('content-length'))>n)throw Error()
 const reader=r.body.getReader(),decoder=new TextDecoder()
 let bytes=0,text=''
 for(;;){const {done,value}=await reader.read();if(done)break
 bytes+=value.length;if(bytes>n){await reader.cancel();throw Error()}
 text+=decoder.decode(value,{stream:true})}
 return text+decoder.decode()
}
async function sha(text:string){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)))].map(b=>b.toString(16).padStart(2,'0')).join('')}
Deno.serve(async req=>{
 const origin=req.headers.get('origin')||''
 if(origin&&!allow.includes(origin))return new Response(null,{status:403})
 const headers={'Access-Control-Allow-Origin':origin||allow[0],'Access-Control-Allow-Headers':'x-kitchen-key,content-type,apikey,authorization','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Max-Age':'3600','Cache-Control':'no-store','Vary':'Origin'}
 const reply=(data:unknown,status=200)=>Response.json(data,{headers,status})
 const error=(status:number,msg='Anmodningen kunne ikke gennemføres.')=>reply({error:msg},status)
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers})
 try{
 const auth=req.headers.get('x-kitchen-key')||''
 if(!/^[a-f0-9]{64}$/.test(auth))return error(401)
 const [head]=await db('kitchen_head?id=eq.1&select=revision,parts,upload,verifier')
 if(!head||await sha(auth)!==head.verifier)return error(403,'Kontrollér din køkkenkode.')
 const u=new URL(req.url),op=u.pathname.split('/').pop()
 const {revision,parts}=head
 if(req.method==='GET'){
 if(op==='head')return reply({revision,parts})
 if(op==='part'){
 if(Number(u.searchParams.get('revision'))!==revision)return error(409)
 const i=Number(u.searchParams.get('index'))
 if(!Number.isInteger(i)||i<0||i>=parts)return error(400)
 const [part]=await db('kitchen_chunks?upload=eq.'+head.upload+'&idx=eq.'+i+'&select=payload')
 if(!part)return error(409)
 return new Response(part.payload,{headers})
 }
 return error(404)
 }
 if(req.method!=='POST'||!req.headers.get('content-type')?.startsWith('application/json'))return error(415)
 const body=JSON.parse(await bounded(req,op==='put'?1500000:16384))
 if(op==='recipe'){
 try{
 const target=recipeAddress(body.url)
 const res=await fetch(target,{redirect:'manual',signal:AbortSignal.timeout(14000),headers:{Accept:'text/html'}})
 if(res.status!==200||!/^text\/html(?:;|$)/i.test(res.headers.get('content-type')||''))throw Error()
 const text=parsePage(await bounded(res,4*1024*1024))
 return reply({text,url:target})
 }catch{return error(422,'Brug et direkte opskriftslink til Arla, Valdemarsro, Madens Verden eller Mummum. Du kan også indsætte tekst.')}
 }
 if(body.base!==revision)return error(409)
 if(typeof body.upload!=='string'||!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(body.upload)||body.upload===head.upload)return error(400)
 if(op==='put'){
 if(!Number.isInteger(body.index)||body.index<0||body.index>=128||typeof body.payload!=='string'||!/^[a-zA-Z0-9+/]+=*$/.test(body.payload)||body.payload.length>1450000)return error(400)
 await db('kitchen_chunks',{upload:body.upload,idx:body.index,payload:body.payload})
 return reply({ok:true})
 }
 if(op==='commit'){
 if(!Number.isInteger(body.parts)||body.parts<1||body.parts>128)return error(400)
 const n=await db('rpc/kitchen_commit',{expected:body.base,next_id:body.upload,n:body.parts})
 return n===revision+1?reply({revision:n,parts:body.parts}):error(409)
 }
 return error(404)
 }catch{return error(502)}
})

