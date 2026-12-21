import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, rm, readFile } from 'node:fs/promises'
import path from 'node:path'
import { tmpdir } from 'node:os'
import http from 'node:http'
import { once } from 'node:events'
import { Readable } from 'node:stream'
import { gzipSync } from 'node:zlib'
import { createApp } from '../server/start.mjs'
import { publicIP, resolveTarget, extractRecipe, importLink } from '../server/links.mjs'
import { checkAnswer, modelConfig, runModel } from '../server/model.mjs'

const token = 'testtoken'.repeat(4)
const headers = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }
const send = (payload, method = 'POST') => ({ method, headers, body: JSON.stringify(payload) })
const data = { version: 1, recipes: [{ notes: 'ændring', photos: ['data:image/jpeg;base64,AB'] }], stock: [] }

async function listen(t, server) {
  // Test fixtures write to disk between requests. Under a busy CI runner an
  // otherwise healthy loopback socket can expire during those writes.
  server.keepAliveTimeout = 60_000
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections() }))
  return 'http://127.0.0.1:' + server.address().port
}

async function start(t, env = {}) {
  const temp = await mkdtemp(path.join(tmpdir(), 'koekken-test-'))
  t.after(() => rm(temp, { recursive: true, force: true }))
  const api = await listen(t, createApp(env, temp).server)
  return { temp, api }
}

test('Offentlig DNS og private, reserverede og lokale adresser adskilles', async () => {
  for (const address of ['127.0.0.1','10.2.3.4','192.168.22.1','172.31.0.1','100.75.0.1','169.254.169.254',
    '0.0.0.0', '168.63.129.16','224.1.1.1','240.0.0.1','::1','::ffff:10.1.2.3','fe80::abc','fc00::1',
    '2001:db8::1','2002::1','64:ff9b::1','3fff::1']) assert.equal(publicIP(address), false, address)
  for (const ip of ['1.1.1.1', '2001:4860:4860::8888']) assert.equal(publicIP(ip), true, ip)
  for (const link of ['http://127.1/','http://[::1]/','http://localhost/','http://host.local/', 'http://printer/',
    'https://a:b@eksempel.dk/', 'https://eksempel.dk:8080', 'file:///local']) {
    await assert.rejects(resolveTarget(link, undefined, async () => [{address:'1.1.1.1'}]), {status:400})
  }
  await assert.rejects(resolveTarget('https://eksempel.dk/', undefined, async () => [
    {address:'1.1.1.1'}, {address:'10.0.0.1'}]), {status:400})
})

const html = '<script type="application/ld+json">broken</script><script type="application/ld+json">' +
  JSON.stringify({ '@graph': [{ '@type': ['Thing', 'Recipe'], name: 'Suppe &amp; brød', recipeYield: ['2 personer'],
    prepTime: 'PT10M', cookTime: 'PT1H', recipeIngredient: ['1&frac12; dl mælk', '0,5 tsk. salt'],
    recipeInstructions: [{ itemListElement: [{ text: 'Rør.' }, { text: 'Varm.' }] }] }] }) + '</script>'

test('Recipe JSON-LD læses også i @graph med HowToSection', () => {
  assert.equal(extractRecipe(html), 'Suppe & brød\n2 personer\n70 minutter\nIngredienser\n1½ dl mælk\n0,5 tsk. salt\nFremgangsmåde\nRør.\nVarm.')
  assert.throws(() => extractRecipe('<html>Fejl</html>'), {status:422})
  assert.equal(extractRecipe(html.replaceAll('ld+json','ld&#x2B;json')),extractRecipe(html))
})

test('Lister i opskriftsdata bevarer separate ingredienser og trin', () => {
  const recipe = {'@type':'Recipe', name:'Gærbrød',recipeYield:4,
    recipeIngredient:'<ul><li>1000 g mel</li><li>5 dl vand</li></ul>',
    recipeInstructions:'<ol><li>Rør dejen.</li><li>Bag ved 200 &deg;C.</li></ol>'}
  const result=extractRecipe(JSON.stringify(recipe),true)
  assert.equal(result,'Gærbrød\n4 personer\nIngredienser\n1000 g mel\n5 dl vand\nFremgangsmåde\nRør dejen.\nBag ved 200 °C.')
})

