import {useEffect,useMemo,useState} from 'react'
import {useKitchen} from '../../ui'
import {api,pages as staticSite} from '../../api'
import {renderPage,type Page} from '../../scanner/media'
import {allocate,requirements,inventory,firstMatch} from '../../domain/kitchen.ts'
import {readLocal} from '../../scanner/ocr'
import {regionFor} from '../../scanner/recipeScan'
import type {PageLine} from '../../scanner/layout'
import {canUseLayer} from '../../scanner/media'
import {filters} from '../../domain/search.ts'
import index from './opskrifter.json'
import {fmt,foodKey} from '../../domain/units.ts'
import type {Recipe,Stock} from '../../types'
import {photoHint,parseScan,compareDevice,sourceSearch,localLinks,rankDishes,type Kind,type Scan,type decide} from './kitchen.ts'
import {LineImage} from '../../scanner/LineImage'
import {KitchenReview,ChefIcon} from './KitchenReview'

const offline='Ingen forbindelse til pc-modellen. Brug læsning på denne enhed, eller tjek din pc.'
async function ask(body:Record<string,unknown>,signal:AbortSignal){
 if(staticSite)throw Error(offline)
 const res=await api('/api/kitchen/scan',{method:'POST',headers:{'Content-Type':'application/json'},
  signal:AbortSignal.any([signal,AbortSignal.timeout(630000)]),cache:'no-store',credentials:'same-origin',
  redirect:'error',referrerPolicy:'same-origin',body:JSON.stringify({...body,consent:true})})
 if(!res.headers.get('content-type')?.includes('application/json'))throw Error(offline)
 const info=await res.json().catch(()=>null)
 if(!res.ok)throw Error([400,413,429,504].includes(res.status)&&typeof info?.error==='string'?info.error:offline)
 return info as unknown
}

export function useKitchenFlags(){
 const [flags,set]=useState({scan:false})
 useEffect(()=>{
  if(staticSite)return
  const stop=new AbortController()
  api('/api/status',{cache:'no-store',signal:stop.signal}).then(r=>r.ok?r.json():null).then(v=>{
   if(!stop.signal.aborted)set({scan:v?.kitchenScan===true})
  }).catch(()=>{})
  return ()=>stop.abort()
 },[])
 return flags
}

