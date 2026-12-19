'use strict';
// Time is a simulated Wuhan wall clock encoded in UTC minutes to avoid host time-zone shifts.
const names = '林小满 周予安 沈青 梁晓宇 程橙 孟星河 徐一一 苏晚 许乐 方言 江然 杨可 唐小米 乔木 陆阳 夏沐 余舟 齐悦 姜文 叶子 陈宁 安然'.split(' ');
const tasks = ['食堂顺路带饭','图书馆还书','代取快递','打印课堂讲义','帮忙搬书','借用羽毛球拍'];
const policy = {delivery:70, rating:30, pair:3, days:7, burst:3, minutes:10, ringHours:24};
const types=['重复互评','集中收星','三人循环'];
const conditions=[
  `${policy.days} 天内，同一对同学至少 ${policy.pair} 单互给五星，互换身份也合并统计。`,
  `${policy.minutes} 分钟内，同一人收到至少 ${policy.burst} 位不同同学给出的五星。`,
  `${policy.ringHours} 小时内，三人按求助方 → 帮忙方构成 A → B → C → A，三单均互给五星。`
];
const validOrder=o=>o.people.length===2 && o.people[0]!==o.people[1] && o.stars.length===2 && o.stars.every(s=>Number.isInteger(s)&&s>=0&&s<=5);
const paired=o=>validOrder(o) && o.state==='完成' && o.stars.every(s=>s>0);
const who=(o,p)=>o.people.indexOf(p);
const other=(o,p)=>o.people[1-who(o,p)];
function generate(){
  const rows=[];
  function add(a,b,minute,task,state='完成',stars=[5,5]){
    rows.push({id:'TT'+(1001+rows.length),people:[a,b],minute,task,state,stars:state==='完成'?stars:[0,0],tags:['','']});
  }
  const now=Date.UTC(2026,11,18,12,20)/60000;
  for(let b=21;b>0;b--)for(let a=b-1;a>=0;a--){
    const i=rows.length, swap=(a+b)%2===0;
    let state=i%17===0?'求助方违约':i%13===0?'帮忙方违约':i%23===0?'取消':'完成';
    if(!a) state=b===9||b===8?'帮忙方违约':b===10?'取消':'完成';
    const stars=[i%7===0?3:i%4?5:4,i%5===0?3:i%3?5:4];
    if(!a && b===1) stars.fill(0);
    if(!a && b===2) stars[1]=0;
    add(swap?b:a,swap?a:b,now-(230-i)*185,(!a && b<=3)?b-1:(i*7+b)%6,state,stars);
  }
  for(let i=0;i<3;i++){
    add(i===1?6:0,i===1?0:6,now-3600+i*1440,i);
    add(10+i,9,now-300+i*4,i+2,'完成',[5,4]);
    add(13+i,13+(i+1)%3,now-560+i*95,i+1);
  }
  return rows.sort((a,b)=>b.minute-a.minute);
}
function review(o,p,stars,tag=''){
  const i=who(o,p);
  if(!validOrder(o)||o.state!=='完成'||i<0||o.stars[i]||!Number.isInteger(stars)||stars<1||stars>5) return false;
  o.stars[i]=stars; o.tags[i]=tag; return true;
}
function detect(rows){
  const hits=new Map(), sorted=rows.filter(paired).sort((a,b)=>a.minute-b.minute);
  const perfect=sorted.filter(o=>o.stars[0]===5&&o.stars[1]===5);
  function hit(k,group,subject){
    const key=k+'-'+group.map(o=>o.id).sort().join('-');
    if(!hits.has(key)) hits.set(key,{key,k,group,subject});
  }
  // Only maximal windows for each actor or unordered pair need to be reported.
  function windows(items,duration,min,distinct,emit){
    let left=0;
    for(let right=0;right<items.length;right++){
      while(items[right].minute-items[left].minute>duration)left++;
      if(right+1<items.length && items[right+1].minute-items[left].minute<=duration)continue;
      const group=items.slice(left,right+1);
      if(distinct(group)>=min)emit(group);
    }
  }
  const pairs=new Map(), targets=new Map(),out=new Map();
  function push(map,key,o){if(!map.has(key))map.set(key,[]);map.get(key).push(o)}
  for(const o of perfect){
    push(pairs,[...o.people].sort((a,b)=>a-b).join('/'),o);
    push(out,o.people[0],o);
  }
  for(const items of pairs.values()) windows(items,policy.days*1440,policy.pair,g=>g.length,g=>hit(0,g,g[0].people));
  for(const o of sorted) o.stars.forEach((s,i)=>{if(s===5)push(targets,o.people[1-i],o)});
  for(const [p,items] of targets) windows(items,policy.minutes,policy.burst,
    g=>new Set(g.map(o=>other(o,p))).size,g=>hit(1,g,[p]));
  for(const x of perfect){
    const [a,b]=x.people;
    for(const y of out.get(b)||[]){
      const c=y.people[1];
      if(a===c||Math.abs(y.minute-x.minute)>policy.ringHours*60)continue;
      for(const z of out.get(c)||[]){
        if(z.people[1]!==a)continue;
        const group=[x,y,z].sort((s,t)=>s.minute-t.minute);
        if(group[2].minute-group[0].minute<=policy.ringHours*60)hit(2,group,[a,b,c]);
      }
    }
  }
  return [...hits.values()];
}
function held(cases,released){
  return new Set(cases.filter(c=>!released.includes(c.key)).flatMap(c=>c.group.map(o=>o.id)));
}
function credit(rows,p,hold){
  const mine=rows.filter(o=>validOrder(o)&&who(o,p)>=0);
  const valid=mine.filter(o=>!hold.has(o.id)&&o.state!=='取消');
  const completed=valid.filter(o=>o.state==='完成');
  const broken=valid.filter(o=>o.state===(who(o,p)===0?'求助方违约':'帮忙方违约'));
  const total=completed.length+broken.length;
  const ratings=completed.filter(paired).map(o=>o.stars[1-who(o,p)]);
  const count=ratings.length,sum=ratings.reduce((a,b)=>a+b,0);
  const average=count?sum/count:3;
  const rate=total?completed.length/total:null;
  // Integer ratio for exact half-up rounding at one decimal place.
  const n=count||1, den=total*n*5;
  const num=policy.delivery*completed.length*n*5+policy.rating*(count?sum:3)*total;
  const score=total? (Math.floor((20*num+den)/(2*den))/10).toFixed(1):'暂无';
  return {mine,done:completed.length,broken:broken.length,total,rate,count,sum,average,score,
    frozen:mine.filter(o=>hold.has(o.id)).length,pending:mine.filter(o=>o.state==='完成'&&!o.stars[who(o,p)]).length};
}
if(typeof module!=='undefined')module.exports={generate,names,tasks,policy,conditions,types,review,detect,held,credit,paired,who,other};
