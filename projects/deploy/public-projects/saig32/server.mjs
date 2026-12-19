import http from 'node:http'
import {readFileSync} from 'node:fs'
import worker from './worker.mjs'
import {coreTurn} from './saig_core/bridge.mjs'
const url='https://projects.wuduoyi.cn/api/route'
const env={SAIG_API_KEY:readFileSync(process.env.CREDENTIALS_DIRECTORY+'/saig32.key','utf8').trim()}
if (!env.SAIG_API_KEY) throw Error('missing credential')
const limits=new Map()
setInterval(()=>limits.clear(),60000).unref()
let active=0
const server=http.createServer(async (req,res)=>{
 const stop=status=>{res.writeHead(status,{'Cache-Control':'no-store'});res.end()}
 if(req.method==='GET' && req.url==='/health')return stop(204)
 if(req.url!=='/api/route'||req.method!=='POST')return stop(404)
 if(req.headers.origin!=='https://projects.wuduoyi.cn')return stop(403)
 const client=req.headers['x-real-ip']||req.socket.remoteAddress
 if(active>=6||(limits.get(client)||0)>=20)return stop(429)
 limits.set(client,(limits.get(client)||0)+1)
 active++
 try{
  const chunks=[]
  let length=0
  for await(const chunk of req){
   if((length+=chunk.length)>3000)return stop(413)
   chunks.push(chunk)
  }
  const raw=Buffer.concat(chunks)
  const body=JSON.parse(raw.toString('utf8'))
  const q=typeof body?.q==='string'?body.q.normalize('NFKC').trim():''
  if(!q||q.length>300||/[\p{N}@]|证件|身份证|护照|passport|\bid\b|sk-cnact|https?:/iu.test(q))return stop(422)
  if(!req.headers['content-type']?.startsWith('application/json'))return stop(405)
  const prev=Array.isArray(body.prev)?body.prev.filter(x=>typeof x==='string').slice(0,4):[]
  const local=await coreTurn({domain:'hotel',q,prev}).catch(()=>null)
  if(local?.ids?.length){
   res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'})
   return res.end(JSON.stringify({ids:local.ids,core:'saig_core'}))
  }
  const input=new Request(url,{method:'POST',headers:{'content-type':req.headers['content-type']||'',origin:req.headers.origin},body:raw})
  const output=await worker.fetch(input,env)
  const data=Buffer.from(await output.arrayBuffer())
  res.writeHead(output.status,{'Content-Type':'application/json','Cache-Control':'no-store'})
  res.end(data)
 }catch{if(!res.headersSent)stop(503)}
 finally{active--}
})
server.requestTimeout=15000
server.headersTimeout=10000
server.listen(19332,'127.0.0.1')
