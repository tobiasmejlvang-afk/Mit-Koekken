import conf from './cloud.json'
export const cloud:string=import.meta.env.VITE_KITCHEN_URL||conf.endpoint
export const pages=location.hostname.endsWith('.github.io')||import.meta.env.BASE_URL!=='/'
export const accessKey='mit-koekken:parring:v1'
export const pairing=()=>localStorage.getItem(accessKey)||''
export const digest=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('')
export async function cloudRequest(path:string,code:string,params:RequestInit={}){
 if(!cloud||!code)throw Error('Synkronisering er ikke sat op.')
 const headers=new Headers(params.headers)
 headers.set('x-kitchen-key',await digest('kitchen-auth-v1:'+code))
 const res=await fetch(cloud+'/'+path,{...params,cache:'no-store',credentials:'omit',headers,redirect:'error',referrerPolicy:'no-referrer',signal:params.signal??AbortSignal.timeout(60000)})
 return res
}
export async function api(path:string,options:RequestInit={}):Promise<Response>{
 if(!pages)return fetch(path,options)
 const key=pairing()
 if(path==='/api/status')return Response.json({ai:false,sync:false,provider:'',link:Boolean(cloud&&key)})
 if(path==='/api/link'&&key&&cloud)return cloudRequest('recipe',key,options)
 return Response.json({error:path==='/api/link'?'Forbind med din køkkenkode, eller indsæt teksten.':'GitHub-udgaven har ingen tilsluttet AI-model. Brug lokal hjælp eller kør din egen server.'},{status:503})
}

