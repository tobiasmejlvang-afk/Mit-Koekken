import test from 'node:test'
import assert from 'node:assert/strict'
import {createKitchen, unavailable, maxBody, isKitchenPath} from '../server/kitchen/kitchen.mjs'

const photo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGOQCFUEAAEXAI+u+VxJAAAAAElFTkSuQmCC'
const env = { BK_KITCHEN_ENABLED:'1', BK_KITCHEN_MODEL:'qwen3-vl:4b-instruct' }
const scan = '/api/kitchen/scan'
const photoBody = { kind:'handwriting', images:[photo], consent:true }
const row = (text, image=0, uncertain=false) => ({image,text,uncertain})
const ok = (content,changes={}) => Response.json({
  model:env.BK_KITCHEN_MODEL,done:true,done_reason:'stop',message:{role:'assistant',content},...changes
})
const lines = (...items) => ok(JSON.stringify({items}))
function mock(...answers) {
  const calls = []
  const fetch = async (url, opts) => {
    calls.push({url, opts, data:JSON.parse(opts.body)})
    return answers.shift()
  }
  return {calls, fetch}
}

test('Slået fra som udgangspunkt, kun lokale modeller og godkendelse pr. anmodning', async () => {
  const m = mock()
  for (const settings of [{},{BK_KITCHEN_MODEL:'qwen3-vl:4b'},{BK_KITCHEN_ENABLED:'1'},...['bad model','qwen3-vl:4b-cloud','qwen3-vl:latest','https://example.org','custom/qwen3-vl:4b'].map(BK_KITCHEN_MODEL=>({...env,BK_KITCHEN_MODEL}))]) {
    const handler = createKitchen(settings, m.fetch)
    assert.deepEqual(await handler(scan, photoBody), {status:503,body:{error:unavailable}})
  }
  assert.deepEqual(createKitchen(env,m.fetch).status,{kitchenScan:true})
  const k = createKitchen(env,m.fetch)
  for (const change of [{consent:false},{kind:'test'},{model:'other'},{key:'oops'},{images:['https://example.org/a.png']},{images:[]}]) {
    assert.equal((await k(scan,{...photoBody,...change})).status,400)
  }
  assert.equal(isKitchenPath(scan),true)
  assert.equal(isKitchenPath('/api/ai'),false)
  assert.equal(maxBody(scan),12*1024*1024)
  assert.equal(m.calls.length,0)
})

test('Håndskrift sammenlignes blindt. Brøker, decimaler, enheder og manglende linjer bliver ved fotoet',async () => {
  const m = mock(
    lines(row('Kage'),row('½ tsk salt'),row('Rør'),row('1,5 dl mælk'),row('Bag ved 180 °C'),row('Køl af'),row('Pynt',1)),
    lines(row('Kage'),row('1½ spsk salt'),row('Rør'),row('15 dl mælk'),row('Bag ved 180 °C'),row('Pynt',1),row('Æbler',1,true))
  )
  const k = createKitchen(env,m.fetch)
  const result = await k(scan,{...photoBody,images:[photo,photo]})
  assert.equal(result.status,200)
  const items = result.body.items
  assert.ok(items.every(item=>item.review))
  assert.equal(items.length,8)
  assert.equal(items[1].alternative,'1½ spsk salt')
  assert.equal(items[3].alternative,'15 dl mælk')
  assert.equal(items[4].alternative,null)
  assert.match(items[4].reasons.join(),/tal/)
  assert.match(items[5].reasons.join(),/første/)
  assert.equal(items[6].image,1)
  assert.match(items[7].reasons.join(),/anden/)
  assert.match(items[7].reasons.join(),/Utydeligt/)
  assert.equal(m.calls.length,2)
  assert.notEqual(m.calls[1].data.messages[1].content,m.calls[0].data.messages[1].content)
  for(const {url,opts,data} of m.calls) {
    assert.equal(url,'http://127.0.0.1:11434/api/chat')
    assert.equal(opts.redirect,'error')
    assert.deepEqual(opts.headers,{'Content-Type':'application/json'})
    assert.equal(data.stream,false)
    assert.equal(data.model,env.BK_KITCHEN_MODEL)
    assert.equal(data.format.type,'object')
    assert.deepEqual(data.messages[1].images,[photo.split(',')[1],photo.split(',')[1]])
    assert.doesNotMatch(opts.body,/Kage|Køl af|data:image/)
  }
})

test('Uafklarede blokke og tomme fotos bevarer oplysningerne uden falsk sammenkædning',async () => {
  const m=mock(lines(row('Fløde'),row('Salt')),lines(row('Smør'),row('Kage')))
  const r=await createKitchen(env,m.fetch)(scan,{...photoBody,images:[photo,photo]})
  assert.deepEqual(r.body.items.map(x=>x.text),['Fløde','Salt','Smør','Kage'])
  assert.ok(r.body.items.every(item=>item.alternative===null && item.reasons.length))
  assert.match(r.body.warnings.join(),/billede 2/)
})

test('Køleskab giver kandidater og dubletadvarsel. Tryk læses én gang',async () => {
  const m = mock(lines(row('Mælk'),row('mælk',1),row('[ulæseligt]',1)),lines(row('Hæld i formen')))
  const k = createKitchen(env,m.fetch)
  const r = await k(scan,{kind:'fridge',images:[photo,photo],consent:true})
  assert.equal(r.body.items.length,3)
  for(const item of r.body.items.slice(0,2)) {
    assert.match(item.reasons.join(),/dublet/)
    assert.equal(item.amount,undefined)
    assert.equal(item.review,true)
  }
  assert.match(r.body.items[2].reasons.join(),/Utydeligt/)
  assert.equal((await k(scan,{...photoBody,kind:'print'})).body.items[0].text,'Hæld i formen')
  assert.equal(m.calls.length,2)
})

