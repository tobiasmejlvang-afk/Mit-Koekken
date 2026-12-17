import test from 'node:test'
import assert from 'node:assert/strict'
import {handle, recipeAddress, parsePage} from '../supabase/functions/import-recipe/index.ts'

const raw='<script type="application/ld&#x2B;json">'+JSON.stringify({'@graph':[{
  '@type':['Thing','Recipe'],name:'Prøveret',recipeIngredient:['1½ dl mælk','0,5 tsk. salt'],recipeYield:'4 personer',totalTime:'PT20M',
  recipeInstructions:[{itemListElement:[{text:'Varm op.'},{text:'Smag til.'}]}],
}]})+'</script>'
const origin='https://tobiasmejlvang-afk.github.io'
const url='https://www.arla.dk/opskrifter/pandekager/'
const authorization='Bearer unit.test.session.jwt'
const env=(key:string)=>({SUPABASE_URL:'https://eksempel.supabase.co',SUPABASE_PUBLISHABLE_KEYS:'{"default":"test-api"}'} as Record<string,string>)[key]
const post=(target=url,from=origin,auth=authorization)=>new Request('https://eksempel.supabase.co/functions/v1/import-recipe',{
  method:'POST',headers:{origin:from,authorization:auth,'Content-Type':'application/json'},body:JSON.stringify({url:target}),
})
test('Edge vælger kun faste HTTPS-adresser og hverken interne værter, parametre eller alternative porte',()=>{
  assert.equal(recipeAddress(url+'?utm_id=1#test'),url)
  assert.equal(recipeAddress('https://valdemarsro.dk/pasta/'),'https://www.valdemarsro.dk/pasta/')
  for(const address of ['http://www.arla.dk/opskrifter/test/','https://127.0.0.1/','https://www.arla.dk.example.org/opskrifter/test/','https://www.arla.dk:4433/opskrifter/test/','https://www.arla.dk/api/','https://www.arla.dk/opskrifter/test%2fandet/','https://user@www.arla.dk/opskrifter/test/']) assert.throws(()=>recipeAddress(address))
  assert.equal(parsePage(raw),'Prøveret\n4 personer\n20 minutter\nIngredienser\n1½ dl mælk\n0,5 tsk. salt\nFremgangsmåde\nVarm op.\nSmag til.')
})
test('Edge kræver den aftalte oprindelse og en verificeret bruger før hentning',async()=>{
  const mock=async()=>Response.json({role:'authenticated',id:'1',is_anonymous:true})
  const preflight=await handle(new Request('https://test',{method:'OPTIONS',headers:{origin}}),env,mock)
  assert.equal(preflight.status,204)
  assert.equal(preflight.headers.get('access-control-allow-origin'),origin)
  assert.equal((await handle(post(url,'https://eksempel.dk'),env,mock)).status,403)
  assert.equal((await handle(post(url,origin,''),env,mock)).status,401)
  assert.equal((await handle(post(),env,mock)).status,401)
  assert.equal((await handle(post(),env,async()=>new Response(null,{status:401}))).status,401)
})
test('Edge holder nøgler på Auth-siden og følger aldrig en viderestilling',async()=>{
  const auth='https://eksempel.supabase.co/auth/v1/user'
  for(const redirect of [false,true]){
    const calls:string[]=[]
    const result=await handle(post(),env,async (input,init)=>{
      calls.push(String(input))
      const headers=new Headers(init?.headers)
      if(String(input)===auth){
        assert.equal(headers.get('Authorization'),authorization)
        assert.equal(headers.get('apikey'),'test-api')
        return Response.json({role:'authenticated',id:'1',is_anonymous:false})
      }
      assert.equal(headers.has('Authorization'),false)
      assert.equal(headers.has('apikey'),false)
      assert.equal(init?.redirect,'manual')
      return redirect ? new Response(null,{status:302,headers:{Location:'https://127.0.0.1/'}}) : new Response(raw,{headers:{'Content-Type':'text/html'}})
    })
    assert.deepEqual(calls,[auth,url])
    assert.equal(result.status,redirect?422:200)
    if(!redirect)assert.deepEqual(await result.json(),{text:parsePage(raw),url})
  }
})
