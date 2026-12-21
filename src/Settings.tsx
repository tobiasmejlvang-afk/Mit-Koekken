import { useEffect, useRef, useState } from 'react'
import { B, Box, Head, Icon, Modal, stamp, useKitchen } from './ui'
import { download, read, validate } from './store'
import type { Snap } from './store'
import type { Data, Recipe } from './types'
import './settings.css'
import {KitchenArt} from './koekken/KitchenAssets'
import Connection from './Connection'

function Options({label, values, active, change}:{label:string,values:string[],active:string,change:(s:string)=>void}) {
  return <div role="group" aria-label={label} className="settings-options">
    {values.map(value=><button type="button" aria-pressed={value===active} key={value} onClick={()=>change(value)}>{value}</button>)}
  </div>
}

function HomeSettings() {
  const { d, put, go }=useKitchen()
  const themes:Record<string,string>={light:'Lyst',dark:'Mørkt',system:'System'}
  const links=[
    ['taste','taste-profile','Smags-DNA','Styrke, syre, hvidløg og konsistens'],
    ['automation','sliders-horizontal','Automatik','Vælg, hvornår Køkkenchefen skal spørge.'],
    ['backup','archive','Data og backup','Gem en kopi af opskrifter og billeder.'],
    ['connection','cloud','Forbindelser og privatliv','Synkronisering, AI og tilladelser'],
  ]
  return <>
    <Head title="Indstillinger" parent="home"/>
    <div className="split">
      <Box title="Mit køkken">
        {links.map(([page,icon,title,sub])=><button type="button" className="line settings-link" key={page} onClick={()=>go(page)}>
          <span className="tileIcon"><Icon name={icon}/></span>
          <span><strong>{title}</strong><small>{sub}</small></span><Icon name="chevron-right" size={18}/>
        </button>)}
      </Box>
      <div className="stack">
        <Box title="Udseende"><div className="stack">
          <div className="between"><strong>Tema</strong><span className="pill">{themes[d.theme]||'System'}</span></div>
          <Options label="Tema" active={themes[d.theme]||'System'} values={Object.values(themes)}
            change={v=>put({theme:Object.keys(themes).find(k=>themes[k]===v)||'system'})}/>
        </div></Box>
        <Box title="Ved komfuret">
          {[
            ['wake','Hold skærmen tændt','Under madlavning, hvis enheden tillader det.'],
            ['speak','Læs trin højt','Start oplæsning, når du går til et nyt trin.'],
          ].map(([key,title,desc])=><label key={key} className="line settings-tick">
            <span>{title}<small>{desc}</small></span>
            <input type="checkbox" checked={d.mode[key]==='on'} onChange={e=>put({mode:{...d.mode,[key]:e.target.checked?'on':'off'}})}/>
          </label>)}
        </Box>
        <div className="callout"><strong>På denne enhed</strong><p>Du kan åbne kogebogen og indkøbslisten uden internet efter første indlæsning.</p></div>
      </div>
    </div>
  </>
}

function Taste() {
  const { d, put }=useKitchen()
  const [values,set]=useState(d.preferences)
  const [before,remember]=useState<Data['preferences']>()
  const latest=d.recipes.filter(r=>!r.demo&&!r.archived&&r.notes.trim()).sort((a,b)=>b.updated-a.updated)[0]
  useEffect(()=>set(d.preferences),[d.preferences])
  async function save(next:Data['preferences'],message:string) {
    if(await put({preferences:next}, message))set(next)
  }
  return <>
    <Head title="Mit Smags-DNA" parent="settings"/>
    <div className="split">
      <Box title="Sådan kan jeg lide det"><div className="stack">
        {[
          ['Styrke','Mild','Stærk'],['Syre','Rund','Frisk'],['Hvidløg','Et strejf','Masser'],['Konsistens','Let','Cremet'],
        ].map(([name,low,high])=>{
          const value=values[name]||0
          const text=value?value+' af 5':'Ikke vurderet'
          return <div key={name}>
            <label>
              <span className="between"><strong>{name}</strong><span>{text}</span></span>
              <input aria-label={name} type="range" min={0} max={5} value={value} aria-valuetext={text} onChange={e=>{
                const next={...values,[name]:Number(e.target.value)}
                if(!next[name]) delete next[name]
                set(next)
              }} className="taste-scale"/>
            </label>
            <div className="between"><small>0 · Ukendt</small><small>1 · {low}</small><small>5 · {high}</small></div>
          </div>
        })}
        <div className="between">
          <B icon="check" c="primary" on={()=>{remember(undefined);void save(values,'Din smagsprofil er gemt.')}}>Gem min profil</B>
          {before?<B c="bare" icon="undo-2" on={()=>{void save(before,'Smagsprofilen er gendannet.');remember(undefined)}}>Fortryd nulstilling</B>
            :<B c="bare" on={()=>{remember(values);void save({},'Smagsprofilen er nulstillet.')}}>Nulstil profil</B>}
        </div>
      </div></Box>
      <div className="stack">
        <Box title="Senest redigeret med note">{latest?<div className="stack">
          <p className="serif settings-note">{latest.notes}</p>
          <small>{latest.title}</small><div><B to="version" id={latest.id} icon="sparkles">Tilpas min version</B></div>
        </div>:<div className="mk-info"><KitchenArt name="notebook" size={92}/><div>Gem en note til en af dine opskrifter, så du kan se den her.</div></div>}</Box>
        <div className="callout"><strong>Dine valg tæller</strong><p>Træk helt til venstre for at fjerne en vurdering. Gem, når profilen passer dig.</p>
          <B to="automation" c="bare" icon="sliders-horizontal">Vælg automatik</B></div>
      </div>
    </div>
  </>
}

