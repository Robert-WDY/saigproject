'use strict'
const seedNames = '青橙 栗子 松果 云朵 南风 星河 小麦 豆苗 橙花 晚晴 谷雨 晨光 闻溪 秋枫 新竹 海盐 叶舟 蓝莓 山茶 月白'.split(' ')
const days = Array.from('一二三四五六日', c => '周'+c)
const times = ['08:00–11:00','11:00–14:00','14:00–17:00','17:00–20:00']
const span = 3*3600000
const pad = n => String(n).padStart(2,'0')
const duration = ms => [ms/3600000,ms/60000%60,ms/1000%60].map(x=>pad(Math.floor(x))).join(':')
const money = cents => '¥'+(cents/100).toFixed(2)
const cents = ms => Math.round(ms/1000) // 每小时 3600 分
function monday(ms=Date.now()){
  const d = new Date(ms)
  d.setHours(0,0,0,0)
  d.setDate(d.getDate()-(d.getDay()+6)%7)
  return +d
}
function at(week, day, hour=0){
  const date = new Date(+week)
  date.setDate(date.getDate()+day)
  date.setHours(hour)
  return +date
}
function defaults(){
  return seedNames.map((_,i)=>days.map((_,d)=>times.map((_,t)=>
    (i+d)%7<5 && (t===i%4 || t===(i+1)%4))))
}
const startMinute = t=>480+180*t
const hhmm = n=>pad(Math.floor(n/60))+':'+pad(n%60)
const indexOfSlot = r=>8*r.d+2*r.t+r.bot-1
const slotAt = k=>({d:Math.floor(k/8),t:Math.floor(k%8/2),bot:k%2+1})
function mergeRanges(ranges){
  const result=[]
  for(const [a,b] of [...ranges].sort((x,y)=>x[0]-y[0])){
    if(!Number.isInteger(a)||!Number.isInteger(b)||a<0||b>1440||b<=a)
      throw new Error('请填写有效的起止时间，结束时间须晚于开始时间。')
    const last=result.at(-1)
    if(last&&a<=last[1])last[1]=Math.max(last[1],b)
    else result.push([a,b])
  }
  return result
}
function toWindows(grid){
  return grid.map(row=>mergeRanges(row.flatMap((on,t)=>on?[[startMinute(t),startMinute(t)+180]]:[])))
}
function toGrid(windows){
  return windows.map(day=>{
    const ranges=mergeRanges(day)
    return times.map((_,t)=>ranges.some(([a,b])=>a<=startMinute(t)&&b>=startMinute(t)+180))
  })
}
// 勾选整班时保留窗口中其余的分钟，例如 09:30–16:00 中的两个零散时段。
function toggleRange(day,t,on){
  const a=startMinute(t),b=a+180
  if(on)return mergeRanges([...day,[a,b]])
  return day.flatMap(([x,y])=>y<=a||x>=b?[[x,y]]:[
    ...(x<a?[[x,a]]:[]),...(y>b?[[b,y]]:[])
  ])
}
// 固定项包含实计和手动指定，-1 表示明确留空。多段实计可指向同一员工同一岗。
function locksFor(grid, fixed){
  const locks=new Map(), used=new Set()
  for(const r of fixed){
    const k=indexOfSlot(r),who=r.id+':'+r.d
    if(locks.has(k)){
      if(locks.get(k)!==r.id)throw new Error('同一机器人岗位已有固定安排。')
      continue
    }
    if(r.id!==-1){
      if(!grid[r.id]?.[r.d]?.[r.t])throw new Error(days[r.d]+' '+times[r.t]+' 有固定班次，请保留完整时段或先解除手动指定。')
      if(used.has(who))throw new Error('同一天已有固定班次，请先解除原安排。')
      used.add(who)
    }
    locks.set(k,r.id)
  }
  return locks
}
// 整周最小费用最大流。源 → 员工 → 员工日 → 机器人岗位 → 汇。
// 最大化人数可覆盖的岗位数，再最小化周班数平方和，最后尽量保留原表。
function plan(grid, fixed=[], previous=[]){
  const locks=locksFor(grid,fixed)
  const load=grid.map(()=>0), busy=grid.map(()=>new Set())
  const rows=Array.from({length:56},(_,k)=>({...slotAt(k),id:locks.get(k)??-1}))
  for(const {d,id} of rows)if(id>=0){load[id]++;busy[id].add(d)}
  const graph=[]
  function node(){graph.push([]);return graph.length-1}
  const source=node(),sink=node()
  function edge(from,to,cost){
    const e={to,cost,cap:1,rev:graph[to].length}
    graph[to].push({to:from,cost:-cost,cap:0,rev:graph[from].length})
    graph[from].push(e)
    return e
  }
  const slots=rows.map((_,k)=>{
    if(locks.has(k))return null
    const n=node()
    edge(n,sink,0)
    return n
  })
  const assignments=[]
  grid.forEach((weekGrid,id)=>{
    const person=node()
    // 1+3+5+...+(2n-1)=n²。57 大于全周最多 56 项保留偏好之和。
    for(let n=load[id]+1;n<=7;n++)edge(source,person,(2*n-1)*57)
    weekGrid.forEach((day,d)=>{
      if(busy[id].has(d)||!day.some(Boolean))return
      const oneDay=node()
      edge(person,oneDay,0)
      day.forEach((ok,t)=>{
        if(!ok)return
        for(const k of [8*d+2*t,8*d+2*t+1]){
          if(slots[k]===null)continue
          const e=edge(oneDay,slots[k],previous[k]?.id===id?0:1)
          assignments.push({e,k,id})
        }
      })
    })
  })
  // 反向边允许撤回先前的选择，给只有一个可用窗口的同事腾出位置。
  while(true){
    const dist=graph.map(()=>Infinity),prev=[],queued=new Set([source]),queue=[source]
    dist[source]=0
    for(let i=0;i<queue.length;i++){
      const v=queue[i]
      queued.delete(v)
      for(const e of graph[v]){
        if(!e.cap||dist[e.to]<=dist[v]+e.cost)continue
        dist[e.to]=dist[v]+e.cost
        prev[e.to]={v,e}
        if(!queued.has(e.to)){queued.add(e.to);queue.push(e.to)}
      }
    }
    if(!prev[sink])break
    for(let n=sink;n!==source;){
      const {v,e}=prev[n]
      e.cap=0
      graph[n][e.rev].cap=1
      n=v
    }
  }
  for(const {e,k,id} of assignments)if(!e.cap)rows[k].id=id
  return rows
}
function elapsed(a,now=Date.now()){
  const running = a.start===null ? 0 : Math.max(0,Math.min(a.end,now)-a.start)
  return Math.min(span,a.ms+running)
}
function settle(a,now=Date.now()){
  const ms=elapsed(a,now)
  return {...a,closed:Math.min(a.end,now),ms,fee:cents(ms)}
}