test('Hvert hop kontrolleres, inklusive DNS på samme værtsnavn og http-nedgradering', async () => {
  const resolve = async () => [{address:'1.1.1.1'}]
  const redirect = location => ({statusCode:302, headers: {location}, destroy() {}})
  for (const next of ['http://side.dk/', 'https://localhost/', 'https://side.dk/ny']) {
    let count = 0
    await assert.rejects(importLink('https://side.dk/', {
      resolve: async () => count ? [{address:'192.168.1.1'}] : resolve(),
      request: async () => { count++; return redirect(next) },
    }), {status:400})
    assert.equal(count, 1)
  }
  const result = await importLink('https://side.dk/', {
    resolve, request: async ({address, url}) => {
      assert.equal(address, '1.1.1.1')
      if (url.pathname === '/') return redirect('/ny')
      return Object.assign(Readable.from([gzipSync(html)]), {
        statusCode:200, headers:{'content-type':'text/html; charset=utf-8','content-encoding':'gzip'},
      })
    },
  })
  assert.equal(result.url, 'https://side.dk/ny')
  assert.match(result.text, /1½ dl mælk/)
})

test('Serveren begrænser adgang og aktiverer ingen ekstern model som standard', async t => {
  assert.throws(() => createApp({BK_HOST:'0.0.0.0'}), /privat IP/)
  assert.throws(() => createApp({BK_SYNC_TOKEN:'kort'}), /TOKEN/)
  const { api } = await start(t)
  const status = await fetch(api + '/api/status')
  assert.equal(status.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await status.json(), {ai:false,sync:false,link:true,provider:''})
  assert.equal((await fetch(api + '/api/link', send({url:'http://localhost/'}))).status, 400)
  assert.equal((await fetch(api + '/api/ai', send({kind:'test'}))).status, 503)
  assert.equal((await fetch(api + '/api/sync')).status, 503)
  assert.equal((await fetch(api + '/api/status', { headers: {origin:'https://eksempel.dk'} })).status, 403)
  assert.equal((await fetch(api + '/api/link', {method:'POST',body:'{}'})).status, 415)
  assert.equal((await fetch(api + '/api/link', send({url:'x'.repeat(20000)}))).status, 413)
  assert.equal((await fetch(api + '/api/link', {method:'POST',headers,body:'{'})).status, 400)
})

test('PWA-typer, kontrollerede opdateringer og private filer', async t => {
  const { api, temp } = await start(t)
  await mkdir(path.join(temp,'dist'))
  for (const [file, type] of [['index.html','text/html'],['sw.js','text/javascript'],['manifest.webmanifest','application/manifest+json'],
    ['core.wasm','application/wasm'],['dan.traineddata.gz','application/gzip'],['worker.mjs','text/javascript']]) {
    await writeFile(path.join(temp,'dist',file), file)
    const result = await fetch(api + '/' + file)
    assert.equal(result.headers.get('content-type').split(';')[0], type)
    assert.equal(result.headers.get('cache-control'), 'no-cache')
    assert.equal(await result.text(), file)
  }
  assert.equal(await (await fetch(api + '/')).text(), 'index.html')
  for (const route of ['/.env','/.bk-data/state.json','/server/start.mjs','/%2e%2e%2fstate.json']) {
    assert.equal((await fetch(api + route)).status, 404)
  }
})

