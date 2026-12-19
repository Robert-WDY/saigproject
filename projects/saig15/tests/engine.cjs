// Run the actual inline engine from the standalone page.
const fs = require('node:fs')
const assert = require('node:assert/strict')
const code = fs.readFileSync(__dirname+'/../index.html','utf8').match(/<script id="engine">([\s\S]*?)<\/script>/)[1]
const {create,parse,complete,next,stats,rank,samples,pool,places,types,valid}=new Function(code+';return {create,parse,complete,next,stats,rank,samples,pool,places,types,valid}')()
const q=parse(samples[0])
assert.equal(q.kind,0)
assert.equal(q.start,810)
assert.equal(parse('下午3点半到东门借伞，半小时').start,930)
assert.equal(parse('下午3点半到东门借伞，半小时').duration,30)
for(const t of samples)assert.equal(parse(t).missing.length,0)
for(const t of ['25:03 去图书馆','12:61 在东门','15:30 到东门 100分钟','   '])assert(!valid(parse(t)))
assert(!valid({...q,duration:4.1}))
assert(!valid({...q,duration:91}))
for(const agents of [[],pool.slice(0,3),pool.slice(0,15),pool]){
 const r=create(q,agents)
 let calls=0
 complete(r,()=>{calls++;return '回复超时'})
 assert.equal(calls,r.list.length)
 assert(!r.winner&&r.done)
 assert.equal(r.rounds.length,Math.ceil(r.list.length/3))
 assert.equal(new Set(r.rounds.flat().map(v=>v.a.id)).size,calls)
 assert.equal(stats([r]).mean,null)
}
let r=create(q)
assert.equal(r.rounds.length,0)
next(r)
assert(!r.done)
assert.equal(r.rounds.length,1)
next(r)
assert(r.done&&r.winner)
next(r,()=>assert.fail())
assert.equal(r.rounds.length,2)
assert.deepEqual(complete(create(q)),r)
let first=complete(create(q),()=> '愿意接单')
assert.equal(first.winner.id,first.list[0].id)
assert.equal(first.rounds.length,1)
assert.equal(first.rounds[0].filter(v=>v.answer==='已接单').length,1)
assert.equal(stats([first,r]).mean,1.5)
assert(stats([first,r]).max<=3)
const sim=samples.map(t=>complete(create(parse(t))))
console.log('10 samples:',stats(sim))
const runs=[]
for(let loc=0;loc<places.length;loc++)for(let kind=0;kind<types.length;kind++)
 for(const start of [450,540,665,790,880,1020,1185,1300])for(const duration of [10,25,45,60]){
  const req={...q,loc,kind,start,duration}
  const r=complete(create(req))
  const list=r.list
  for(const [i,a] of list.entries()){
   assert(a.wish>=25&&a.free>=a.walk+duration)
   assert.equal(a.walk,Math.ceil(a.d/75))
   assert.deepEqual(a.parts,[Math.floor((2100-a.d+3)/6),Math.round(250*Math.min(60,a.free-a.walk-duration)/60),Math.round(2.5*a.wish),Math.round(1.5*a.credit)])
   if(i)assert(a.score<=list[i-1].score)
  }
  assert(r.rounds.every(g=>g.length<=3))
  assert(r.rounds.slice(0,-1).flat().every(v=>!v.answer.includes('接')))
  const sent=r.rounds.flat().map(v=>v.a.id)
  assert.deepEqual(sent,list.slice(0,sent.length).map(a=>a.id))
  assert.equal(new Set(sent).size,sent.length)
  assert.equal(r.rounds.flat().filter(v=>v.answer==='已接单').length,Number(!!r.winner))
  runs.push(r)
 }
console.log('Grid:',runs.length,stats(runs),'longest',Math.max(...runs.map(r=>r.rounds.length)),'above3',runs.filter(r=>r.rounds.length>3).length)
console.log('All engine checks passed')
