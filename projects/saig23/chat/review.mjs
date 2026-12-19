// Local, read-only review tool. No access to visitor sessions.
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { places, sources } from './library.mjs'

const host='127.0.0.1:19329'
const origin='https://projects.wuduoyi.cn'
const audioDir = existsSync(new URL('./audio/', import.meta.url)) ? './audio/' : '../audio/'
const catalog = places.map(({id,zh,en,addr})=>({
  id,zh,en,addr,
  tracks:['zh','en'].filter(lang=>existsSync(new URL(audioDir+id+'-'+lang+'.mp3', import.meta.url))),
  refs:Object.entries(sources).filter(([,s])=>s.id===id).map(([key,s])=>({key,...s}))
}))
const page = readFileSync(new URL('./review.html',import.meta.url))
const tests=[
  ['巴公房子是哪年建成的？','那它在哪儿？'],
  ['石柱上有条水位线，那是哪里？','给小朋友讲讲这里以前是做什么的。']
]
async function run(questions){
  let session
  const rows=[]
  for (const q of questions) {
    const t=performance.now()
    const res=await fetch(origin+'/jiang-an/api/chat',{
      method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},
      signal:AbortSignal.timeout(45000),body:JSON.stringify({q,lang:'zh',session})
    })
    if(!res.ok) throw Error('HTTP '+res.status)
    const data=await res.json()
    if(!data.session || (session && (data.expired || session!==data.session))) throw Error('会话失效')
    session=data.session
    const refs=data.parts.flatMap(p=>p.refs)
    rows.push({q,ms:Math.round(performance.now()-t),route:data.model||data.route,
      text:data.parts.map(p=>p.text).join('\n'),
      refs:refs.map(r=>({key:r.key,label:r.label,match:!!sources[r.key]&&sources[r.key].url===r.url&&sources[r.key].text===r.text}))
    })
  }
  return rows
}
let busy=false
http.createServer(async(req,res)=>{
  function send(status,value,type='application/json'){
    res.writeHead(status,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','X-Frame-Options':'DENY','X-Content-Type-Options':'nosniff'})
    res.end(Buffer.isBuffer(value)?value:JSON.stringify(value))
  }
  if(req.headers.host!==host) return send(403,{})
  if(req.method==='GET' && req.url==='/') return send(200,page,'text/html')
  if(req.method==='GET' && req.url==='/catalog') return send(200,{catalog,tests})
  if(req.method==='POST' && /^\/test\/[01]$/.test(req.url) && req.headers.origin==='http://'+host){
    if(busy) return send(409,{error:'正在复测，请稍后再试'})
    busy=true
    try { send(200,await run(tests[Number(req.url.at(-1))])) }
    catch(e){ send(502,{error:'复测未完成 · '+e.message}) }
    finally { busy=false }
    return
  }
  send(404,{})
}).listen(19329,'127.0.0.1',()=>console.log('http://'+host+'/'))
