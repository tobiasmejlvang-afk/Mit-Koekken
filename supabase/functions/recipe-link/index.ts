// Public recipe import only. The gateway must verify JWT. No kitchen key, DB or Auth access.
import {parseDocument} from './recipe-document.mjs'
const origin='https://tobiasmejlvang-afk.github.io'
const cors={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS',
 'Access-Control-Allow-Headers':'authorization, apikey, content-type','Vary':'Origin','Cache-Control':'no-store'}
const reply=(status:number,data:unknown)=>Response.json(data,{status,headers:cors})
class Invalid extends Error {}
// Use these fixed hostnames only. Neither URLs, redirects nor DNS names are supplied to fetch as-is.
const sites=[
 'www.arla.dk','www.valdemarsro.dk','madensverden.dk','mummum.dk','www.opskrifter.dk','spisbedre.dk','www.dk-kogebogen.dk',
 'www.louisesmadblog.dk','gourministeriet.dk','www.sundpaabudget.dk','www.webopskrifter.dk','www.madbanditten.dk',
 'www.madformadelskere.dk','www.bageglad.dk','juliebruun.com','www.familiejournal.dk','www.alt.dk','www.madogbolig.dk',
 'www.dr.dk','opskrifter.coop.dk','www.femina.dk','www.isabellas.dk','www.maduniverset.dk',
 'www.madabc.dk','www.nemlig.com','meyers.dk','www.spisestuen.dk','marinasmad.com','www.madling.dk','www.rema1000.dk',
 'www.bbcgoodfood.com','www.jamieoliver.com','www.allrecipes.com','www.recipetineats.com','www.delish.com','www.seriouseats.com',
 'www.simplyrecipes.com','www.budgetbytes.com','www.bbc.co.uk','www.tine.no','www.ica.se','www.matprat.no'
]
const allowed=new Map<string,string>()
for(const hostname of sites){
  const base=hostname.replace(/^www\./,'')
  if(!allowed.has(base))allowed.set(base,hostname)
  if(base.split('.').length===2)allowed.set('www.'+base,allowed.get(base)!)
  else allowed.set(hostname,hostname)
}
export function recipeAddress(raw:unknown,previous?:string){
 const invalid=()=>new Invalid('Brug et offentligt link til én opskrift. Login, særlige porte og private adresser kan ikke bruges.')
 if(typeof raw!=='string'||raw.length>4096||/[\u0000-\u0020\\]/.test(raw)||(!previous&&!/^https?:\/\//i.test(raw)))throw invalid()
 let u:URL,path:string
 try{u=new URL(raw,previous);path=decodeURIComponent(u.pathname)}catch{throw invalid()}
 const host=allowed.get(u.hostname)
 if(!host)throw new Invalid('Denne hjemmeside understøttes endnu ikke i webappen. Brug Windows-udgaven til andre offentlige links, eller indsæt teksten her.')
 if(/%2f|%5c/i.test(u.pathname)||u.port||u.username||u.password||!/^https?:$/.test(u.protocol)||path.length>500)throw invalid()
 const parts=path.replace(/^\//,'').replace(/\/$/,'').split('/')
 if(parts.length>7||parts.some(s=>!/^[-\p{L}\d_]+(?:\.html?)?$/iu.test(s)||s.length>200||/^(?:admin|api|login|logout|wp-|konto|user|auth|profil|betaling|checkout|account|redirect)/i.test(s)))throw invalid()
 if(host==='www.arla.dk'&&(parts[0]!=='opskrifter'||parts.length<2))throw invalid()
 return 'https://'+host+'/'+parts.map(encodeURIComponent).join('/')+(path.endsWith('/')?'/':'')
}
async function bounded(body:ReadableStream<Uint8Array>|null,max:number,charset='utf-8'){
 if(!body)throw new Invalid('Tomt svar.')
 const reader=body.getReader(),decoder=new TextDecoder(charset)
 let size=0,text=''
 try{for(;;){
   const part=await reader.read()
   if(part.done)return text+decoder.decode()
   if((size+=part.value.byteLength)>max)throw new Invalid('Siden er for stor. Indsæt opskriften som tekst.')
   text+=decoder.decode(part.value,{stream:true})
 }}finally{await reader.cancel().catch(()=>{})}
}
const cache=new Map<string,{until:number,data:unknown}>()
export async function handle(request:Request,send:typeof fetch=fetch){
 if(request.headers.get('origin')!==origin)return new Response(null,{status:403})
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers:cors})
 if(request.method!=='POST')return reply(405,{error:'Brug POST.'})
 if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return reply(415,{error:'Brug JSON.'})
 try{
  const raw=await bounded(request.body,8192)
  let body
  try{body=JSON.parse(raw)}catch{return reply(400,{error:'Ugyldig anmodning.'})}
  const first=recipeAddress(body?.url),hit=cache.get(first)
  if(hit&&Date.now()<hit.until)return reply(200,hit.data)
  const signal=AbortSignal.timeout(18000),seen=new Set<string>()
  let target=first
  for(let i=0;i<5&&!seen.has(target);i++){
    seen.add(target)
    const page=await send(target,{redirect:'manual',signal,credentials:'omit',referrerPolicy:'no-referrer',
      headers:{Accept:'text/html, application/xhtml+xml','User-Agent':'CookbookRecipeImport/1.0'}})
    if([301,302,303,307,308].includes(page.status)){
      await page.body?.cancel()
      target=recipeAddress(page.headers.get('location'),target);continue
    }
    const type=page.headers.get('content-type')||''
    if(page.status!==200||!(/^(text\/html|application\/xhtml\+xml)(;|$)/i).test(type)){
      await page.body?.cancel()
      throw new Invalid(page.status===404?'Opskriften blev ikke fundet. Tjek linket.':'Siden tillader ikke hentning her. Indsæt teksten eller et skærmbillede.')
    }
    const html=await bounded(page.body,4*1024*1024,/iso-8859-1|windows-1252/i.test(type)?'windows-1252':'utf-8')
    const result=parseDocument(html)
    if(!result)throw new Invalid('Jeg fandt ikke både ingredienser og trin. Brug linket til én opskrift eller indsæt teksten.')
    const data={...result,url:target}
    if(cache.size>=20)cache.delete(cache.keys().next().value!)
    cache.set(first,{until:Date.now()+180000,data})
    return reply(200,data)
  }
  throw new Invalid('Siden viderestiller i ring. Brug den endelige opskriftsadresse.')
 }catch(e){
   return e instanceof Invalid?reply(422,{error:e.message}):reply(502,{error:'Siden svarede ikke. Prøv igen, eller indsæt teksten.'})
 }
}
const runtime=(globalThis as typeof globalThis & {Deno?:{serve:(handler:(r:Request)=>Promise<Response>)=>unknown}}).Deno
if(runtime)runtime.serve((req:Request)=>handle(req))
