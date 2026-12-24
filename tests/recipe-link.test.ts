import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync as file} from 'node:fs'
import {handle,recipeAddress} from '../supabase/functions/recipe-link/index.ts'
import {parseDocument} from '../server/recipe-document.mjs'
const origin='https://tobiasmejlvang-afk.github.io'
const req=(url='https://arla.dk/opskrifter/pasta',o=origin)=>new Request('https://unit.invalid/',{method:'POST',headers:{origin:o,'Content-Type':'application/json'},body:JSON.stringify({url})})
test('Samme læser i Windows og på nettet',()=>{
 assert.deepEqual(file('server/recipe-document.mjs'),file('supabase/functions/recipe-link/recipe-document.mjs'))
})
test('Web læser kun offentlige opskriftssider uden parametre eller adgang',async()=>{
 assert.equal(recipeAddress('http://arla.dk/opskrifter/ærtesuppe/?utm=abc#x'),'https://www.arla.dk/opskrifter/%C3%A6rtesuppe/')
 for(const raw of ['http://127.0.0.1/','https://user:pw@arla.dk/opskrifter/regn','https://www.arla.dk:8080/opskrifter/test','https://www.arla.dk.evil.example/opskrifter/x','https://www.arla.dk/opskrifter/a%2Fb','https://www.arla.dk/admin','file:///c:/abc','https://mummum.dk/wp-admin/'])assert.throws(()=>recipeAddress(raw))
 assert.equal((await handle(req(undefined,'https://evil.invalid'))).status,403)
 assert.equal((await handle(new Request('https://localhost',{method:'OPTIONS',headers:{origin}}))).status,204)
 let calls=0
 const res=await handle(req(),async()=>{calls++;return Response.redirect('http://localhost/private')})
 assert.equal(res.status,422);assert.equal(calls,1)
})
const html='<section itemtype="https://schema.org/Recipe"><span itemprop="name">En blog</span><h2 itemprop="name">Suppe &amp; brød</h2><meta itemprop="recipeYield" content="4"><time itemprop="totalTime" datetime="PT1H5M"></time><li itemprop="recipeIngredient"><b>½ dl</b> mælk</li><div itemprop="recipeInstructions"><p>Rør.</p><p>Kog.</p></div></section>'
test('Mikrodata med forfatter og sikker viderestilling',async()=>{
 const res=await handle(req(),async(u,o)=>{
   assert.equal(o.credentials,'omit');assert.equal(o.redirect,'manual')
   return String(u).endsWith('/')?new Response(html,{headers:{'content-type':'text/html'}}):Response.redirect('https://www.arla.dk/opskrifter/pasta/')
 })
 const {url,recipe}=await res.json()
 assert.equal(res.status,200);assert.equal(url,'https://www.arla.dk/opskrifter/pasta/')
 assert.deepEqual(recipe.steps,['Rør.','Kog.']);assert.equal(recipe.ingredients[0],'½ dl mælk');assert.equal(recipe.title,'Suppe & brød');assert.equal(recipe.minutes,65)
})
test('Ingen automatisk gemning af en tom eller flertydig opskrift. Antal er ikke personer',()=>{
 const r={'@type':'Recipe',name:'Fisk',recipeYield:['10','10 stk.'],recipeIngredient:['1 kg fisk'],recipeInstructions:[{text:'Steg.'}]}
 const doc=(...a)=>parseDocument(JSON.stringify(a),true)
 assert.equal(doc({...r,recipeInstructions:[]}),null)
 assert.equal(doc(r).recipe.servings,null)
 assert.equal(doc(r).recipe.amount,'10 stk.')
 assert.ok(doc(r,{...r,name:'Laks'}).multiple)
 assert.equal(parseDocument('<p>Ingen opskrift</p>'),null)
})

test('Kort Valdemarsro-link bruger webstedets sikre www-adresse før DNS',async()=>{
 const {resolveTarget}=await import('../server/links.mjs')
 const target=await resolveTarget('https://valdemarsro.dk/pandekager/',undefined,async host=>{
  assert.equal(host,'www.valdemarsro.dk')
  return [{address:'1.1.1.1'}]
 })
 assert.equal(target.url.href,'https://www.valdemarsro.dk/pandekager/')
})

import {normalizeLink,fromLink,sameRecipe} from '../src/domain/link.ts'
test('Indsatte links fra deling, parametre, login og protokoller',()=>{
 assert.equal(normalizeLink('www.arla.dk',true).startsWith('https:'),true)
 assert.equal(normalizeLink('Her er linket https://mummum.dk/pasta/?utm_source=x#ret',true),'https://mummum.dk/pasta/')
 assert.equal(normalizeLink('example.dk/s?opskrift=22&fbclid=test',false),'https://example.dk/s?opskrift=22')
 for(const input of ['mailto:abc','file:///c:/foo','https://me:pw@example.org/x','https://example.org:8080/a'])assert.throws(()=>normalizeLink(input,true))
})
test('Struktureret import skelner mellem grupper, råvarer og metode uden at ændre kilden',()=>{
 const source='https://madensverden.dk/ret/'
 const fields={title:'Brød',ingredients:['Dej:','1½ dl mælk','2 æg','Fyld:','20 g smør'],steps:['1. Rør godt.','Bag ved 200 °C.'],servings:null,minutes:65,prep:10,amount:'12 stk.'}
 const r=fromLink(fields,source,'oprindelig')
 assert.equal(r.ingredients[0].amount,1.5)
 assert.equal(r.ingredients[2].group,'Fyld')
 assert.equal(r.sourceText,'oprindelig')
 assert.equal(r.steps[1].text,fields.steps[1])
 assert.equal(sameRecipe([r],{...r,title:'Anden titel',source:source.slice(0,-1)}),r)
 assert.equal(sameRecipe([r],{...r,title:' BRØD ',source:'https://eksempel.dk'}),r)
 assert.equal(r.notes,'Opskriften giver 12 stk.')
})
test('Side med opskriftsfelter i data-page. Ingen læsning af en låst opskrift',()=>{
 const data={title:'Kage',is_published:true,serving_size:4,total_time:40,
  grouped_ingredients:[{ingredients:[{amount:2.5,ingredient:{name_singular:'smør'},unit:{abbreviation:'g'}}]}],
  grouped_instructions:[{instructions:[{instruction:'Rør dejen.'}]}]}
 const parse=(recipe)=>parseDocument('<div data-page="'+JSON.stringify({props:{recipe}}).replaceAll('"','&quot;')+'"></div>')
 assert.equal(parse(data).recipe.ingredients[0],'2,5 g smør')
 assert.equal(parse({...data,is_password_protected:true}),null)
})
