import publicLink from './recipe-public.json'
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
 if(path==='/api/status')return Response.json({ai:false,sync:false,provider:'',link:true})
 if(path==='/api/link'){
   const headers=new Headers({'Content-Type':'application/json',Authorization:'Bearer '+publicLink.anon,apikey:publicLink.anon})
   return fetch(publicLink.url,{method:'POST',body:options.body,signal:options.signal,headers,cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'})
 }
 return Response.json({error:'På GitHub Pages kan du bruge billedlæsning på denne enhed.'},{status:503})
}

