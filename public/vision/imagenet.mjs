// SPDX-License-Identifier: AGPL-3.0-only
// Original ONNX Model Zoo classifier, evaluated on the same features.
// An unlisted class or ambiguous output does not create an inventory item.
const labels={930:'brød',931:'bagel',936:'kål',937:'broccoli',938:'blomkål',939:'squash',940:'spaghettigræskar',941:'græskar',942:'butternutsquash',943:'agurk',944:'artiskok',945:'peberfrugt',947:'champignon',948:'æble',949:'jordbær',950:'appelsin',951:'citron',952:'figen',953:'ananas',954:'banan',957:'granatæble',987:'majs'}
export function secondOpinion(buffer){
 if(buffer.byteLength!==1288000)throw Error('Ugyldige klassevægte')
 const scale=new Float32Array(buffer,0,1000),bias=new Float32Array(buffer,4000,1000)
 const w=new Int8Array(buffer,8000),scores=new Float32Array(1000)
 return x=>{
   let idx=0
   for(let i=0;i<1000;i++){
     let z=0
     for(let j=0,k=i*1280;j<1280;j++)z+=w[k+j]*x[j]
     scores[i]=z*scale[i]+bias[i]
     if(scores[i]>scores[idx])idx=i
   }
   if(!labels[idx])return null
   const score=1/scores.reduce((s,v)=>s+Math.exp(v-scores[idx]),0)
   return {name:labels[idx],score}
 }
}
