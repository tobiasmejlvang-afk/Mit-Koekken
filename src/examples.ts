import {blank,uid,type Recipe} from './types'
import {parseIngredient} from './domain'
function demoImg(name:string){const url='/photos/'+name+'.webp';return {id:uid(),src:url,thumb:url,original:url}}
export function examples():Recipe[]{
 function example(photo:string,title:string,minutes:number,tags:string[],lines:string,method:string){
 const steps=method.split('|').map((text,i)=>({text,photos:photo==='pasta'&&!i?[demoImg('chili')]:[]}))
 return {...blank(title),id:'demo-'+photo,source:'Eksempel fra Mit Køkken · illustrativt AI-foto',demo:true,servings:2,minutes,tags,taste:tags.at(-1)!,favorite:['pizza','risotto'].includes(photo),ingredients:lines.split('|').map(s=>parseIngredient(s)),steps,photos:[demoImg(photo)]}
 }
 return [
 example('pasta','Cremet chilipasta med kylling',25,['Aftensmad','Pasta','Stærk'],'200 g rigatoni|250 g kyllingebryst|1½ dl fløde|1 rød chili|2 fed hvidløg|30 g parmesan|2 spsk. tomatpuré|Basilikum efter smag','Hak chili og hvidløg fint. Gem et par skiver chili til servering.|Kog pastaen efter anvisningen på pakken. Gem lidt kogevand.|Skær kyllingen i strimler, steg dem helt igennem på en varm pande, og tilsæt chili og hvidløg.|Rør tomatpuré og fløde i. Vend pastaen i saucen, fortynd med lidt kogevand og top med parmesan og basilikum.'),
 example('pizza','Pizza med basilikum',40,['Aftensmad','Vegetarisk'],'1 stk pizzadej|150 g tomater|125 g mozzarella|1 fed hvidløg|1 spsk. olivenolie|Basilikum efter smag','Forvarm ovnen med en bageplade til 240 °C. Skær tomater og hvidløg i tynde skiver.|Rul dejen ud. Fordel olie, tomater, hvidløg og mozzarella på bunden.|Bag i 10–14 minutter til kanten er gylden. Drys med basilikum.'),
 example('salat','Kyllingesalat med avocado',20,['Frokost','Frisk'],'250 g kyllingebryst|1 avocado|100 g salat|150 g tomater|1 spsk. citronsaft|1 spsk. olivenolie','Skær kyllingen i strimler og steg dem helt igennem. Lad dem hvile.|Skyl salat og tomater. Skær tomater og avocado i skiver.|Pisk citron og olie sammen. Vend grøntsagerne i dressingen og læg kyllingen ovenpå.'),
 example('risotto','Svamperisotto',30,['Aftensmad','Cremet'],'125 g champignoner|160 g risottoris|1 løg|6 dl grøntsagsbouillon|1 spsk. smør|30 g parmesan','Rens svampene og skær dem i skiver. Brun dem i smør, og tag dem op.|Hak løget og svits det blødt i gryden. Rør risene i.|Tilsæt varm bouillon lidt ad gangen i 18–20 minutter. Rør hyppigt, til risene er møre med bid.|Vend svampe og revet parmesan i risottoen.'),
 example('suppe','Tomatsuppe',25,['Frokost','Vegetarisk'],'400 g hakkede tomater|1 løg|2 fed hvidløg|3 dl grøntsagsbouillon|1 dl fløde|1 spsk. olivenolie','Hak løg og hvidløg. Lad dem blive bløde i olien.|Hæld tomater og bouillon ved. Lad suppen simre i 15 minutter.|Blend suppen glat med en stavblender, rør fløden i, og varm igennem.'),
 example('pandekager','Pandekager med blåbær',20,['Morgenmad','Sød'],'125 g mel|1½ dl mælk|1 æg|1 tsk. bagepulver|1 spsk. smør|100 g blåbær','Pisk mælk og æg sammen. Rør mel og bagepulver i, til dejen er jævn.|Smelt smør på en pande. Steg små pandekager på begge sider til gyldne og gennembagte.|Skyl de friske blåbær, og fordel dem over pandekagerne.')]
}

