// SPDX-License-Identifier: AGPL-3.0-only
// Linear ridge classifier fitted on normalized MobileNet V2 activations.
// Keep the shape checks and the normalization in sync with training/fit.py.
function normalize(x){
 let squared=0
 for(const value of x)squared+=value*value
 const scale=1/Math.max(1e-10,Math.sqrt(squared))
 for(let i=0;i<x.length;i++)x[i]*=scale
}

export function classify(features,weights,{features:n,labels,temperature}){
 const size=labels.length
 if(features.length!==n||weights.length!==n*(1+2*size)||!(temperature>0))throw Error('Ugyldige vægte')
 const x=new Float64Array(features)
 normalize(x)
 for(let i=0;i<n;i++)x[i]-=weights[i]
 normalize(x)
 const dot=row=>{
   let sum=0
   for(let i=0;i<n;i++)sum+=x[i]*weights[row*n+i]
   return sum
 }
 const logits=labels.map((_,i)=>dot(1+i)/temperature)
 const top=Math.max(...logits),index=logits.indexOf(top)
 const score=1/logits.reduce((sum,z)=>sum+Math.exp(z-top),0)
 const match=dot(1+size+index)
 return {name:labels[index],score,match}
}

export function pictureStats(rgb){
 let sum=0,square=0,color=0
 for(let i=0;i<rgb.length;i+=4){
   const r=rgb[i],g=rgb[i+1],b=rgb[i+2]
   const y=(r+2*g+b)/4
   sum+=y;square+=y*y
   if(Math.max(r,g,b)-Math.min(r,g,b)>36)color++
 }
 const n=rgb.length/4
 return {color:color/n,contrast:Math.sqrt(Math.max(0,square/n-(sum/n)**2))}
}

export function usable(stats){
 return stats.contrast>=12&&stats.color>.006
}

export function confident(p){
 return p.score>=.65&&p.match>=.18
}

