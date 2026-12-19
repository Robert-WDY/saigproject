const assert=require('node:assert/strict')
const {parseSpeech,totals,demo,prep,shift,weekday}=require('../web/logic')
const asr=require('./transcripts.json')
const cases=require('./cases.json')
for(let [i,[s,...expected]] of cases.entries()){
 for(const text of [s,asr[i]])assert.deepEqual(parseSpeech(text).map(r=>Object.values(r)),expected,text)
}
console.log('10/10 speech + 10/10 text, 11 rows each')
const d='2026-12-18', rows=demo(d)
assert.equal(new Set(rows.map(r=>r.date)).size,30)
for(let i=0;i<30;i++){
 let day=shift(d,-i)
 for(let n of [1,7]){
  let from=n===1?day:shift(day,-((weekday(day)+6)%7))
  let a=rows.filter(r=>r.date>=from&&r.date<=shift(from,n-1))
  let t=totals(a)
  assert.equal(t.net,a.reduce((v,r)=>v+(r.kind==='sale'?1:-1)*r.cents,0))
  assert.equal(t.sale,a.filter(r=>r.kind==='sale').reduce((v,r)=>v+r.cents,0))
  assert.equal(t.bowls,a.filter(r=>r.unit==='碗').reduce((v,r)=>v+r.qty,0))
 }
 let p=prep(rows,day,'小雨')
 assert.equal(p.count,Math.ceil(.9*p.sum/p.days-1e-9))
 assert.equal(p.count,p.plan.reduce((a,r)=>a+r.qty,0))
 assert.ok(p.count<prep(rows,day,'晴天').count)
}
assert.equal(shift('2026-01-01',-1),'2025-12-31')
assert.equal(prep([],d,'晴天').count,0)
console.log('30 days / weeks and weather OK',totals(rows.slice(0,8)),prep(rows,d,'小雨'))