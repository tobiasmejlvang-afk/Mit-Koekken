export type Ingredient = {name:string,amount:number|null,unit:string,note:string,group:string,raw:string,max?:number,fixed?:boolean,uncertain?:boolean,pack?:number,packUnit?:string}
export type Photo = {id:string,original:string,src:string,thumb:string}
export type Step = {text:string, photos:Photo[], uncertain?:boolean}
export type Recipe = {id:string,title:string,source:string,sourceText:string,sourceImages?:string[],servings:number|null,minutes:number|null,prep:number|null,ingredients:Ingredient[],steps:Step[],notes:string,tags:string[],difficulty:string,taste:string,favorite:boolean,photos:Photo[],archived?:boolean,collection:string,originalId?:string,demo?:boolean,updated:number}
export type Stock = {id:string,name:string,amount:number|null,unit:string,pack:number|null,place:string,date:string,first:boolean,confirmed:boolean,updated:number}
export type Meal = {id:string,recipeId:string,servings:number,date:string,locked?:boolean,done?:boolean}
export type Contribution = {id:string,title:string,amount:number|null}
export type Need = {key:string,name:string,amount:number|null,unit:string,total:number|null,used:number,check:boolean,department:string,sources:Contribution[],pack?:number}
export type Preferences = Record<string,number>
export type Timer = {id:string,name:string,end:number,left?:number,notified?:boolean}
export type Cook = {id:string,recipe:Recipe,servings:number,step:number,timers:Timer[],mealId?:string,finishNote?:string}
export type Data = {version:1,recipes:Recipe[],drafts:Recipe[],stock:Stock[],meals:Meal[],manual:{id:string,name:string,checked:boolean}[],checks:Record<string,number>,cook?:Cook,consumed:string[],collections:string[],preferences:Preferences,mode:Record<string,string>,theme:string,updated:number}
export const uid=()=>crypto.randomUUID()
export const blank=(title=''):Recipe=>({id:uid(),title,source:'',sourceText:'',servings:null,minutes:null,prep:null,ingredients:[],steps:[],notes:'',tags:[],difficulty:'',taste:'',favorite:false,photos:[],collection:'',updated:Date.now()})
export const emptyStock=():Stock=>({id:uid(),name:'',amount:null,unit:'',place:'Køleskab',date:'',pack:null,first:false,confirmed:false,updated:Date.now()})

