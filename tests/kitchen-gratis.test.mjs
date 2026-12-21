import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {begin,decide,parseScan,sourceSearch,localLinks,compareDevice,rankDishes,risk,readable} from '../src/koekken/ai/kitchen.ts'

const r=(text,alternative=null,image=0)=>({text,alternative,image,review:true,reasons:[]})
const scan=(items,kind='handwriting')=>({kind,items,warnings:[]})
const choose=value=>({value,state:'keep'})
const hand=scan([r('½ dl mælk','1½ dl mælk'),r('2 æg')])
test('Intet forhåndsvalg ved modstrid, og ingen genvej til lagring',()=>{
 assert.deepEqual(begin(hand),[{value:'',state:'open'},{value:'2 æg',state:'open'}])
 assert.throws(()=>decide(hand,begin(hand)))
 assert.throws(()=>decide(hand,[choose('1½ dl mælk')]))
 assert.throws(()=>decide(hand,[choose('[ulæseligt]'),choose('æg')]))
})
test('Bevarer råteksten ved rettelse og udeladelse',()=>{
 const a=decide(hand,[choose('1½ dl mælk'),{value:'',state:'omit'}])
 assert.equal(a.current,'1½ dl mælk\n')
 assert.equal(a.original,'½ dl mælk\n2 æg')
 assert.deepEqual(a.names,[])
})
test('Fire tegn på risiko og uklare passager',()=>{
 for(const s of ['½ tsk.','1,5 spsk.','180 °C','⅔ dl','2 æg','90 minutter'])assert.ok(risk(s))
 for(const s of ['[ulæseligt]','? dl','�',' '])assert.equal(readable(s),false)
 assert.ok(readable('Rør løg, ærter og skåret kål sammen.'))
})
test('Ens navne samles pr. vare. Pakke, mængde og dato kommer aldrig med',()=>{
 const a=decide(scan([r('Mælk'),r('mælk',null,1),r('Smør')],'fridge'),[choose('Mælk'),choose(' mælk '),choose('Smør')])
 assert.deepEqual(a.names,[{name:'Mælk',sources:[1,2]},{name:'Smør',sources:[1]}])
})
test('Forkert type, manglende foto, forkert indeks og tvungen godkendelse afvises',()=>{
 assert.throws(()=>parseScan(hand,'print',1))
 for(const i of [r('ost',null,1),{...r('ost'),review:false},{...r('ost'),text:7}])assert.throws(()=>parseScan(scan([i]),'handwriting',1))
 assert.throws(()=>parseScan(hand,'handwriting',0))
 assert.throws(()=>parseScan(scan([]),'handwriting',1))
 assert.ok(parseScan(hand,'handwriting',2).warnings.length)
})
test('Søgelinks sender ingen forespørgsel, når de bliver oprettet',()=>{
 const links=sourceSearch('kylling & løg?')
 assert.equal(links.length,4)
 assert.equal(new URL(links[0].url).searchParams.get('singred'),'kylling & løg?')
 assert.deepEqual(sourceSearch(' '),[])
})
test('Det lokale indeks er særskilt fra kogebogen. Fravalg kan ikke bevises med stikord',()=>{
 const data=JSON.parse(readFileSync(new URL('../src/koekken/ai/opskrifter.json',import.meta.url)))
 assert.equal(new Set(data.map(d=>d.url)).size,24)
 assert.ok(data.every(d=>['www.arla.dk','madensverden.dk'].includes(new URL(d.url).hostname)))
 const found=localLinks(data,['Stærk','Pasta','Under 30 min'])
 assert.ok(found.length)
 assert.ok(found.every(d=>d.minutes!==null&&d.minutes<30))
 assert.deepEqual(localLinks(data,['Uden nødder']),[])
 assert.deepEqual(localLinks([{title:'x',tags:[],minutes:10,url:'javascript:x'}],[]),[])
})
test('To lokale tekstsvar bevarer forskelle og manglende linjer på flere sider',()=>{
 const s=compareDevice('handwriting',['Dej\n½ dl mælk\n1 æg','Bages i 15 min.'],['Dej\n1½ dl mælk\n1 æg\nEn knivspids salt','Bages i 15 min.'],[])
 assert.equal(s.items[1].alternative,'1½ dl mælk')
 assert.equal(s.items[3].text,'En knivspids salt')
 assert.match(s.items[3].reasons[0],/anden/)
 assert.equal(s.items[4].image,1)
 assert.equal(begin(s)[1].value,'')
 assert.equal(compareDevice('print',['Rødgrød'],null,['Rødgrød']).items[0].reasons.length,1)
})
const covered={name:'Tomater',check:false,amount:0,unit:'g',total:400,used:400}
const dish=(id,rows,extra={})=>({id,title:id,rows,minutes:25,favorite:false,...extra})
test('Nul, delmængde, manglende enhed, ukendt og usikker er ikke dækket',()=>{
 for(const row of [{...covered,amount:250,used:150},{...covered,check:true},{...covered,total:null},{...covered,unit:''},{...covered,total:0},{...covered,used:0}]){
  assert.equal(rankDishes([dish('a',[row])])[0].complete,false)
 }
 assert.equal(rankDishes([dish('a',[])])[0].complete,false)
 assert.equal(rankDishes([dish('a',[covered],{unclear:true})])[0].complete,false)
})
test('Bekræftet lager før favoritter, derefter Brug først i lige kamp',()=>{
 const source=[dish('a',[covered],{favorite:true}),dish('b',[covered],{first:['tomater']}),dish('c',[{...covered,check:true}],{favorite:true,minutes:5})]
 assert.deepEqual(rankDishes(source).map(x=>x.id),['b','a','c'])
 assert.deepEqual(source.map(x=>x.id),['a','b','c'])
})
test('Uafklaret linje uden modstykke og tomt input kræver kontrol',()=>{
 const scan=compareDevice('handwriting',['Dej\n1 tsk. salt'],['Dej'],[])
 assert.equal(begin(scan)[1].value,'')
 assert.throws(()=>compareDevice('handwriting',[''],[''],[]))
 assert.equal(rankDishes([dish('tom',[]),dish('æg',[{...covered,amount:400,used:0}])])[0].id,'æg')
})
test('Adskil løg og hvidløg og medtag kun kendt tid under loftet',()=>{
 const links=['løg','hvidløg','løg i ovn','løg på grill'].map((title,i)=>({title,minutes:[12,10,null,30][i],url:'https://www.arla.dk/'+i,tags:[]}))
 assert.deepEqual(localLinks(links,['løg','Under 30 min']).map(d=>d.title),['løg'])
})
