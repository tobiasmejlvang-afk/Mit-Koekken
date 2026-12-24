// Standardord fra køkkenet. Modellen skal selv have foreslået hvert erstatningsbogstav.
const vocabulary=new Set((
 'mælk kærnemælk sødmælk skummetmælk letmælk fløde piskefløde flødeskum flødeost cremefraiche yoghurt smør smørret margarine smørbar ost revet parmesan mozzarella skyr '+
 'æg ægget æggene æggeblommer æggehvider æggeblomme æggehvide hvider blommer gær sukker sukkeret flormelis rørsukker brun farin sirup honning vanilje vaniljesukker vaniljestang '+
 'olie olivenolie rapsolie eddike balsamico hvidvin rødvin kaffe vand varm varmt varme koldt kold lune lunken lunkent stuetemperatur '+
 'kage kager boller brød rugbrød havregryn grød rasp hvede hvedemel rugmel kartoffelmel majsstivelse bagepulver natron kakao chokolade marcipan glasur mandler mandelmel nødder hasselnødder valnødder kokosmel rosiner '+
 'dej dejen blandingen skålen skål gryde gryden pande panden bageplade bagepapir bradepande form formen ovnen ovn varmluft fryser køleskab køleskabet sauce suppe salat sovs '+
 'salt peber sennep paprika kanel kardemomme nelliker krydderier frisk persille dild basilikum timian oregano karry ingefær chili karse hvidløg rødløg forårsløg porre porrer tomater tomatpuré agurk kartofler kartoffel gulerod gulerødder squash spinat bønner ærter peberfrugt grønt grøntsager '+
 'jordbær hindbær blåbær bær frugt æble æbler pære pærer appelsin citron citronsaft citronskal saft skal revet ris pasta spaghetti kylling fisk laks hakket oksekød svinekød bacon kød '+
 'ægte groft fint hakkes hakkede snittes koges kogt koges opvarmes afkøles køles afkølet steges stegte vendes røres rørt bland blandes tilsæt tilsættes piskes pisket pisk hæld hældes ælt æltes hæve hæver hæves bages bagt bagning smøres smeltet smeltes lægges skær skæres skræl skrælles drysses skylles serveres servering smages fordeles sigtes '+
 'opskrift ingredienser fremgangsmåde portioner personer minutter sekunder timer grader spiseskefuld teskefuld stykker cirka derefter sammen ovenpå først inden efter under hele alle anden over lidt meget ikke eller indtil færdig igennem godt små store tynde tykke skiver tern strimler'
).split(' '))
export function danish(tokens){
 const raw=tokens.map(t=>t.c).join('')
 const revised=tokens.map(t=>t.c)
 let changed=0
 for(const m of raw.matchAll(/[a-zæøå]{4,}/giu)){
  const word=m[0].toLowerCase()
  if(vocabulary.has(word)||/\d/u.test(raw[m.index-1]||''))continue
  const i=Array.from(raw.slice(0,m.index)).length
  const possible=[]
  for(let j=0;j<word.length;j++){
   const t=tokens[i+j]
   if(!t||!t.alt||t.margin>2.65||!/^[a-zæøå]$/i.test(t.alt))continue
   const c=t.alt.toLowerCase(),candidate=word.slice(0,j)+c+word.slice(j+1)
   if(vocabulary.has(candidate))possible.push([i+j,t.c===t.c.toUpperCase()?c.toUpperCase():c])
  }
  if(possible.length===1){const [index,c]=possible[0];revised[index]=c;changed++}
 }
 return {raw:raw.trim(),text:revised.join('').trim(),changed}
}
export function flagFor(text,changed){
 const warnings=[]
 if(/[\d½¼¾⅓⅔°]|\b(?:dl|tsk|spsk|gram|kg|ml|min|grader)\b/iu.test(text))warnings.push('Tjek tal, brøker og enheder.')
 if(changed)warnings.push('Dansk ordforslag. Se også rå tekst.')
 return warnings.join(' ')||'Sammenlign med originalen.'
}
// Split offset header blocks only when a wide empty gap and different baselines agree.
export function splitBand(p,w,h,r){
 if(r.w<w*.55||r.h<18)return [r]
 const top=Math.max(0,Math.floor(r.y-r.h*.5)),end=Math.min(h,Math.round(r.y+r.h*.86))
 const cols=new Uint32Array(w)
 const lo=Math.floor(.035*w),hi=Math.floor(.965*w)
 for(let y=top;y<end;y++)for(let x=lo;x<hi;x++)if(p[(y*w+x)*4]<120)cols[x]++
 let first=-1,last=-1,from=0,to=0
 for(let x=lo;x<hi;x++){
  if(cols[x]<Math.max(2,.035*r.h))continue
  if(first<0)first=x
  if(last>=0&&x-last>to-from){from=last;to=x}
  last=x
 }
 if(to-from<w*.125||from-first<w*.11||last-to<w*.11)return [r]
 function block(x1,x2){
  let sum=0,n=0
  for(let y=top;y<end;y++)for(let x=x1;x<=x2;x++)if(p[(y*w+x)*4]<120){sum+=y;n++}
  if(n<.025*(x2-x1)*(end-top))return
  const center=sum/n,extra=Math.ceil(.14*r.h)
  const x=Math.max(0,x1-extra),y=Math.max(0,Math.floor(center-r.h*.52))
  return {x,y,w:Math.min(w,x2+extra)-x,h:Math.min(h,Math.ceil(center+r.h*.52))-y,center,invert:false}
 }
 const a=block(first,from),b=block(to,last)
 if(!a||!b||Math.abs(a.center-b.center)<.23*r.h)return [r]
 return a.center<b.center?[a,b]:[b,a]
}