function Automation() {
  const { d, put }=useKitchen()
  const options=['Automatisk','Spørg mig','Manuel']
  return <>
    <Head parent="settings" title="Automatik"/>
    <div className="split">
      <Box title="Køkkenchefens opgaver"><div className="stack">
        {[
          ['Køkkenchefen','Hjælp med opskrifter og forslag.'],
          ['Køleskab','Træk brugte råvarer fra lageret efter madlavning.'],
          ['Køleskabsdomino','Tilpas ugens ulåste måltider.'],
          ['Indkøb','Saml varer fra de valgte opskrifter.'],
          ['Smags-DNA','Brug mine vurderinger i forslag.'],
        ].map(([name,desc])=><div key={name}>
          <strong>{name}</strong><small className="settings-explain">{desc}</small>
          <Options label={name} values={options} active={options.includes(d.mode[name])?d.mode[name]:'Spørg mig'} change={mode=>put({mode:{...d.mode,[name]:mode}},'Indstilling gemt')}/>
        </div>)}
      </div></Box>
      <div className="stack">
        <Box title="Hvem bestemmer?"><div className="stack">
          {['Køkkenchefen udfører opgaven. Du kan se og fortryde ændringen.','Du ser forslaget og godkender det først.','Du starter selv opgaven, når du har brug for den.'].map((desc,i)=>
            <div key={desc}><strong>{options[i]}</strong><p>{desc}</p></div>)}
        </div></Box>
        <div className="callout"><strong>Billeder og lyd</strong><p>Som standard læses billeder på enheden. På en privat pc kræver hver billedsending dit samtykke. Browserens talegenkendelse kan bruge en ekstern tjeneste.</p>
          <B c="bare" to="connection" icon="shield-check">Se privatliv</B></div>
      </div>
    </div>
  </>
}

function countPhotos(d:Data) {
  function count(r:Recipe) {
    return r.photos.length+(r.sourceImages?.length||0)+r.steps.reduce((n,step)=>n+step.photos.length,0)
  }
  return [...d.recipes,...d.drafts].reduce((n,r)=>n+count(r),0)
}
function Summary({data}:{data:Data}) {
  return <div>
    {[
      ['Opskrifter inkl. arkiv',data.recipes.length],['Kladder',data.drafts.length],
      ['Billeder med kilder',countPhotos(data)],['Varer på lager',data.stock.length],
      ['Måltider',data.meals.length],['Egne indkøb',data.manual.length],
    ].map(([title,count])=><div className="line" key={title}><span>{title}</span><b>{count}</b></div>)}
    {data.cook&&<p>Under tilberedning · {data.cook.recipe.title}, trin {data.cook.step+1}</p>}
  </div>
}

