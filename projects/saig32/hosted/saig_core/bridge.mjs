// The parent service owns authentication, quota and state. No secrets, files or command strings from the visitor.
import {spawn} from 'node:child_process'
import {fileURLToPath} from 'node:url'
const base=fileURLToPath(new URL('../',import.meta.url))
export function coreTurn(data){
 return new Promise((resolve,reject)=>{
  const child=spawn(process.platform==='win32'?process.env.CORE_PYTHON||'python':'/usr/bin/python3',['-B','-X','utf8','-m','saig_core.portable'],{
   cwd:base,env:{PATH:process.env.PATH,...(process.platform==='win32'?{SystemRoot:process.env.SystemRoot}:{})},
   timeout:2400,windowsHide:true,stdio:['pipe','pipe','ignore']
  })
  let output=''
  child.stdout.setEncoding('utf8')
  child.stdout.on('data',s=>{output+=s})
  child.on('error',reject)
  child.stdin.on('error',reject)
  child.on('close',code=>{
   if(code!==0)return reject(Error('core'))
   try{resolve(JSON.parse(output))}catch(e){reject(e)}
  })
  child.stdin.end(JSON.stringify(data))
 })
}