test('Afbrudte, afviste og fejlbehæftede svar lækker ingen rå data eller delresultater',async () => {
  for (const bad of [ok('{}',{done:false}),ok('{}',{done_reason:'length'}),
    ok('{"items":[]}',{model:'other'}),ok('{"items":[]}',{message:{role:'user',content:'{"items":[]}'}}),
    ok('{'),lines({...row('Mælk'),amount:2}),lines(row('Mælk',-1)),lines(row('Fløde',2)),
    lines(row('Salt\nPeber')),lines(row('m'.repeat(701))),new Response('x'.repeat(1_048_577)),
    new Response('private',{status:401}),new Response('private',{status:429}),new Response('private',{status:500})]) {
    const m=mock(lines(row('Hemmelig opskrift')),bad)
    const result=await createKitchen(env,m.fetch)(scan,photoBody)
    assert.ok([429,502,503].includes(result.status))
    assert.deepEqual(Object.keys(result.body),['error'])
    assert.doesNotMatch(result.body.error,/private|Hemmelig|synthetic/)
  }
})

test('Netfejl og annullering giver ingen ekstra kald',async () => {
  const fail=async()=>{ throw Error('private') }
  assert.deepEqual(await createKitchen(env,fail)(scan,photoBody),{status:503,body:{error:unavailable}})
  const c=new AbortController()
  const m=mock(lines(row('Mel')))
  c.abort()
  assert.equal((await createKitchen(env,m.fetch)(scan,photoBody,c.signal)).status,504)
  assert.equal(m.calls.length,0)
})

test('Den faste destination og model styres aldrig af gamle serverindstillinger eller billeder',async () => {
  const m=mock(lines(row('Fløde')))
  const k=createKitchen({...env,BK_AI_URL:'https://example.org/model',BK_AI_KEY:'secret',BK_AI_MODEL:'other'},m.fetch)
  assert.equal((await k('/api/ai',photoBody)).status,404)
  assert.equal((await k(scan,{...photoBody,url:'http://example.org'})).status,400)
  assert.equal((await k(scan,{...photoBody,kind:'print'})).status,200)
  assert.equal(m.calls.length,1)
  assert.equal(m.calls[0].url,'http://127.0.0.1:11434/api/chat')
  assert.doesNotMatch(JSON.stringify(m.calls[0]),/example.org|secret|other|Bearer/)
})

test('Parallelle kald afvises, og køen frigives igen efter behandling',async () => {
  const m=mock(...Array.from({length:8},()=>lines(row('Salt'))))
  const k=createKitchen(env,m.fetch)
  const a=k(scan,photoBody)
  assert.equal((await k(scan,photoBody)).status,429)
  assert.equal((await a).status,200)
  for(let i=0;i<3;i++) assert.equal((await k(scan,photoBody)).status,200)
  assert.equal(m.calls.length,8)
})

test('Stop under en aflæsning afbryder opgaven og giver plads til næste foto',async () => {
  const c = new AbortController()
  let calls = 0
  const kitchen = createKitchen(env, (_, {signal}) => {
    if (++calls === 1) return new Promise((_,reject)=>{
      signal.addEventListener('abort',()=>reject(signal.reason),{once:true})
    })
    return lines(row('Sukker'))
  })
  const reading = kitchen(scan,photoBody,c.signal)
  c.abort()
  const result = await reading
  assert.equal(result.status,504)
  assert.equal(result.body.items,undefined)
  assert.equal(calls,1)
  assert.equal((await kitchen(scan,{...photoBody,kind:'print'})).body.items[0].text,'Sukker')
  assert.equal(calls,2)
})

test('Stop under et allerede modtaget svar kasserer resultatet', async () => {
  const c = new AbortController()
  const m = mock(lines(row('Sukker')))
  const kitchen = createKitchen(env,m.fetch)
  const pending = kitchen(scan,{...photoBody,kind:'print'},c.signal)
  c.abort()
  const result = await pending
  assert.equal(result.status,504)
  assert.equal(result.body.items,undefined)
  assert.equal(m.calls.length,1)
})

test('Afbrudt forbindelse under anden aflæsning gemmer ingen delvise svar', async () => {
  let calls = 0
  const kitchen = createKitchen(env, async () => {
    if (++calls === 2) throw Error('Afbud')
    return lines(row('½ tsk. peber'))
  })
  const failed = await kitchen(scan, photoBody)
  assert.deepEqual(failed, {status:503,body:{error:unavailable}})
  assert.equal(calls,2)
  assert.equal((await kitchen(scan,{...photoBody,kind:'print'})).status,200)
  assert.equal(calls,3)
})

test('Et tomt billede giver ingen varer, og fornyet samtykke er nødvendigt', async () => {
  const m = mock(lines())
  const kitchen = createKitchen(env,m.fetch)
  const {body} = await kitchen(scan,{...photoBody,kind:'fridge'})
  assert.deepEqual(body.items,[])
  assert.match(body.warnings.join(),/Ingen sikre fund/)
  assert.equal((await kitchen(scan,{images:[photo],kind:'fridge'})).status,400)
  assert.equal((await kitchen(scan,{...photoBody,consent:false})).status,400)
  assert.equal(m.calls.length,1)
})
