import test from 'node:test'
import assert from 'node:assert/strict'
import {collectLabels} from '../src/scanner/labels.ts'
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