function Backup() {
  const { d, put }=useKitchen()
  const [history,list]=useState<Snap[]>([])
  const [preview,show]=useState<Snap>()
  const [error,setError]=useState('')
  const [busy,working]=useState(false)
  const file=useRef<HTMLInputElement>(null)
  useEffect(()=>{read<Snap[]>('history').then(h=>list(h||[])).catch(()=>setError('Historikken kunne ikke åbnes. Eksportér din nuværende kopi.'))},[d.updated])
  const open=(s:Snap)=>{
    setError('')
    try { show({...s,data:validate(s.data)}) }
    catch { setError('Kopien er ufuldstændig eller bruger et ukendt format. Vælg en anden kopi. Intet er ændret.') }
  }
  async function inspect(f:File) {
    setError('')
    if(!f.name.toLowerCase().endsWith('.json')||!f.size||f.size>256*1024*1024) {
      setError('Vælg en JSON-kopi på højst 256 MiB. Intet er ændret.');return
    }
    working(true)
    try { open({title:f.name,time:f.lastModified,data:JSON.parse(await f.text())}) }
    catch { setError('Filen kunne ikke læses som JSON. Vælg en anden backupfil. Intet er ændret.') }
    finally {working(false)}
  }
  async function restore(snap:Snap) {
    working(true)
    const ok=await put({...snap.data,cook:snap.data.cook},'Din kopi er gendannet.','Før gendannelse')
    working(false)
    show(undefined)
    if(!ok)setError('Gendannelse fejlede. Kontrollér ledig plads og prøv igen.')
  }
  return <>
    <Head title="Data og backup" parent="settings"/>
    <div className="split">
      <Box title="Din kogebog"><div className="stack">
        <div className="between"><b>{d.updated?stamp(d.updated):'Ny kogebog'}</b><span className="pill">Lokal kopi · Format {d.version}</span></div>
        <Summary data={d}/>
        <div className="row">
          <B c="primary" icon="download" on={()=>download(d)}>Eksportér til fil</B>
          <B icon="upload" disabled={busy} on={()=>file.current?.click()}>Vælg backupfil</B>
          <input ref={file} type="file" hidden accept="application/json,.json" aria-label="Vælg backupfil" onChange={e=>{
            const f=e.target.files?.[0]
            e.target.value=''
            if(f)void inspect(f)
          }}/>
        </div>
        {busy&&<p role="status">Arbejder med kopien…</p>}
        {error&&<p role="alert" className="callout warn">{error}</p>}
        <small>En lokal kopi kan gå tabt, hvis enhedens data slettes. Gem også filen et sikkert sted. Filen indeholder originalfotos og noter i ukrypteret form.</small>
      </div></Box>
      <div className="stack">
        <Box title="Historik">
          <p>Her ligger op til fem lokale kopier. Appen gemmer automatisk ved ændringer med cirka 15 minutters mellemrum og før gendannelse.</p>
          {history.length===0&&<small>Der er endnu ingen ældre kopier.</small>}
          {history.map((s,i)=><button type="button" key={s.time+'-'+i} className="line settings-link" onClick={()=>open(s)}>
            <span><b>{stamp(s.time)} · {s.title}</b><small>{s.data.recipes.length} opskrifter · {countPhotos(s.data)} billeder</small></span>
            <Icon name="archive"/>
          </button>)}
        </Box>
        <Box title="På flere enheder"><div className="stack"><p>Brug samme private køkkenkode på dine enheder for at synkronisere automatisk. Du kan også overføre en backupfil.</p>
          <div><B to="connection" icon="cloud">Forbindelser</B></div></div></Box>
      </div>
    </div>
    {preview&&<Modal title="Gendan en kopi" close={()=>!busy&&show(undefined)}>
      <b>{preview.title} · {stamp(preview.time)} · Format {preview.data.version}</b>
      <Summary data={preview.data}/>
      <div className="callout"><p>Denne kopi erstatter alt på enheden, også kladder, indkøb og igangværende madlavning. Din nuværende kopi gemmes først i historikken.</p></div>
      <div className="row">
        <B c="primary" icon="backup-restore" disabled={busy} on={()=>restore(preview)}>Gendan denne kopi</B>
        <B icon="download" on={()=>download(preview.data)}>Hent som fil</B><B c="bare" disabled={busy} on={()=>show(undefined)}>Annuller</B>
      </div>
    </Modal>}
  </>
}

export default function Settings(){
  const {page}=useKitchen()
  switch(page){
    case 'taste':return <Taste/>
    case 'automation':return <Automation/>
    case 'connection':return <Connection/>
    case 'backup':return <Backup/>
    default:return <HomeSettings/>
  }
}