export async function inspectPages(kind:Kind,pages:Page[],signal:AbortSignal,onPC:boolean,progress:(s:string)=>void){
 if(!pages.length||pages.length>3)throw Error('Vælg mellem ét og tre billeder til AI.')
 const images:string[]=[]
 let size=0
 for(const p of pages){
  signal.throwIfAborted()
  const canvas=await renderPage(p,onPC?2400:1800)
  const src=canvas.toDataURL('image/jpeg',.93)
  canvas.width=canvas.height=1
  size+=src.length*.75
  if(!src.startsWith('data:image/jpeg;base64,')||(onPC&&(src.length*.75>4194304||size>8388608)))
   throw Error('Beskær siden, eller brug færre billeder. Den lokale læsning kan stadig bruges.')
  images.push(src)
 }
 signal.throwIfAborted()
 if(!onPC){
  if(kind==='fridge')throw Error('Brug Genkend råvarer på denne enhed.')
  const read=await readLocal(pages,progress,signal,false,kind==='handwriting'?'single':'auto')
  signal.throwIfAborted()
  let other:string[]|null=null
  const doubts=read.doubt.slice()
  if(kind==='handwriting'){
   const alternate=pages.map(p=>({...p,forceImage:true,brightness:p.brightness>=110?Math.max(60,p.brightness-15):p.brightness+12}))
   const pass=await readLocal(alternate,s=>progress('Anden aflæsning · '+s),signal,false,'single')
   signal.throwIfAborted()
   other=pass.texts
   doubts.push(...pass.doubt)
  }
  const data=compareDevice(kind,read.texts,other,doubts)
  if(pages.some(canUseLayer))data.warnings.push('Første gennemgang bruger PDF-tekst, hvor det er muligt.')
  const locations=data.items.map(row=>regionFor(canUseLayer(pages[row.image])?pages[row.image].layerLines||[]:read.regions[row.image]||[],row.text))
  return {data,images,onPC,locations}
 }
 let response:unknown
 try{response=await ask({kind,images},signal)}
 catch(e){throw e instanceof Error&&e.name==='Error'?e:Error(offline)}
 signal.throwIfAborted()
 const data=parseScan(response,kind,pages.length)
 return {data,images,onPC}
}
export function KitchenChoice({fridge,pages,send,pc}:{fridge:boolean,pages:Page[],send:(kind:Kind,onPC:boolean)=>void,pc:boolean}){
 const count=pages.length
 const [hints,report]=useState<string[]>([])
 useEffect(()=>{
  let active=true
  async function check(){
   const notes:string[]=[]
   for(const [i,p] of pages.entries()){
    if(!active)return
    try{
     if(!fridge&&canUseLayer(p))continue
     const c=await renderPage(p,760,true)
     const px=c.getContext('2d')!.getImageData(0,0,c.width,c.height)
     const hint=photoHint(c.width,c.height,px.data)
     c.width=c.height=1
     if(hint)notes.push('Billede '+(i+1)+' · '+hint)
    }catch{notes.push('Kontrollér billede '+(i+1)+' manuelt.')}
   }
   if(active)report(notes)
  }
  void check()
  return ()=>{active=false}
 },[pages,count,fridge])
 const [kind,pick]=useState<Kind>(fridge?'fridge':'handwriting')
 const [yes,set]=useState(false)
 return <>{hints.length>0&&<div className="callout warn" role="status">{hints.map(h=><div key={h}>{h}</div>)}</div>}<details className="mkai mkai-panel" onToggle={e=>{if(!e.currentTarget.open)set(false)}}>
  <summary>{fridge?(pc?'Tjek billedet eller brug min pc':'Tjek hyldebilledet'):'Tjek håndskrift eller tryk linje for linje'}</summary>
  <div className="mkai-work">
   {!fridge&&<div className="mkai-choices">{(['handwriting','print'] as const).map(k=>
    <button type="button" key={k} aria-pressed={kind===k} onClick={()=>{pick(k);set(false)}}><ChefIcon name={k}/>{k==='print'?'Tryk':'Håndskrift'}</button>)}</div>}
   <p>{fridge?'Vælg en hylde ad gangen. Tag et nærbillede, hvis etiketten er skjult.':kind==='handwriting'?'Siden læses to gange. Sammenlign hver linje med originalen, især tal, tider og brøker.':'Trykt tekst læses én gang. Tjek den linje for linje, inden du går videre.'}</p>
   {count>3&&<p>Vælg højst tre sider til gennemgangen. Den almindelige scanner er stadig tilgængelig.</p>}
   {fridge&&!pc&&count<=3&&<small>Se efter skjulte varer og slørede etiketter. Luk panelet, og vælg Genkend råvarer, når du er klar.</small>}
   {!fridge&&<><small>Tekstgenkendelse på denne enhed kan have svært ved håndskrift. Ved håndskrift sammenlignes to lokale aflæsninger med forskellig lysstyrke.</small>
    <button type="button" className="mkai-main" disabled={count<1||count>3} onClick={()=>{set(false);send(kind,false)}}>Læs på denne enhed</button></>}
   {pc&&<><small>Den gratis billedmodel på din egen pc kan også læse de valgte udsnit. De sendes til din Mit Køkken-server. Håndskrift læses to gange på pc’en.</small>
    <label className="mkai-check"><input type="checkbox" checked={yes} onChange={e=>set(e.target.checked)}/> Brug min pc til {count} udsnit denne gang</label>
    <button type="button" className={fridge?'mkai-main':''} disabled={!yes||count<1||count>3} onClick={()=>{set(false);send(kind,true)}}>Læs på min pc</button></>}
  </div>
 </details></>
}
type CaptureResult={data:Scan,images:string[],locations?:(PageLine|undefined)[]}
export function KitchenCheck({value,finish,cancel}:{value:CaptureResult,finish:(r:ReturnType<typeof decide>)=>void,cancel:()=>void}){
 return <KitchenReview data={value.data} excerpt={row=>{
  const box=value.locations?.[value.data.items.indexOf(row)]
  return box?<LineImage src={value.images[row.image]} box={box}/>:null
 }} source={i=><img alt={'Valgt udsnit '+(i+1)} src={value.images[i]}/>} finish={finish} cancel={cancel}/>
}

