import test from 'node:test'
import assert from 'node:assert/strict'
import {collectLabels,quantityValue,quantityText} from '../src/scanner/labels.ts'
test('Etiketter og kontrolfelter bevarer tusinder, decimaler og tomme mængder',()=>{
  for(const n of [null,0,0.125,1.5,1000,1200,1234.5,12000]){
    assert.equal(quantityValue(quantityText(n)),n)
  }
  assert.equal(quantityValue('1.000'),1000)
  assert.equal(quantityValue('1.200,50'),1200.5)
  assert.ok(Number.isNaN(quantityValue('1e3')))
  assert.ok(Number.isNaN(quantityValue('0x15')))
  assert.deepEqual(collectLabels(['1.000 ml mælk\n1000 g mel\n1,5 l fløde']).map(x=>x.pack),[1000,1000,1.5])
  assert.deepEqual(collectLabels(['1.5 l mælk'],true).map(x=>[x.name,x.pack]),[['mælk',1.5]])
})
test('Mælk på to billeder bliver ét forslag og har kun en pakningsstørrelse',()=>{
  const milk=collectLabels(['SØDMÆLK\n1 L','Letmælk 1 l'])
  assert.equal(milk.length,1)
  assert.deepEqual(milk[0].sources,[1,2])
  assert.equal(milk[0].pack,1)
  assert.equal(milk[0].unit,'l')
  assert.equal('amount' in milk[0],false)
})
test('Forskellige pakningsstørrelser kan ikke automatisk samles',()=>{
  const [milk]=collectLabels(['Mælk 500 ml','Mælk 1 l'])
  assert.equal(milk.pack,null)
})
test('Pakningsstørrelser og fødevarer kommer fra læselig tekst',()=>{
  const food=collectLabels(['Skæreost 250g\n250 ML piskefløde\n01-12-2030\nHvidløg\nMeget saltet'])
  assert.deepEqual(food.map(f=>[f.name,f.pack]),[['ost',250],['fløde',250],['hvidløg',null]])
  assert.deepEqual(collectLabels(['xyz']),[])
  assert.deepEqual(collectLabels(['500 g portobello\næg'],true).map(f=>[f.name,f.pack]),[['portobello',500],['æg',null]])
})

