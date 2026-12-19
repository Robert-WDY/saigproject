import {sync} from './sync.mjs'
import {createServer} from 'node:http'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync,renameSync,existsSync} from 'node:fs'
import {valid,ask,model} from './model.mjs'

const key=readFileSync(process.env.CREDENTIALS_DIRECTORY+'/saig19.key','utf8').trim()
if(!key)throw Error('No credential')
const state=process.env.STATE_DIRECTORY+'/budget.json'
let budget=existsSync(state)?JSON.parse(readFileSync(state,'utf8')):{}
const queue=new Map(),cache=new Map(),rates=new Map()
const quota=Number(process.env.CALLS_PER_DAY||400)
let blockedUntil=0,minute=0,all=0
function admit(ip) {
 const m=Math.floor(Date.now()/60000)
 if(minute!==m){minute=m;rates.clear();all=0}
 const count=(rates.get(ip)||0)+1
 if(count>24||all>=80)return false
 rates.set(ip,count);all++
 return true
}
function reserve(){
 const day=new Date(Date.now()+8*3600e3).toISOString().slice(0,10)
 if(budget.day!==day)budget={day,count:0}
 if(budget.count>=quota)return false
 budget.count++
 writeFileSync(state+'.tmp',JSON.stringify(budget))
 renameSync(state+'.tmp',state)
 return true
}
function clean(input){
 if(input?.op==='search'){
  if(!valid(input.question)||input.question.length>80||!Array.isArray(input.reviews)||!input.reviews.length||
    input.reviews.length>60||!input.reviews.every(valid)||input.reviews.join('').length>1800)return
  return ['search',{question:input.question,reviews:input.reviews}]
 }
 if(Array.isArray(input?.batch)){
  if(!input.batch.length||input.batch.length>12||!input.batch.every(valid)||input.batch.join('').length>1100)return
  return ['labels',input.batch]
 }
 if(!valid(input?.text))return
 const style=['简短口语','换一个角度，语气温和','朴实直接，先说细节'][input.variant||0]
 if(typeof style!=='string'||!Number.isInteger(input.variant??0))return
 const kind={good:'好',mid:'中',bad:'差'}[input.fixed]
 if(input.fixed&&!['bad','mid','good'].includes(input.fixed))return
 return ['draft',{评价:input.text,口吻:style,店主指定分类:kind}]
}
async function respond(mode,data){
 const id=createHash('sha256').update(JSON.stringify([mode,data])).digest('hex')
 const old=cache.get(id)
 if(old?.expires>Date.now())return {...old.value,cached:true}
 if(queue.has(id))return queue.get(id)
 if(queue.size>=3||Date.now()<blockedUntil||!reserve())throw Error('busy')
 const work=ask(key,data,mode).then(result=>{
   if(data.店主指定分类&&({好:'good',中:'mid',差:'bad'})[data.店主指定分类]!==result.kind)throw Error('quality')
   if(cache.size>=384)cache.delete(cache.keys().next().value)
   cache.set(id,{value:result,expires:Date.now()+1800000})
   return {...result,cached:false}
 }).catch(e=>{
   if(e.message==='provider 429')blockedUntil=Date.now()+12000
   throw e
 }).finally(()=>queue.delete(id))
 queue.set(id,work)
 return work
}
const app=createServer(async(req,res)=>{
 const start=Date.now()
 const send=(status,obj={})=>{
   res.writeHead(status,{'Cache-Control':'private, no-store','Content-Type':'application/json;charset=utf-8','X-Content-Type-Options':'nosniff'})
   res.end(JSON.stringify(obj))
 }
 if(req.url==='/saig19/api/sync')return sync(req,send)
 if(req.url==='/health'&&req.method==='GET')return send(200,{model})
 if(req.url!=='/saig19/api/draft'||req.method!=='POST')return send(404)
 if(req.headers.origin!=='https://projects.wuduoyi.cn'||!/^application\/json\b/i.test(req.headers['content-type']||''))return send(403)
 if(!admit(req.headers['x-real-ip']||req.socket.remoteAddress))return send(429)
 try{
  let size=0;const chunks=[]
  for await(const c of req){if((size+=c.length)>8192)return send(413);chunks.push(c)}
  const args=clean(JSON.parse(Buffer.concat(chunks).toString('utf8')))
  if(!args)return send(422,{reason:'local'})
  const result=await respond(...args)
  send(200,{...result,model,ms:Date.now()-start})
 }catch(e){
  if(e instanceof SyntaxError)return send(400)
  const reason=(e.message==='busy'||e.message==='provider 429')?'busy':e.message==='quality'?'quality':e.name==='TimeoutError'?'timeout':'unavailable'
  console.warn(reason,Date.now()-start)
  send(reason==='busy'?429:503,{reason})
 }
})
app.requestTimeout=11000
app.headersTimeout=9000
app.listen(19319,'127.0.0.1')
