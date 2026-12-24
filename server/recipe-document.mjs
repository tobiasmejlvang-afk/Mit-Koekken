const entities = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', frac12: '½', frac14: '¼', frac34: '¾',
  aelig: 'æ', AElig: 'Æ', oslash: 'ø', Oslash: 'Ø', aring: 'å', Aring: 'Å', deg: '°', ndash: '–', hellip:'…', shy:'', rsquo:'’',eacute:'é',bull:'•',
}
function plain(value) {
  if (typeof value !== 'string' || value.length > 10000) return ''
  return value.replace(/<\/?(?:strong|span|b|i|em|a|u|sup|sub)\b[^<>]{0,256}>/gi, '').replace(/<[^<>]{0,300}>/g, ' ')
    .replace(/&(#x[a-fA-F0-9]{1,6}|#\d{1,7}|[a-zA-Z0-9]{1,10});/g, (entity, name) => {
      if (Object.hasOwn(entities, name)) return entities[name]
      const code = name.startsWith('#x') ? parseInt(name.slice(2), 16) : Number(name.slice(1))
      return name[0] === '#' && code > 31 && code <= 0x10ffff ? String.fromCodePoint(code) : entity
    })
    .replace(/\s+/g, ' ').trim()
}

function duration(value) {
  const parts = /^PT(?:(\d{1,3})H)?(?:(\d{1,4})M)?(?:(\d{1,3})S)?$/i.exec(plain(value))
  return parts ? Number(parts[1] || 0) * 60 + Number(parts[2] || 0) + Math.ceil(Number(parts[3] || 0) / 60) : 0
}

function lines(data, depth = 0) {
  if (depth > 8) return []
  if (Array.isArray(data)) return data.slice(0, 300).flatMap(item => lines(item, depth + 1))
  if (data&&typeof data==='object') return lines(data.itemListElement || data.text || data.name || data.value || data.item, depth + 1)
  if (typeof data !== 'string') return []
  return data.split(/\r?\n|<br\s*\/?>|<\/(?:p|li)\s*>/i).slice(0, 300).map(plain).filter(Boolean)
}


