// Standalone Supabase Edge Function. No user-supplied host is sent to fetch.
// Keep the gateway's JWT verification enabled, and also verify the session with Auth.
type Runtime = {
  serve: (fn: (request: Request) => Promise<Response>) => unknown
  env: { get: (name: string) => string | undefined }
}
const runtime = (globalThis as typeof globalThis & { Deno?: Runtime }).Deno
const origin = 'https://tobiasmejlvang-afk.github.io'
const cors = {
  'Access-Control-Allow-Origin': origin,
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
  'Vary': 'Origin',
  'Cache-Control': 'no-store',
}
function answer(status: number, body: unknown) {
  return Response.json(body, { status, headers: cors })
}
class Reject extends Error {}
const rejected = 'Brug et direkte HTTPS-link til Arla, Valdemarsro, Madens Verden eller Mummum. Du kan også indsætte tekst.'

// Construct a new request from a fixed service origin and a single recipe slug.
// Restrict paths too, avoiding arbitrary endpoints and forwarding query strings.
const sources = new Map([
  ['arla.dk','https://www.arla.dk/opskrifter/'],
  ['www.arla.dk','https://www.arla.dk/opskrifter/'],
  ['valdemarsro.dk','https://www.valdemarsro.dk/'],
  ['www.valdemarsro.dk','https://www.valdemarsro.dk/'],
  ['madensverden.dk','https://madensverden.dk/'],
  ['www.madensverden.dk','https://madensverden.dk/'],
  ['mummum.dk','https://mummum.dk/'],
  ['www.mummum.dk','https://mummum.dk/'],
])
export function recipeAddress(raw: unknown) {
  if(typeof raw!=='string'||raw.length>4096||!/^https:\/\//i.test(raw)||/[\u0000-\u0020\\]/.test(raw))throw new Reject(rejected)
  let parsed: URL
  let path: string
  try { parsed=new URL(raw);path=decodeURIComponent(parsed.pathname) }
  catch { throw new Reject(rejected) }
  const base=sources.get(parsed.hostname)
  if(!base||parsed.protocol!=='https:'||parsed.port||parsed.username||parsed.password)throw new Reject(rejected)
  const prefix=new URL(base).pathname
  const slug=path.slice(prefix.length).replace(/\/$/,'')
  if(!path.startsWith(prefix)||!/^[a-z0-9æøå][a-z0-9æøå-]{0,180}$/i.test(slug))throw new Reject(rejected)
  return base+encodeURIComponent(slug)+'/'
}

async function limitedText(body: ReadableStream<Uint8Array>|null, max: number) {
  if(!body)throw new Reject('Siden eller anmodningen er tom.')
  const reader=body.getReader()
  const decode=new TextDecoder()
  let text='',size=0
  try {
    for(;;) {
      const part=await reader.read()
      if(part.done)break
      size+=part.value.byteLength
      if(size>max)throw new Reject('Indholdet er for stort. Indsæt teksten i stedet.')
      text+=decode.decode(part.value,{stream:true})
    }
    return text+decode.decode()
  } finally { await reader.cancel().catch(()=>{}) }
}

function clean(input: unknown) {
  if(typeof input!=='string'||input.length>10000)return ''
  const named:Record<string,string>={amp:'&',lt:'<',gt:'>',nbsp:' ',quot:'"',frac12:'½',frac14:'¼',frac34:'¾',aelig:'æ',oslash:'ø',aring:'å',deg:'°'}
  return input.replace(/<[^<>]{0,300}>/g,' ').replace(/&(#x[a-f0-9]{1,6}|#\d{1,7}|[a-z0-9]{1,10});/gi,(entity,name:string)=>{
    if(Object.hasOwn(named,name))return named[name]
    const code=/^#x/i.test(name)?parseInt(name.slice(2),16):Number(name.slice(1))
    return name.startsWith('#')&&code>31&&code<=0x10ffff?String.fromCodePoint(code):entity
  }).replace(/\s+/g,' ').trim()
}
function record(data: unknown): data is Record<string,unknown> {
  return !!data&&typeof data==='object'&&!Array.isArray(data)
}
function lines(data: unknown,depth=0):string[] {
  if(depth>8)return []
  if(Array.isArray(data))return data.slice(0,200).flatMap(x=>lines(x,depth+1))
  if(record(data))return lines(data.itemListElement||data.text||data.name,depth+1)
  return typeof data==='string'?data.split(/\r?\n|<br\s*\/?>|<\/p>/i).slice(0,200).map(clean).filter(Boolean):[]
}
function minutes(data:unknown) {
  const match=/^PT(?:(\d{1,3})H)?(?:(\d{1,4})M)?(?:(\d{1,3})S)?$/i.exec(clean(data))
  return match?Number(match[1]||0)*60+Number(match[2]||0)+Math.ceil(Number(match[3]||0)/60):0
}
function parse(object:unknown,depth=0):string {
  if(depth>10)return ''
  if(Array.isArray(object)){
    for(const entry of object.slice(0,500)){const text=parse(entry,depth+1);if(text)return text}
  }
  if(!record(object))return ''
  const type=[object['@type']].flat()
  if(!type.some(v=>typeof v==='string'&&/(?:^|\/|:)Recipe$/i.test(v))){
    return parse(object['@graph'],depth+1)||parse(object.mainEntity,depth+1)||parse(object.itemListElement,depth+1)
  }
  const name=clean(object.name)
  const ingredients=lines(object.recipeIngredient||object.ingredients)
  const steps=lines(object.recipeInstructions)
  if(!name||(!ingredients.length&&!steps.length))return ''
  const servings=Array.isArray(object.recipeYield)?object.recipeYield[0]:object.recipeYield
  const portions=/^(\d{1,3})(?:\s*(?:person(?:er)?|pers\.?|portioner|portions?|servings?))?$/i.exec(clean(String(servings)))?.[1]
  const time=minutes(object.totalTime)||minutes(object.prepTime)+minutes(object.cookTime)
  const text=[name,portions&&+portions?portions+' personer':'',time?time+' minutter':'','Ingredienser',...ingredients,'Fremgangsmåde',...steps].filter(Boolean).join('\n')
  if(text.length>100000)throw new Reject('Opskriften er for lang til automatisk import.')
  return text
}

export function parsePage(html:string){
  const open=/<script\b([^<>]{0,4096})>/ig
  const close=/<\/script\s*>/ig
  for(let tag;(tag=open.exec(html));){
    const from=open.lastIndex
    close.lastIndex=from
    const end=close.exec(html)
    if(!end)break
    open.lastIndex=close.lastIndex
    if(!/\btype\s*=\s*["']?application\/ld\+json(?:['";\s]|$)/i.test(clean(tag[1])))continue
    let value
    try {value=JSON.parse(html.slice(from,end.index).trim())}catch{continue}
    const text=parse(value)
    if(text)return text
  }
  throw new Reject('Siden indeholder ingen læsbar struktureret opskrift. Brug tekst eller foto.')
}

