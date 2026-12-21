import type {Recipe,Stock} from '../types.ts'
import {foodKey,lower} from '../domain/units.ts'
import {matches} from '../domain/search.ts'

// Namespaces stay separate: e.g. "leftovers" is both art and a symbol.
export const art = {
  "pot": "Simregryde",
  "book": "Kogebog",
  "basket": "Indkøbskurv",
  "scale": "Køkkenvægt",
  "board": "Skærebræt",
  "bowl": "Røreskål",
  "fridge": "Køleskab",
  "plan": "Madplan",
  "leftovers": "Rester",
  "pantry": "Kolonialvarer",
  "timer": "Minutur",
  "pasta": "Tomatpasta",
  "basil": "Basilikum",
  "pan": "Stegepande",
  "rolling-pin": "Kagerulle",
  "butter": "Mælk og smør",
  "pie": "Hindbærtærte",
  "coffee": "Kaffepause",
  "tomato": "Tomater",
  "lemon": "Citroner",
  "bread": "Surdejsbrød",
  "carrot": "Gulerødder",
  "chilli": "Chili og hvidløg",
  "mushroom": "Champignon",
  "kitchen-chef": "Køkkenchefen",
  "recipe-camera": "Opskriftskamera",
  "notebook": "Smagsnoter",
  "shopping-pad": "Indkøbsliste",
  "carrot-soup": "Gulerodssuppe",
  "frikadeller": "Frikadeller"
} as const
export const badges = {
  "favorite": "Favorit",
  "my-recipe": "Min version",
  "quick": "Hurtig ret",
  "spicy": "Stærk",
  "use-first": "Brug først",
  "stock": "På lager",
  "check-home": "Tjek hjemme",
  "box": "Til i morgen"
} as const
export const actions = {
  "scan-fridge": "Scan køleskab",
  "scan-recipe": "Scan opskrift",
  "scan-barcode": "Stregkode",
  "scan-focus": "Nærbillede",
  "check-label": "Tjek etiketten",
  "pantry": "Kolonialvarer",
  "freezer": "Fryser",
  "leftovers": "Gem rester",
  "use-first": "Brug først",
  "best-before": "Bedst før",
  "portion": "Portioner",
  "taste-note": "Smagsnote",
  "recipe-copy": "Min version",
  "book-add": "Tilføj opskrift",
  "book-heart": "Favoritopskrifter",
  "match-recipe": "Hvad kan jeg lave?",
  "meal-plan": "Madplan",
  "lock-meal": "Lås måltid",
  "domino": "Køleskabsdomino",
  "swap-meal": "Byt måltid",
  "basket-add": "På indkøbslisten",
  "shopping-list": "Indkøbsliste",
  "check-home": "Tjek hjemme",
  "timers": "Flere timere"
} as const
export const extraActions = {
  "import-file": "Billeder og PDF",
  "paste-text": "Indsæt tekst",
  "photo-add": "Tilføj billede",
  "recipe-draft": "Opskriftskladde",
  "duplicate-review": "Mulig dublet",
  "fixed-amount": "Fast mængde",
  "amount-detail": "Hvorfor denne mængde?",
  "read-step": "Læs trin op",
  "voice-commands": "Stemmestyring",
  "screen-awake": "Hold skærmen tændt",
  "taste-profile": "Mit Smags-DNA",
  "backup-restore": "Gendan sikkerhedskopi"
} as const
export type ArtId=keyof typeof art
export type BadgeId=keyof typeof badges