// Inspect the saved assignments against the original minute ranges, independently
// of the solver, its boolean availability cache, and the order of roster entries.
function inspectWeek(w, actual=[]){
  const cells=Array.from({length:56},(_,k)=>({...slotAt(k),k,ids:[],reasons:new Set(),pin:false}))
  const byPerson=w.windows.map(()=>days.map(()=>[]))
  const availability=w.windows.map(toGrid)
  for(const r of w.roster){
    if(r.id<0)continue
    const c=cells[indexOfSlot(r)]
    c.ids.push(r.id)
    if(c.ids.length>1)c.reasons.add('同机同一时段重复排班')
    if(!byPerson[r.id]){
      c.reasons.add('找不到该员工')
      continue
    }
    byPerson[r.id][r.d].push(c)
    if(!availability[r.id][r.d][r.t])c.reasons.add('超出可用时段')
  }
  for(const schedule of byPerson){
    for(const day of schedule){
      if(day.length<2)continue
      for(const c of day){
        c.reasons.add(day.some(other=>other!==c&&other.t===c.t)?'同一时间操作多台机器人':'同日安排多班')
      }
    }
  }
  for(const r of [...w.pins,...actual]){
    const c=cells[indexOfSlot(r)]
    c.pin=true
    if(r.id<0?c.ids.length>0:!c.ids.includes(r.id))c.reasons.add('与固定安排不符')
  }
  const issues=cells.filter(c=>c.reasons.size)
  const gaps=cells.filter(c=>!c.ids.length)
  return {cells,byPerson,availability,issues,gaps}
}
