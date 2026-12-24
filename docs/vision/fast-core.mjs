// SPDX-License-Identifier: AGPL-3.0-only
import {intersection} from './detector.mjs'
const clip=x=>Math.max(0,Math.min(1,x))
const packed=/^(mælk|fløde|ketchup|mayonnaise|sennep|vand|olie|juice|syltetøj|øl|vin|sodavand|dressing|yoghurt|kaffe)$/
const hue={
 gulerod:(r,g,b)=>r>g*1.1&&g>b*1.12,
 lime:(r,g,b)=>g>r*.94&&g>b*1.25,
 appelsin:(r,g,b)=>r>g*1.08&&g>b*1.22,
 citron:(r,g,b)=>g>b*1.24&&r>g*.91,
 broccoli:(r,g,b)=>g>r*.97&&g>b*1.13,
 agurk:(r,g,b)=>g>r*.97&&g>b*1.1
}
function mismatch(name,rgb,x,y,r,b){
 const ok=hue[name]
 if(!ok||!rgb)return false
 let sat=0,support=0,total=0
 const dx=(r-x)/12,dy=(b-y)/12
 for(let i=2;i<10;i++)for(let j=2;j<10;j++){
  const k=4*(Math.floor(y+dy*j)*640+Math.floor(x+dx*i))
  const R=rgb[k],G=rgb[k+1],B=rgb[k+2],hi=Math.max(R,G,B)
  if(hi<40)continue
  total++
  if(hi-Math.min(R,G,B)<hi*.23)continue
  sat++
  if(ok(R,G,B))support++
 }
 return total>=28&&sat>total*.44&&support<sat*.09
}
export function decodeFast(boxes,scores,labels,geo,rgb,view={x:0,y:0,w:1,h:1}){
 if(!labels.length||boxes.length%4||boxes.length/4*labels.length!==scores.length)throw Error('Ugyldige modelmål.')
 const all=[]
 for(let i=0;i<boxes.length/4;i++){
  let best=0,k=-1
  const p=i*labels.length
  for(let j=0;j<labels.length;j++){
   const v=scores[p+j]
   if(!(v>=0&&v<=1))throw Error('Fejl i varens score.')
   if(v>best){best=v;k=j}
  }
  if(best<.105||labels[k].startsWith('!'))continue
  const name=labels[k]
  let rival=0,background=0
  for(let j=0;j<labels.length;j++){
   if(labels[j]===name)continue
   if(labels[j].startsWith('!'))background=Math.max(background,scores[p+j])
   else rival=Math.max(rival,scores[p+j])
  }
  const [a,t,r,b]=boxes.subarray(4*i,4*i+4)
  const l=clip((a-geo.left)/geo.width),top=clip((t-geo.top)/geo.height)
  const w=clip((r-geo.left)/geo.width)-l,h=clip((b-geo.top)/geo.height)-top
  if(!(w>.013&&h>.013&&w*h>.001&&w*h<.82))continue
  if((l<.008&&view.x>0)||(top<.008&&view.y>0)||(l+w>.992&&view.x+view.w<.999)||(top+h>.992&&view.y+view.h<.999))continue
  const wrong=mismatch(name,rgb,geo.left+l*geo.width,geo.top+top*geo.height,geo.left+(l+w)*geo.width,geo.top+(top+h)*geo.height)
  all.push({x:view.x+l*view.w,y:view.y+top*view.h,w:w*view.w,h:h*view.h,name,score:best,wrong,rival,background})
 }
 return all
}
function dedup(items){
 const hits=[]
 for(const item of items.sort((a,b)=>b.score-a.score)){
  if(hits.some(m=>intersection(item,m)>(item.name===m.name?.43:.57)))continue
  hits.push(item)
 }
 return hits
}
export function decide(groups){
 // Separate competing readings before grouping. One crop gets at most one vote.
 const raw=dedup(groups.flat()),final=[]
 const votes=groups.map(g=>dedup(g.filter(m=>!m.wrong&&m.score>m.rival*1.07)))
 for(let i=0;i<votes.length;i++)for(const a of votes[i]){
  const support=votes.map((set,j)=>j===i?a:set.find(b=>b.name===a.name&&intersection(a,b)>.45)).filter(Boolean)
  const seen=support.length
  if(support.some(b=>b.score>a.score))continue
  const pack=packed.test(a.name)
  const min=pack?(seen>=2?.46:.64):seen>=2?.15:i===0?.23:.39
  if(a.score<min||a.score<a.rival*(seen>=2?1.09:1.26)||a.score<a.background*(pack?1.42:1.08))continue
  const hit={...a}
  if(seen>1)for(const k of ['x','y','w','h'])hit[k]=support.reduce((v,s)=>v+s[k]*s.score,0)/support.reduce((v,s)=>v+s.score,0)
  if(pack)hit.flag='Tjek etiketten. Emballagen kan ligne andre produkter.'
  else if(a.score<.4)hit.flag='Usikkert fund. Tjek navn og placering.'
  final.push(hit)
 }
 return {raw,hits:dedup(final)}
}
