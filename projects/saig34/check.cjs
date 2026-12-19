const fs = require('node:fs')
const vm = require('node:vm')
const assert = require('node:assert/strict')
const source = fs.readFileSync(__dirname + '/engine.js','utf8')
const {plan,defaults,cents} = vm.runInNewContext(source+'\n;({plan,defaults,cents})')
let seed = 34
const rand = () => ((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
// Independent oracle. Each bit represents occupancy of one of the eight seats.
function best(grid,d){
  let masks=new Set([0])
  for(const worker of grid){
    const next=new Set(masks)
    for(const m of masks){
      for(let k=0;k<8;k++){
        if(worker[d][Math.floor(k/2)] && !(m & (1<<k))) next.add(m|(1<<k))
      }
    }
    masks=next
    if(masks.has(255))return 8
  }
  return Math.max(...Array.from(masks,x=>x.toString(2).split('1').length-1))
}
for(let i=0;i<120;i++){
  const p=[0,.025,.06,.1,.15,.25,.45,1][i%8]
  const grid=defaults().map(w=>w.map(day=>day.map(()=>rand()<p)))
  const rows=plan(grid)
  assert.equal(rows.length,56)
  for(let d=0;d<7;d++){
    const filled=rows.filter(r=>r.d===d&&r.id>=0)
    assert.equal(filled.length,best(grid,d))
    assert.equal(new Set(filled.map(r=>r.id)).size,filled.length)
    for(const r of filled) assert.ok(grid[r.id][d][r.t])
  }
}
for(const [ms,fee] of [[0,0],[499,0],[500,1],[1499,1],[1500,2],[900000,900],[10800000,10800]])
  assert.equal(cents(ms),fee)
console.log('PASS 120 周随机可用时段，840 天均达到独立穷举的当日最大岗位数，无越界或同日重复。7 组结算边界通过。')

// Independent exhaustive search for a small week: four staff, two seats per day,
// three active days. Compare coverage, squared loads and retained assignments.
const costTuple = (ids,prior)=>{
  let filled=0,kept=0,counts=[0,0,0,0]
  ids.forEach((id,j)=>{
    if(id<0)return
    counts[id]++
    filled++
    if(id===prior[j])kept++
  })
  return [-filled,counts.reduce((sum,n)=>sum+n*n,0),-kept]
}
function better(a,b){
  for(let i=0;i<3;i++)if(a[i]!==b[i])return a[i]<b[i]
  return false
}
const keys=[0,1,8,9,16,17]
for(let trial=0;trial<80;trial++){
  const grid=Array.from({length:4},()=>Array.from({length:7},(_,d)=>[d<3&&rand()<.68,false,false,false]))
  const prior=keys.map(()=>Math.floor(rand()*4))
  const prev=Array.from({length:56},(_,i)=>({id:prior[keys.indexOf(i)]??-1}))
  const pin=trial%3===0?-1:grid.findIndex(g=>g[0][0])
  const fixed=[{d:0,t:0,bot:1,id:pin}]
  let optimum=null
  function enumerate(seq){
    const j=seq.length
    if(j===6){
      const score=costTuple(seq,prior)
      if(!optimum||better(score,optimum))optimum=score
      return
    }
    for(let id=-1;id<4;id++){
      if(id>=0&&(!grid[id][j>>1][0]||(j%2&&seq[j-1]===id)))continue
      enumerate([...seq,id])
    }
  }
  enumerate([pin])
  const result=plan(grid,fixed,prev)
  assert.equal(result[0].id,pin)
  assert.deepEqual(costTuple(keys.map(k=>result[k].id),prior),optimum)
}
const blank=defaults().map(g=>g.map(day=>day.map(()=>false)))
assert.throws(()=>plan(blank,[{d:0,t:0,bot:1,id:1}]))
assert.throws(()=>plan(defaults(),[{d:0,t:0,bot:1,id:0},{d:0,t:1,bot:1,id:0}]))
assert.throws(()=>plan(defaults(),[{d:0,t:0,bot:1,id:0},{d:0,t:0,bot:1,id:4}]))
const {toGrid,toggleRange}=vm.runInNewContext(source+'\n;({toGrid,toggleRange})')
assert.equal(toGrid([[[480,550],[550,660]]])[0][0],true)
assert.equal(toGrid([[[480,550],[551,660]]])[0][0],false)
assert.equal(JSON.stringify(toggleRange([[570,960]],1,false)),'[[570,660],[840,960]]')
console.log('PASS 80 组小规模枚举对照，覆盖、班数均衡和保留原安排三项目标一致。固定冲突、相连窗口、一分钟间断和区间拆分检查通过。')
