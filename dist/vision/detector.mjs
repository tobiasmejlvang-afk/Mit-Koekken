// SPDX-License-Identifier: AGPL-3.0-only
// Output order follows the original 30-class Smart Fridge YOLO11n checkpoint.
export const classes=['æble','banan','blåbær','brød','aubergine','smør','kål','peberfrugt','gulerod','ost','kylling','chokolade','majs','agurk','æg','mel','fløde','ingefær','grønne bønner','grøn chili','bladgrønt','citron','kød','mælk','champignon','kartoffel','rejer','jordbær','sød kartoffel','tomat']
const clip=x=>Math.max(0,Math.min(1,x))
export function intersection(a,b){
 const w=Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x)
 const h=Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y)
 if(w<=0||h<=0)return 0
 return w*h/(a.w*a.h+b.w*b.h-w*h)
}
export function geometry(w,h,size=640){
 const s=size/Math.max(w,h),width=Math.round(w*s),height=Math.round(h*s)
 return {width,height,left:Math.floor((size-width)/2),top:Math.floor((size-height)/2)}
}
export function decode(data,dims,view,threshold=.2){
 if(dims.length!==3||dims[0]!==1||dims[1]!==4+classes.length||dims[2]<1||data.length!==dims[1]*dims[2])throw Error('Uventet modeloutput')
 const n=dims[2],all=[]
 for(let i=0;i<n;i++){
   let score=threshold,kind=-1
   for(let j=0;j<classes.length;j++){
     const v=data[(j+4)*n+i]
     if(v>score&&v<=1){kind=j;score=v}
   }
   if(kind<0)continue
   const x=data[i]-view.left,y=data[n+i]-view.top,w=data[2*n+i]/2,h=data[3*n+i]/2
   const l=clip((x-w)/view.width),t=clip((y-h)/view.height),r=clip((x+w)/view.width),b=clip((y+h)/view.height)
   if(!(r-l>.012&&b-t>.012&&(r-l)*(b-t)>.0005))continue
   all.push({x:l,y:t,w:r-l,h:b-t,score,kind,name:classes[kind]})
 }
 const found=[]
 for(const hit of all.sort((a,b)=>b.score-a.score)){
   if(found.some(a=>intersection(a,hit)>(a.kind===hit.kind?.44:.56)))continue
   found.push(hit)
   if(found.length===60)break
 }
 return found
}

