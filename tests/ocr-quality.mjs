// node tests/ocr-quality.mjs [trusted pre-change Git SHA]
// Same in-memory Danish image, real local OCR, no account, camera or network service.
import assert from 'node:assert/strict'
import {inBrowser} from './ocr-quality-runner.mjs'
const ref=process.argv[2]
const result={}
await inBrowser(async(page,browser)=>{
  console.log('Edge',browser.version())
  const rows=await page.evaluate(async compare=>{
    const mod=await import('./ocr-probe.js')
    // A numeric token or percent sign alone must never trigger a correction.
    let protectedTokens=0
    for(const family of ['Arial','Segoe UI','Times New Roman','Georgia']){
      const c=document.createElement('canvas'),ctx=c.getContext('2d',{willReadFrequently:true})
      c.width=210;c.height=64
      ctx.font='34px "'+family+'"'
      for(const token of ['12','14','34','72','74','112','172','%','1%','17%','24%','70%']){
        ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height)
        ctx.fillStyle='#171717';ctx.fillText(token,4,43)
        const bbox={x0:2,y0:2,x1:Math.ceil(ctx.measureText(token).width+8),y1:50}
        if(mod.fraction(c,{text:token,bbox}))throw Error('Incorrect numeric replacement '+family+' '+token)
        protectedTokens++
      }
    }
    console.log('Protected numbers and percentages '+protectedTokens)
    const recipes=[
      ['Krydret gulerodssuppe','4 personer','450 g gulerødder','2 store løg','1½ dl mælk','0,5 tsk salt','2 spsk olie','Skær løg i tern.','Rør det hele sammen.','Kog i 15 minutter.'],
      ['Boller med havre','12 stk','350 g hvedemel','100 g havregryn','3 dl vand','15 g gær','1 tsk sukker','Bland de tørre dele.','Form små boller.','Bag ved 200 grader.'],
      ['Pasta med svampe','2 personer','250 g pasta','1 løg','2 fed hvidløg','2 dl fløde','25 g ost','Kog pastaen.','Steg svampene.','Tilsæt ost og fløde.']
    ]
    const scenes=[
      {name:'clean',id:0},
      {name:'shadow',id:1,contrast:.43,shade:.65,angle:-1.9},
      {name:'tilt',id:2,angle:5.4},
      {name:'receipt',id:0,contrast:.35,shade:.6,angle:-3.2,small:true},
      {name:'columns',id:2,columns:true},
      {name:'dark',id:1,dark:true},
      {name:'percent',lines:['1 liter mælk','2 dl fløde 38%','100 g chokolade 70%','15 g sukker']},
      {name:'paper',lines:[],shade:.8,contrast:.2}
    ]
    const rows=[]
    for(const s of scenes){
      const truth=s.lines||recipes[s.id]
      const c=document.createElement('canvas'),ctx=c.getContext('2d',{willReadFrequently:true})
      c.width=s.columns?1140:s.small?520:760
      c.height=s.columns?350:s.small?380:604
      const w=c.width,h=c.height
      ctx.fillStyle=s.dark?'#242629':'#fff'
      ctx.fillRect(0,0,w,h)
      ctx.translate(w/2,h/2)
      ctx.rotate((s.angle||0)*Math.PI/180)
      ctx.translate(-w/2,-h/2)
      ctx.font=(s.small?'17':'30')+'px Arial'
      ctx.fillStyle=s.dark?'#f4f4f4':'#191919'
      truth.forEach((v,i)=>ctx.fillText(v,w*.12+(s.columns&&i>=5?w*.46:0),h*.15+(s.columns?i%5:i)*(s.small?29:48)))
      if(s.shade){
        const image=ctx.getImageData(0,0,w,h),px=image.data
        for(let i=0;i<w*h;i++){
          const shadow=1-s.shade*(.5+.5*Math.sin((i%w)*3.2/w+(i/w|0)*3.8/h))
          const value=shadow*(245-(255-px[i*4])*s.contrast)
          px[i*4]=value+2;px[i*4+1]=value;px[i*4+2]=value-4
        }
        ctx.putImageData(image,0,0)
      }
      const source=await mod.makePage(s.name,s.shade?c.toDataURL('image/jpeg',.88):c.toDataURL())
      const snapshot=JSON.stringify(source)
      for(const version of compare?['previous','current']:['current']){
        const t=performance.now()
        const res=await mod[version]([source],()=>{},new AbortController().signal)
        if(snapshot!==JSON.stringify(source))throw Error('Source image or crop changed')
        if(version==='current'&&s.name!=='paper'){
          if(res.texts[0]!==res.revised[0]&&!res.doubt.some(v=>res.revised[0].includes(v)))throw Error('Correction without review')
          const boxes=res.regions[0]
          if(!boxes.length)throw Error('Missing OCR regions '+s.name)
          let checked=0
          for(const row of boxes){
            const index=truth.indexOf(row.text)
            if(index<0)continue
            const a=(s.angle||0)*Math.PI/180
            const x=w*.12+(s.columns&&index>=5?w*.46:0)+ctx.measureText(row.text).width/2
            const y=h*.15+(s.columns?index%5:index)*(s.small?29:48)-(s.small?6:11)
            const u=.5+((x-w/2)*Math.cos(a)-(y-h/2)*Math.sin(a))/w
            const v=.5+((x-w/2)*Math.sin(a)+(y-h/2)*Math.cos(a))/h
            if(row.x<0||row.y<0||row.x+row.w>1.0001||row.y+row.h>1.0001||
                Math.abs(row.x+row.w/2-u)>.045||Math.abs(row.y+row.h/2-v)>.045)
              throw Error('Wrong OCR region '+JSON.stringify([s.name,row,u,v]))
            checked++
          }
          if(checked<2)throw Error('Missing verifiable lines '+s.name)
        }
        const line={name:s.name,version,ms:Math.round(performance.now()-t),truth,actual:res.revised[0],raw:res.texts[0],notes:res.notes,doubt:res.doubt}
        rows.push(line)
        console.log(version+' '+s.name+' '+line.ms+'ms '+JSON.stringify([line.actual,line.notes,line.doubt]))
      }
    }
    return rows
  },!!ref)
  for(const row of rows){
    const summary=result[row.version]??={matched:0,total:0,wrong:0,chars:0,cases:{}}
    const normalized=s=>s.trim().replace(/\s+/g,' ')
    const lines=row.actual.split('\n').map(normalized)
    const matched=row.truth.filter(l=>lines.includes(l)).length
    const a=normalized(row.truth.join(' ')),b=normalized(row.actual)
    const distance=Array.from({length:b.length+1},(_,i)=>i)
    for(let i=1;i<=a.length;i++){
      let prev=distance[0]
      distance[0]=i
      for(let j=1;j<=b.length;j++){
        const d=distance[j]
        distance[j]=Math.min(d+1,distance[j-1]+1,prev+Number(a[i-1]!==b[j-1]))
        prev=d
      }
    }
    const error=distance.at(-1)
    summary.matched+=matched;summary.total+=row.truth.length
    summary.chars+=a.length;summary.wrong+=error
    summary.cases[row.name]={matched,error}
  }
  console.log('Exact lines and character edits',JSON.stringify(result))
  const now=result.current
  assert(now.matched>=56)
  assert(now.wrong<45)
  assert.equal(now.cases.paper.error,0)
  assert.equal(now.cases.percent.error,0)
  assert(now.cases.columns.error<10)
  assert(now.cases.clean.error<4)
  if(ref){
    assert(now.matched>result.previous.matched)
    assert(now.wrong<result.previous.wrong)
  }
},ref)
