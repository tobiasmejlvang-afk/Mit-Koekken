import {test} from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {createApp} from '../server/start.mjs'

const photo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGOQCFUEAAEXAI+u+VxJAAAAAElFTkSuQmCC'
const opts = { BK_KITCHEN_ENABLED:'1', BK_KITCHEN_MODEL:'qwen3-vl:4b-instruct', BK_NETWORK_PASSWORD:'server-test-only-example' }
const send = globalThis.fetch
const path = '/api/kitchen/scan'
const body = JSON.stringify({images:[photo],kind:'handwriting',consent:true})

async function listen(t, settings, lan = false) {
  const {server} = createApp(settings)
  // Simuler en anden enhed bag adgangskode, men lyt alene på loopback.
  if(lan) server.prependListener('request',req=>{
    Object.defineProperty(req.socket,'remoteAddress',{value:'192.168.1.25',configurable:true})
  })
  server.keepAliveTimeout = 60_000
  server.listen(0, '127.0.0.1')
  await once(server,'listening')
  t.after(() => new Promise(resolve => {server.close(resolve);server.closeAllConnections()}))
  const origin = 'http://127.0.0.1:'+server.address().port
  return {
    status:async()=> (await send(origin+'/api/status')).json(),
    post:async(headers={}, route=path)=>send(origin+route,{
      method:'POST',headers:{origin,'content-type':'application/json',...headers},body
    })
  }
}

test('Privat scanning kræver konfiguration, samme oprindelse og netværksadgang', async t=>{
  let calls = 0
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    assert.equal(url, 'http://127.0.0.1:11434/api/chat')
    assert.equal(options.headers.Authorization,undefined)
    assert.equal(options.redirect,'error')
    const request = JSON.parse(options.body)
    assert.equal(request.model,opts.BK_KITCHEN_MODEL)
    assert.deepEqual(request.messages[1].images,[photo.split(',')[1]])
    const items = [{image:0,text:++calls===1?'½ tsk. salt':'1½ spsk. salt',uncertain:false}]
    return Response.json({model:request.model,done:true,done_reason:'stop',
      message:{role:'assistant',content:JSON.stringify({items})}})
  })
  const disabled = await listen(t,{...opts,BK_KITCHEN_ENABLED:'0'})
  const unknown = await listen(t,{...opts,BK_KITCHEN_MODEL:'qwen3-vl:latest'})
  for(const instance of [disabled,unknown]){
    assert.equal((await instance.status()).kitchenScan,undefined)
    assert.equal((await instance.post()).status,503)
  }
  const network = await listen(t,opts,true)
  const credentials = {authorization:'Basic '+Buffer.from('kok:'+opts.BK_NETWORK_PASSWORD).toString('base64')}
  const status = await network.status()
  assert.equal(status.kitchenScan,true)
  assert.equal(status.ai,false)
  assert.equal(status.provider,'')
  assert.equal((await network.post()).status,401)
  assert.equal((await network.post(credentials,'/api/ai')).status,503)
  assert.equal((await network.post({...credentials,origin:'https://example.invalid'})).status,403)
  assert.equal((await network.post({...credentials,'sec-fetch-site':'cross-site'})).status,403)
  assert.equal((await network.post({...credentials,'content-type':'text/plain'})).status,415)
  assert.equal(calls,0)
  const response = await network.post(credentials)
  assert.equal(response.status,200)
  assert.equal(response.headers.get('cache-control'),'no-store')
  const {items} = await response.json()
  assert.equal(items[0].text,'½ tsk. salt')
  assert.equal(items[0].alternative,'1½ spsk. salt')
  assert.equal(items[0].review,true)
  assert.equal(calls,2)
})