// Only whole Danish words. These tables never alter quantities or inventory keys.
export const foods = {
 tomato:'tomat tomater cherrytomat cherrytomater', chilli:'chili chilier chilipeber chiliflager',
 garlic:'hvidløg hvidløgsfed', onion:'løg rødløg forårsløg skalotteløg',
 lemon:'citron citroner citronskal citronsaft', mushroom:'champignon champignoner svamp svampe portobello',
 broccoli:'broccoli', pepper:'peberfrugt peberfrugter', potato:'kartoffel kartofler',
 avocado:'avocado avocadoer', peas:'ært ærter', herbs:'krydderurt krydderurter basilikum dild rosmarin timian mynte persille koriander purløg',
 berries:'bær jordbær hindbær blåbær brombær', bread:'brød rugbrød surdejsbrød franskbrød',
 cheese:'ost parmesan parmesanost feta mozzarella cheddar', butter:'smør',
 pasta:'pasta spaghetti penne fusilli rigatoni', rice:'ris basmatiris jasminris grødris risottoris',
 chicken:'kylling kyllingebryst kyllingebryster kyllingefilet kyllingefileter kyllingelår',
 shrimp:'reje rejer tigerrejer', oil:'olie olivenolie rapsolie solsikkeolie',
 salt:'salt havsalt flagesalt', honey:'honning', chocolate:'chokolade'
} as const
export const tools = {
 knife:'kniv kokkekniv kniven', 'cutting-board':'skærebræt skærebrættet', whisk:'piskeris piskeriset',
 'rolling-pin':'kagerulle kagerullen', spatula:'paletkniv paletkniven', ladle:'suppeske øse øsen',
 'frying-pan':'pande panden stegepande stegepanden', oven:'ovn ovnen', stove:'komfur komfuret kogeplade kogepladen',
 microwave:'mikroovn mikroovnen mikrobølgeovn mikrobølgeovnen', 'air-fryer':'airfryer airfryeren',
 blender:'blender blenderen stavblender', 'stand-mixer':'røremaskine røremaskinen',
 'measuring-jug':'målebæger målebægeret litermål', 'measuring-spoon':'måleske måleskeen',
 grater:'rivejern rivejernet', colander:'dørslag dørslaget si sien', 'mixing-bowl':'røreskål røreskålen skål skålen',
 knead:'ælt æltes', simmer:'simre simrer småsimre', stir:'rør omrør omrøring',
 grill:'grill grillen grilles', 'oven-mitt':'ovnhandske ovnhandsker grydelap grydelapper',
 'kitchen-timer':'minutur minuturet køkkenur timeren'
} as const
export type KitchenIconName=keyof typeof extraActions|keyof typeof actions|keyof typeof foods|keyof typeof tools
function index<T extends Record<string,string>>(table:T){
 const lookup=new Map<string,keyof T>()
 for(const k in table)for(const word of table[k].split(' '))lookup.set(word,k)
 return lookup
}
const foodByWord=index(foods), toolByWord=index(tools)
const words=(s:string):string[]=>lower(s).match(/[\p{L}]+/gu)??[]
export function foodIcon(s:string) {
 const key=foodKey(s)
 const labels=words(key).filter(word=>!['frisk','friske','friskt','hakket','hakkede','tørret','tørrede','frosne','frossen','rød','grøn','gul','sorte','modne','mørk','lys','revet','økologisk','økologiske','usaltet','saltet','store','små','ekstra','jomfru','fed'].includes(word))
 return labels.length===1?foodByWord.get(labels[0]):undefined
}
export function stepIcons(text:string){
 const found=new Set<keyof typeof tools>()
 for(const word of words(text)){
  const id=toolByWord.get(word)
  if(id)found.add(id)
 }
 return [...found].slice(0,3)
}

// Full words in the title or collection name, not a garnish somewhere in the recipe.
const topics:Partial<Record<ArtId,string>>={
 'carrot-soup':'gulerodssuppe gulerodssuppen','frikadeller':'frikadeller frikadelle',
 pie:'tærte hindbærtærte æbletærte jordbærtærte bærtærte', pasta:'pasta spaghetti tomatpasta pastaret',
 coffee:'kaffe kaffepause cappuccino espresso', bread:'brød surdejsbrød surdej landbrød',
 pot:'gryderet simreret suppe tomatsuppe grøntsagssuppe', bowl:'bagning kagedej bolledej',
 'rolling-pin':'kagerulle mørdej tærtedej butterdej', pan:'spejlæg pandestegning omelet',
 board:'snitteteknik skærebræt snitning', basil:'basilikum basilikumpesto',
 butter:'smør mælk mejeri mejerivarer', tomato:'tomat tomater tomatsalat tomatsauce',
 lemon:'citron citroner citronfromage', carrot:'gulerod gulerødder gulerodssalat',
 chilli:'chili chiliolie chilisauce', mushroom:'champignon champignoner svamp svampe svampesuppe svamperisotto',
 leftovers:'rester restemad', pantry:'kolonial kolonialvarer'
}
const topicByWord=index(topics)
export function recipeArt(title:string):ArtId {
 const tokens=words(title)
 const negative=tokens.indexOf('uden')
 for(const w of negative<0?tokens:tokens.slice(0,negative)){
  const id=topicByWord.get(w)
  if(id)return id
 }
 return 'book'
}
export function recipeBadge(r:Recipe):BadgeId|undefined{
 if(r.favorite)return 'favorite'
 if(r.originalId&&r.originalId!==r.id)return 'my-recipe'
 if(matches(r,['stærk']))return 'spicy'
 if(matches(r,['hurtig']))return 'quick'
}
export function stockBadge(s:Stock):BadgeId|undefined{
 if(s.amount===0)return
 if(!s.confirmed||s.amount===null||!s.unit.trim())return 'check-home'
 if(s.amount>0)return s.first?'use-first':'stock'
}