test('Reel lokal synkronisering, samtidig ændring, sikkerhedskopi og genstart', async t => {
  const env = { BK_SYNC_TOKEN: token }
  const { api, temp } = await start(t, env)
  const url = api + '/api/sync'
  assert.equal((await fetch(url)).status, 401)
  assert.equal((await fetch(url, {headers:{Authorization:'Bearer forkert'}})).status, 401)
  assert.deepEqual(await (await fetch(url,{headers})).json(), {revision:0,data:null})
  assert.equal((await fetch(url, send({revision:0,data:{}},'PUT'))).status, 400)
  assert.deepEqual(await (await fetch(url,send({revision:0,data},'PUT'))).json(), {revision:1})
  const results = await Promise.all(['Tablet','Mobil'].map(notes => fetch(url, send({
    revision:1, data:{...data, recipes:[{notes}]},
  },'PUT'))))
  assert.deepEqual(results.map(r => r.status).sort(), [200,409])
  const conflict = await results.find(r => r.status === 409).json()
  assert.equal(conflict.revision, 2)
  const persisted = await listen(t, createApp(env, temp).server)
  const fetched = await (await fetch(persisted + '/api/sync',{headers})).json()
  assert.deepEqual(fetched.data, conflict.data)
  assert.deepEqual(JSON.parse(await readFile(path.join(temp,'.bk-data/previous.json'),'utf8')), {revision:1,data})
  await writeFile(path.join(temp,'.bk-data/state.json'),'INVALID')
  assert.equal((await fetch(url, send({revision:2,data},'PUT'))).status, 500)
  assert.equal(await readFile(path.join(temp,'.bk-data/state.json'),'utf8'), 'INVALID')
})

test('Modellens format valideres før brug', () => {
  assert.equal(modelConfig({BK_AI_URL:'http://model.dk/',BK_AI_MODEL:'abc'}),null)
  assert.equal(modelConfig({BK_AI_URL:'https://model.dk/',BK_AI_MODEL:'abc'}),null)
  assert.throws(() => checkAnswer('fridge',{items:['mælk',{}]}),{status:502})
  assert.throws(() => checkAnswer('recipe',{title:'Ret',ingredients:[],steps:[]}),{status:502})
  const recipe = {title:'Ret',portions:null,minutes:20,ingredients:['1 dl mælk'],steps:['Bag ved ? °C.']}
  assert.match(checkAnswer('recipe',recipe).text,/20 minutter\nIngredienser\n1 dl mælk\nFremgangsmåde\nBag ved \? °C/)
  assert.throws(() => checkAnswer('recipe',{...recipe,portions:-2}),{status:502})
})

test('Gammel modelrute lukket. Isoleret adapter mod lokal testserver', async t => {
  const calls = []
  const endpoint = await listen(t, http.createServer(async (req,res) => {
    let raw = ''
    for await (const part of req) raw += part
    calls.push({authorization:req.headers.authorization,body:JSON.parse(raw)})
    const output = [{ok:true},{items:['1 l mælk','tomat']},{items:3}][calls.length-1]
    res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(output)}}]}))
  }))
  const old = {BK_AI_URL:endpoint+'/chat/completions',BK_AI_MODEL:'test',BK_AI_KEY:'hemmelig'}
  const {api} = await start(t,old)
  const url = api + '/api/ai'
  assert.equal((await (await fetch(api + '/api/status')).text()).includes('hemmelig'),false)
  const status=await (await fetch(api+'/api/status')).json()
  assert.equal(status.ai,false)
  assert.equal(status.provider,'')
  assert.equal((await fetch(url,send({kind:'test'}))).status,503)
  assert.equal(calls.length,0)
  const checkAdapter = body => runModel(modelConfig(old),body,new AbortController().signal)
  assert.deepEqual(await checkAdapter({kind:'test'}), {ok:true})
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
  await assert.rejects(checkAdapter({kind:'test',images:[png]}),{status:400})
  await assert.rejects(checkAdapter({kind:'fridge',images:['https://side.dk/photo.png']}),{status:400})
  await assert.rejects(checkAdapter({kind:'fridge',images:['data:image/jpeg;base64,AAAA']}),{status:400})
  const payload = {kind:'fridge',images:[png]}
  assert.equal((await fetch(url,send(payload))).status,503)
  assert.deepEqual(await checkAdapter(payload), {text:'1 l mælk\ntomat'})
  await assert.rejects(checkAdapter(payload),{status:502})
  assert.equal(calls.length,3)
  assert.equal(calls[0].authorization, 'Bearer hemmelig')
  assert.equal(calls[1].body.messages[1].content[1].image_url.url,png)
})
