import {createApp} from './start.mjs'
import {existsSync} from 'node:fs'
import {spawn} from 'node:child_process'
if(existsSync('.env'))process.loadEnvFile('.env')
if(!existsSync('dist/index.html'))throw Error('Udpak hele mappen, eller kør pnpm build.')
const {server,address,host,port}=createApp()
function openApp(){
 console.log('Åbn '+address+' i din browser.')
 if(process.platform==='win32'&&process.env.BK_NO_OPEN!=='1')spawn('explorer.exe',[address+'/'],{windowsHide:true,stdio:'ignore'}).on('error',()=>{})
}
server.on('error',async error=>{
 if(error.code==='EADDRINUSE'&&host==='127.0.0.1'){
 try{const res=await fetch(address+'/api/status',{redirect:'error',signal:AbortSignal.timeout(3000)})
 const info=await res.json()
 if(typeof info.sync==='boolean'&&typeof info.ai==='boolean'&&info.link===true){openApp();return}}catch{}
 }
 console.error('Kunne ikke åbne appen. Kontrollér serverens port og dine indstillinger.')
 process.exitCode=1
})
server.listen(port,host,()=>{console.log('Mit Køkken kører. Lad vinduet være åbent. Stop med Ctrl+C.');openApp()})