export async function handle(request:Request, get=(key:string)=>runtime?.env.get(key), send:typeof fetch=fetch):Promise<Response>{
  if(request.headers.get('origin')!==origin)return new Response(null,{status:403})
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers:cors})
  if(request.method!=='POST')return answer(405,{error:'Brug POST.'})
  const authorization=request.headers.get('authorization')||''
  const denied=()=>answer(401,{error:'Log ind med en gyldig brugerkonto for at hente et link.'})
  if(!/^Bearer [\w.-]{16,8192}$/.test(authorization))return denied()
  if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return answer(415,{error:'Brug JSON.'})
  try {
    const supabase=get('SUPABASE_URL')
    const apikey=JSON.parse(get('SUPABASE_PUBLISHABLE_KEYS')||'{}').default||get('SUPABASE_ANON_KEY')
    if(!supabase||typeof apikey!=='string'||!apikey)return answer(503,{error:'Serveren mangler adgang til Supabase Auth.'})
    const session=await send(new URL('/auth/v1/user',supabase),{
      headers:{authorization,apikey},redirect:'error',signal:AbortSignal.timeout(8000),
    })
    if(!session.ok){await session.body?.cancel();return denied()}
    const user=await session.json()
    if(!user?.id||user.is_anonymous||user.role!=='authenticated')return denied()
    const content=await limitedText(request.body,16384)
    let target:unknown
    try {target=JSON.parse(content)?.url}catch{return answer(400,{error:'Ugyldig anmodning.'})}
    const url=recipeAddress(target)
    const page=await send(url,{
      method:'GET',redirect:'manual',credentials:'omit',referrerPolicy:'no-referrer',
      signal:AbortSignal.timeout(15000),headers:{Accept:'text/html, application/xhtml+xml'},
    })
    if(page.status!==200||page.redirected||!/^text\/html(?:;|$)|^application\/xhtml\+xml(?:;|$)/i.test(page.headers.get('content-type')||'')){
      await page.body?.cancel()
      throw new Reject('Brug sidens endelige offentlige adresse. Viderestillinger og login er blokeret.')
    }
    const text=parsePage(await limitedText(page.body,4*1024*1024))
    return answer(200,{text,url})
  }catch(e){
    if(e instanceof Reject)return answer(422,{error:e.message})
    return answer(502,{error:'Opskriften kunne ikke hentes. Indsæt teksten eller brug et billede.'})
  }
}
if(runtime)runtime.serve((request:Request)=>handle(request))