// Separate the structured fields from the readable source. Never execute site scripts.
function recipe(node, via) {
  const title=plain(node.name)
  const ingredients=lines(node.recipeIngredient||node.ingredients)
  const steps=lines(node.recipeInstructions)
  if(!title||!ingredients.length||!steps.length)return
  const amounts=[node.recipeYield].flat().filter(x=>typeof x==='string'||typeof x==='number').map(x=>plain(String(x)))
  const amount=amounts.find(s=>/^\d+ *[A-Za-zæøå]/i.test(s))||amounts[0]||''
  const servings=Number(/^(?:ca\.?\s*)?(\d{1,3})(?:\s*(?:person(?:er)?|pers\.?|portioner|portions?|servings?|people|voksne))?$/i.exec(amount)?.[1])||null
  const prep=duration(node.prepTime)||null
  const minutes=duration(node.totalTime)||(prep||0)+duration(node.cookTime)||null
  const yieldText=servings?servings+' personer':amount
  const text=[title,yieldText,minutes&&minutes+' minutter','Ingredienser',...ingredients,'Fremgangsmåde',...steps].filter(Boolean).join('\n')
  if(text.length>50000||title.length>300||ingredients.length>300||steps.length>300)return
  return {text,recipe:{title,servings,minutes,prep,amount,ingredients,steps,via}}
}
function structured(root){
  const pending=[root], matches=[]
  let visited=0
  while(pending.length&&++visited<=10000){
    const value=pending.pop()
    if(!value||typeof value!=='object')continue
    if([value['@type']].flat().some(t=>typeof t==='string'&&/(?:^|\/|:)Recipe$/i.test(t))) {
      const match=recipe(value,'JSON-LD')
      if(match)matches.push(match)
      continue
    }
    const children=Array.isArray(value)?value:Object.values(value)
    for(let i=children.length-1;i>=0&&pending.length<10000;i--)if(children[i]&&typeof children[i]==='object')pending.push(children[i])
  }
  return matches
}
function attr(tag,key){
  const v=new RegExp('\\s'+key+'\\s*=\\s*(?:"([^"]*)"|\\x27([^\\x27]*)\\x27|([^\\s>]+))','i').exec(tag)
  return v? v[1]??v[2]??v[3] : ''
}
// A bounded, non-rendering tokenizer for Schema.org microdata. Ignore publisher,
// comment, nutrition and other nested names. Preserve paragraph and list breaks.
function microdata(doc){
  const start=doc.search(/\sitemtype\s*=\s*['"]?https?:\/\/schema\.org\/Recipe(?:['"\s>]|$)/i)
  if(start<0)return []
  const html=doc.slice(doc.lastIndexOf('<',start)).replace(/<!--[\s\S]*?-->|<(script|style|template|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'')
  const re=/<(\/?)([a-z][\w:-]*)\b[^<>]{0,4096}>/ig
  const node={recipeIngredient:[],recipeInstructions:[]}
  let item,rank=0,depth=0,parent='',last=0,count=0
  const consume=(prop,text,tag)=>{
    if(prop==='recipeingredient'||prop==='ingredients')node.recipeIngredient.push(plain(text))
    else if(prop==='recipeinstructions')node.recipeInstructions.push(...lines(text))
    else if(prop==='name'){
      const score=/^h[12]$/.test(tag)?3:tag==='meta'?2:1
      if(score>rank&&plain(text)){node.name=plain(text);rank=score}
    }else if(prop)node[({totaltime:'totalTime',cooktime:'cookTime',preptime:'prepTime',recipeyield:'recipeYield'})[prop]]=plain(text)
  }
  for(let m;(m=re.exec(html))&&++count<80000;){
    const [tag,end,raw]=m,t=raw.toLowerCase()
    if(!parent)parent=t
    if(t===parent)depth+=end?-1:1
    if(item){
      if(t===item.tag){
        if(!end)item.level++
        else if(!--item.level){
          consume(item.prop,html.slice(last,m.index),t);item=null
        }
      }
    }else if(!end&&/itemprop/i.test(tag)){
      const prop=attr(tag,'itemprop').toLowerCase()
      if(/^(name|recipeingredient|ingredients|recipeinstructions|recipeyield|totaltime|cooktime|preptime)$/.test(prop)){
        const value=attr(tag,'content')||attr(tag,'datetime')
        if(value)consume(prop,value,t)
        else if(!/^(meta|img|link|input|br|hr)$/.test(t)){item={tag:t,prop,level:1};last=re.lastIndex}
      }
    }
    if(!depth)break
  }
  const stat=(name)=>plain(new RegExp('recipe-stat-label[^>]*>'+name+'\\s*</span>\\s*<strong[^>]*>([^<]{1,60})','i').exec(html)?.[1])
  const amount=stat('Antal')
  if(/^\d/.test(amount))node.recipeYield=amount
  const total=/^(?:(\d+)\s*t(?:imer)?\.?\s*)?(?:(\d+)\s*min)/i.exec(stat('Tid i alt'))
  if(total)node.totalTime='PT'+(Number(total[1]||0)*60+Number(total[2]))+'M'
  return [recipe(node,'Mikrodata')].filter(Boolean)
}
// Public Inertia recipe pages, including Spis Bedre. Never extract locked content.
function embedded(html){
  const raw=/\sdata-page="([^"]+)"/i.exec(html)?.[1]
  if(!raw||raw.length>2000000)return []
  const p=JSON.parse(raw.replace(/&quot;/g,'"').replace(/&#0?39;/g,"'").replace(/&gt;/g,'>').replace(/&lt;/g,'<').replace(/&amp;/g,'&')).props?.recipe
  if(!p||p.is_password_protected||!p.is_published)return []
  const recipeIngredient=p.grouped_ingredients.flatMap(group=>[group.title&&group.title+':',...group.ingredients.map(i=>{
    const inflect=(data,mode)=>data?.[(mode==='plural'||mode==='default'&&i.amount>1)?'name_plural':'name_singular']||data?.name_singular
    return [i.amount!=null?String(i.amount).replace('.',','):'',i.unit?.abbreviation||inflect(i.unit,i.unit_inflection),i.prefix,inflect(i.ingredient,i.ingredient_inflection),i.suffix].filter(Boolean).join(' ')
  })].filter(Boolean))
  const recipeInstructions=p.grouped_instructions.flatMap(g=>g.instructions.map(s=>s.instruction))
  const recipeYield=[p.serving_size,p.serving_size_type?.name_plural].filter(Boolean).join(' ')
  return [recipe({name:p.title,recipeIngredient,recipeInstructions,recipeYield,totalTime:'PT'+p.total_time+'M'},'Opskriftsfelter')].filter(Boolean)
}
function* scripts(html) {
  const open = /<script\b([^<>]{0,4096})>/ig
  const close = /<\/script\s*>/ig
  for (let match; (match = open.exec(html));) {
    close.lastIndex = open.lastIndex
    const end = close.exec(html)
    if (!end) break
    if (/\btype\s*=\s*["']?application\/ld\+json(?:['";\s]|$)/i.test(plain(match[1]))) yield html.slice(open.lastIndex, end.index)
    open.lastIndex = close.lastIndex
  }
}


export function parseDocument(doc,json=false){
  const found=[]
  for(const raw of json?[doc]:scripts(doc)){
    try{found.push(...structured(JSON.parse(raw.trim().replace(/^<!--|-->$/g,''))))}catch{continue}
    if(found.length>4)break
  }
  if(!found.length&&!json)found.push(...microdata(doc))
  if(!found.length&&!json)try{found.push(...embedded(doc))}catch{/* Unrecognised website data */}
  if(!found.length)return null
  return {...found[0],multiple:new Set(found.map(r=>r.recipe.title)).size>1}
}
