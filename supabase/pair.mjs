import {randomBytes,createHash} from 'node:crypto'
import {writeFileSync} from 'node:fs'
const hash=text=>createHash('sha256').update(text).digest('hex')
const code='MK-'+randomBytes(32).toString('hex')
writeFileSync('privat-koekkenkode.txt',code+'\n',{flag:'wx',mode:0o600})
const verifier=hash(hash('kitchen-auth-v1:'+code))
console.log("insert into public.kitchen_head(id,verifier) values (1,'"+verifier+"');")

