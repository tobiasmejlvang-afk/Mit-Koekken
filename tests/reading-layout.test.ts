import test from 'node:test'
import assert from 'node:assert/strict'
import {pageOrder,parsePageSelection} from '../src/scanner/layout.ts'
import {begin,compareDevice,decide} from '../src/koekken/ai/kitchen.ts'

test('Valg fra en stor kogebog bevarer rækkefølge og afviser for mange sider',()=>{
 assert.deepEqual(parsePageSelection('12–14, 14, 2',20,8),[12,13,14,2])
 for(const input of ['0','2-1','25','-2','3.5','2,','1-18',''])assert.throws(()=>parsePageSelection(input,20,8))
})
const token=(s:string,x:number,y:number,w=85,h=12)=>({s,x,y,w,h})
test('Tekstlag fra to spalter læses hver for sig, selv ved blandet tegningsrækkefølge',()=>{
 const r=pageOrder([
  token('Fremgangsmåde',295,142),token('2. Bag i ovnen',295,207),
  token('Melboller',40,36),token('1. Rør dejen',295,170),token('20 g gær',40,172),
  token('Ingredienser',40,142),token('500 g mel',40,195)
 ],600,820)
 assert.ok(r.columns)
 assert.equal(r.text,'Melboller\nIngredienser\n20 g gær\n500 g mel\nFremgangsmåde\n1. Rør dejen\n2. Bag i ovnen')
 assert(r.lines.every(l=>l.y<1&&l.y>=0&&l.h>0))
})
test('En bred tabel med tal og vare forbliver én liste. Få tegn udløser billedlæsning',()=>{
 const result=pageOrder([token('1½ dl',10,140),token('mælk',270,141),token('100 g',10,151),token('mel',270,151)],450,670)
 assert.equal(result.columns,false)
 assert.equal(result.text,'1½ dl mælk\n100 g mel')
 assert(pageOrder([token('1',12,18)],500,700).sparse)
})
test('Oversete ord forskyder ikke linjer med forskellige tal i håndskrift',()=>{
 const s=compareDevice('handwriting',['Dej\n½ dl mælk\n1 tsk. salt\nBag ved 180 °C'],['Dej\n2 æg\n1½ dl mælk\n1 spsk. salt\nBag ved 160 °C'],[])
 assert.equal(s.items.length,5)
 assert.equal(s.items[2].alternative,'1½ dl mælk')
 assert.equal(s.items[3].alternative,'1 spsk. salt')
 assert.equal(s.items[4].alternative,'Bag ved 160 °C')
 assert.deepEqual(begin(s).map(a=>a.value),['Dej','','','',''])
 assert.throws(()=>decide(s,begin(s)))
})
