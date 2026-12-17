// Run after changing tesseract.js or tesseract.js-core. Keep the separately supplied dan.traineddata.
// Danish LSTM data from https://github.com/tesseract-ocr/tessdata_fast, Apache 2.0
import {createRequire} from 'node:module'
import {dirname,join} from 'node:path'
import {copyFileSync,mkdirSync,existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
const resolve=createRequire(import.meta.url)
const base=dirname(resolve.resolve('tesseract.js/package.json'))
const core=dirname(createRequire(join(base,'package.json')).resolve('tesseract.js-core/package.json'))
const dst=fileURLToPath(new URL('./public/ocr/',import.meta.url))
mkdirSync(dst,{recursive:true})
for (const [dir,file,target] of [[base,'dist/worker.min.js','worker.min.js'],[core,'tesseract-core-lstm.wasm.js','tesseract-core-lstm.wasm.js'],[base,'LICENSE.md','LICENSE-TESSERACT.txt'],[core,'LICENSE','LICENSE-CORE.txt'],[base,'dist/worker.min.js.LICENSE.txt','worker.min.js.LICENSE.txt']]) {
  if(existsSync(join(dir,file))) copyFileSync(join(dir,file),join(dst,target))
  else if(file.endsWith('.js')) throw Error('Mangler '+file)
}

