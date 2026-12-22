// node tests/ocr-browser.mjs [baseline SHA]. No persistent app build or test profile.
// Only an explicitly trusted, local Git revision can be used as a comparison.
import assert from 'node:assert/strict'
import {inBrowser} from './ocr-quality-runner.mjs'
const ref=process.argv[2]
await inBrowser(async(page,browser)=>{
  const results=await page.evaluate(async compare=>{
    const mod=await import('./ocr-probe.js')
    let started=0,stopped=0
    const real=window.Worker
    window.Worker=class extends real {
      constructor(...args){super(...args);started++}
      terminate(){stopped++;super.terminate()}
    }
    const files=await Promise.all(['side1','side2','karton_a','karton_b'].map(async name=>{
      const blob=await (await fetch(name+'.png')).blob()
      return mod.makePage(name,await new Promise(ok=>{
        const reader=new FileReader()
        reader.onload=()=>ok(reader.result)
        reader.readAsDataURL(blob)
      }))
    }))
    function small(font,lines){
      const c=document.createElement('canvas'),ctx=c.getContext('2d')
      c.width=240;c.height=100
      ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height)
      ctx.font=font;ctx.fillStyle='#242424'
      lines.forEach((s,i)=>ctx.fillText(s,9,16+18*i))
      return mod.makePage('Lille skrift',c.toDataURL())
    }
    const faint=['250 g pasta','100 g ost','2 dl mælk','0,5 tsk salt','Rør det hele sammen.']
    const smallLabels=['Mælk 1 L','Fløde 250 ml','Hvedemel 1000 g']
    const recipe=files.slice(0,2),fridge=files.slice(2)
    const tiny=await small('10px Arial',faint),label=await small('11px Arial',smallLabels)
    async function run(key,items,labels=false){
      const start=performance.now(),before=started
      const result=await mod[key](items,()=>{},new AbortController().signal,labels)
      return {ms:Math.round(performance.now()-start),workers:started-before,lines:result.revised.join('\n').split('\n').filter(Boolean)}
    }
    const names=compare?['previous','current']:['current']
    const out={}
    for(const key of names){
      out[key]={first:await run(key,recipe),recipe:[],labels:[],workers:0}
      console.log(key+' first '+JSON.stringify(out[key].first))
    }
    // Alternate execution order to limit load or thermal bias.
    for(let i=0;i<(compare?4:1);i++)for(const key of (i%2?[...names].reverse():names)){
      const result=out[key]
      const a=await run(key,fridge,true),b=await run(key,recipe)
      result.recipe.push(b.ms);result.labels.push(a.ms)
      result.workers+=a.workers+b.workers
      result.last=b.lines
      result.cartons=a.lines
      console.log(key+' timings [labels, recipe] '+JSON.stringify([a.ms,b.ms]))
    }
    for(const key of names){
      const result=out[key]
      const a=await run(key,[tiny]),b=await run(key,[label],true)
      result.tiny=a.lines;result.tinyLabels=b.lines
      result.correct=faint.filter(l=>a.lines.includes(l)).length+smallLabels.filter(l=>b.lines.includes(l)).length
    }
    const ctrl=new AbortController()
    // Cancel during the real asynchronous PNG encoding window. A fixed timer
    // could fire before decoding on slow PCs or after recognition on fast ones.
    const encode=HTMLCanvasElement.prototype.toBlob
    HTMLCanvasElement.prototype.toBlob=function(...args){
      HTMLCanvasElement.prototype.toBlob=encode
      encode.apply(this,args)
      ctrl.abort()
    }
    const reading=mod.current(recipe,()=>{},ctrl.signal)
    let cancelled=false
    try {await reading}catch{cancelled=ctrl.signal.aborted}
    const restart=await run('current',fridge,true)
    const before=started
    let preCancelled=false
    try {await mod.current(recipe,()=>{},ctrl.signal)}catch{preCancelled=started===before}
    const text='1½ dl mælk'
    const layer=await run('current',[{...tiny,layer:text}])
    window.dispatchEvent(new Event('pagehide'))
    await new Promise(ok=>setTimeout(ok,25))
    return {out,cancelled,preCancelled,restart,layer,started,stopped}
  },!!ref)
  console.log(JSON.stringify({version:browser.version(),...results},null,2))
  const {current,previous}=results.out
  function average(ms){return Math.round(ms.reduce((a,b)=>a+b)/ms.length)}
  if(previous){
    for(const mode of ['recipe','labels']){
      const old=average(previous[mode]),now=average(current[mode])
      console.log(mode,old,'→',now,'ms on average.',Math.round(100*(old-now)/old)+'% less time.')
    }
    assert.ok(current.correct>=previous.correct)
  }
  assert.match(current.last.join('\n'),/1½ dl mælk/)
  assert.match(current.last.join('\n'),/0,5 tsk\. salt/)
  assert.match(current.last.join('\n'),/Bages ved \?+/)
  assert.match(current.cartons.join('\n'),/Fløde 250 ml/)
  assert.equal(results.cancelled,true)
  assert.equal(results.preCancelled,true)
  assert.equal(results.started,results.stopped)
  assert.ok(current.workers<current.recipe.length+current.labels.length,'Re-use the idle worker across scans')
  assert.equal(results.restart.workers,1)
  assert.deepEqual(results.restart.lines,current.cartons)
  assert.deepEqual(results.layer.lines,['1½ dl mælk'])
  assert.equal(results.layer.workers,0)
},ref)