export function RecipeSources({initialQuery=''}:{initialQuery?:string}){
 const {go}=useKitchen()
 const [query,change]=useState(initialQuery.slice(0,160)),[expanded,expand]=useState(false)
 const terms=filters(query)
 const skip=terms.some(t=>t.toLowerCase().startsWith('uden '))
 const matches=localLinks(index,terms)
 return <div className="mkai-work">
  <h3>Find nye opskrifter</h3>
  <label>Søg i {index.length} danske opskriftslinks<input type="search" value={query} maxLength={160} placeholder="Fx pasta eller kylling" onChange={e=>{expand(false);change(e.target.value)}}/></label>
  <small>Listen filtreres på din enhed. Links åbner en anden hjemmeside. Tjek ingredienserne på siden, før du vælger retten.</small>
  {skip?<p role="status">Indekset indeholder kun stikord og kan ikke afgøre, om en råvare er udeladt. Tjek hele opskriften.</p>:
   <div role="status">{matches.length===0&&<p>Intet match. Prøv færre søgeord.</p>}
    {matches.slice(0,expanded?matches.length:5).map(r=><p className="mkai-dish" key={r.url}><a href={r.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"><ChefIcon name="source"/> {r.title}</a><small>{new URL(r.url).hostname.replace(/^www\./,'')}{r.minutes!==null?' · '+r.minutes+' min.':''}</small><button type="button" className="btn outline" onClick={()=>go('link',r.url)}>Hent opskrift</button></p>)}
    {matches.length>5&&<small><button type="button" className="mkai-link" aria-expanded={expanded} onClick={()=>expand(!expanded)}>{expanded?'Vis kun de første fem':'Vis alle '+matches.length+' opskriftslinks'}</button></small>}</div>}
  {query.trim()&&<details><summary>Søg videre på nettet</summary>
   <small>Åbn kun en kilde, hvis du vil sende »{query.trim()}« til den side. Brug gerne ét enkelt råvarenavn. Andre sider følger deres egne vilkår og filtre.</small>
   {sourceSearch(query).map(s=><p key={s.url} className="mkai-dish"><a href={s.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{s.title}</a></p>)}
  </details>}
  <small>Vælg Hent opskrift for at overføre linket til din kogebog.</small>
 </div>
}
export function KitchenFind({recipes,stock,open}:{recipes:Recipe[],stock:Stock[],open:(id:string)=>void}){
 const [active,toggle]=useState(false),[servings,setServings]=useState<number|null>(null)
 const matches=useMemo(()=>{
  if(!active)return []
  const index=inventory(stock)
  const usable=stock.filter(s=>s.confirmed&&s.amount!==null&&s.amount>0&&s.unit.trim()!=='')
  const known=inventory(usable)
  return rankDishes(recipes.filter(r=>!r.archived).map(r=>{
   const rows=requirements([r],[{id:r.id,recipeId:r.id,servings:servings||r.servings||1,date:''}])
   const checked=allocate(rows,known),all=allocate(rows,index)
   const priority=new Set(firstMatch(r,known).map(foodKey))
   return {id:r.id,title:r.title,serves:r.servings?(servings||r.servings):null,minutes:r.minutes,favorite:r.favorite,first:checked.filter(row=>row.used>0&&priority.has(foodKey(row.name))&&known.get(foodKey(row.name))?.some(s=>s.first&&s.unit===row.unit)).map(row=>row.name),
    unclear:!r.servings||r.ingredients.some(i=>i.uncertain||!i.name.trim()||i.amount===null),
    rows:checked.map((v,i)=>({...v,check:v.check||all[i].check||v.used!==all[i].used}))}
  })).slice(0,3)
 },[active,recipes,stock,servings])
 return <details className="mkai mkai-panel" onToggle={e=>toggle(e.currentTarget.open)}>
  <summary><ChefIcon name="recipe-search"/> Bedste match i dit køkken</summary>
  {active&&<div className="mkai-work">
   <small>Fra din filtrerede kogebog. Først tæller det, du har nok af, dernæst blandt andet »Brug først«, favoritter og tid.</small>
   <div className="mkai-bar">
    <strong role="status">{servings===null?'Opskriftens egne portioner':servings+(servings===1?' person':' personer')}</strong>
    <div className="mkai-choices">
     {servings===null?<button type="button" onClick={()=>setServings(2)}>Vælg antal personer</button>:<>
      <button type="button" aria-label="Færre personer" disabled={servings<=1} onClick={()=>setServings(servings-1)}>−</button>
      <button type="button" aria-label="Flere personer" disabled={servings>=99} onClick={()=>setServings(servings+1)}>+</button>
      <button type="button" className="mkai-link" onClick={()=>setServings(null)}>Nulstil</button>
     </>}
    </div>
   </div>
   {servings!==null&&<small>Antallet bruges kun til sammenligningen. Vælg også antal, når du åbner opskriften. Uden oprindeligt antal vises opskriftens egne mængder.</small>}
   {matches.length===0&&<p>Ingen lokale opskrifter matcher. Prøv færre filtre.</p>}
   {matches.map(m=><div key={m.id} className="mkai-dish">
    <strong>{m.title}{m.serves?' · '+m.serves+' pers.':' · ukendt antal'}{m.minutes!==null?' · '+m.minutes+' min.':''}</strong>
    <span>{m.complete?'Alle råvarer dækket':m.unclear||m.check.length?'Uafklaret dækning':m.rows.length?m.covered.length+' af '+m.rows.length+' råvarer dækket':'Ingen råvarer at sammenligne'}</span>
    {m.need.length>0&&<span>Du mangler {m.need.map(n=>fmt(n.amount,n.unit)+' '+n.name).join(', ')}.</span>}
    {m.check.length>0&&<span className="mkai-warn">Tjek hjemme · {m.check.map(n=>[n.name,fmt(n.amount,n.unit)].filter(Boolean).join(' ')).join(', ')}.</span>}
    {m.first.length>0&&<span>Brug først · {m.first.join(', ')} fra dit lager</span>}
    {m.covered.length>0&&<small>Bekræftet dækning · {m.covered.map(n=>n.name).join(', ')}</small>}
    {m.unclear&&<span>Tjek mængder og portioner i opskriften.</span>}
    <button type="button" onClick={()=>open(m.id)}>Åbn opskrift</button>
   </div>)}
   <RecipeSources/>
  </div>}
 </details>
}
