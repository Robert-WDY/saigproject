async()=>{const c=window.core,ps=c.initialPeople(),rs=[],t=(name,ok,actual='')=>rs.push({name,ok,actual}),q={title:'送一把伞',type:0,place:0,minutes:10,radius:1000}
let r=c.rank(ps,q),a=c.nextBatch(ps,q),b=c.nextBatch(ps,q,a.map(p=>p.id))
t('候选非空且每轮最多3人',a.length===3&&b.length===3)
t('拒绝后换批',!b.some(p=>a.some(x=>x.id===p.id)))
t('无人时诚实返回空',c.nextBatch(ps.map(p=>({...p,online:false})),q).length===0)
t('时间不足拒绝',c.nextBatch(ps.map(p=>({...p,free:9})),q).length===0)
t('暂停接单不可派',c.rank(ps.map(p=>({...p,will:0})),q).length===0)
t('去重',c.rank(ps.concat(ps),q).length===r.length)
t('排序与规则一致',r.every((p,i)=>!i||p.total<=r[i-1].total))
t('失败不隐去',c.stats([{status:'failed',rounds:1}]).penalized>=10)
let sum=0
for(let [i,title] of ['取件','问数学','搬椅子','调投影','摆摊','带伞','改文稿','搬桌','修网','布展'].entries()){
 let ids=[],ok=false,k=0;for(;k<10&&!ok;){k++;let batch=c.nextBatch(ps,{...q,title,type:i%5,place:i%6,minutes:8+2*i},ids)
 if(batch.length>3||!batch.length)break
 ids.push(...batch.map(x=>x.id));ok=batch.some(x=>c.simulate(x,1200+i*11).accept)}
 sum+=ok?k:10;t(title,ok,k)}
 t('平均轮数含失败惩罚',sum/10<=3,sum/10)
 t('超长请求不派给闲时不足的人',c.rank(ps,{...q,minutes:150}).length===0)
 const base={...ps[0],free:18,place:0,will:65,credit:80,skills:[0],online:true}
 t('四因子独立复算',c.score(base,q).total===82.9,c.score(base,q).total)
 for(let [k,value] of Object.entries({place:1,free:13,will:50,credit:60}))t(k+'影响次序',c.score({...base,[k]:value},q).total<c.score(base,q).total)
 let counts=[]
 for(let i=0;i<100;i++){let tq={...q,type:i%5,place:i%6,minutes:5+i%35},ids=[],ok=false,k=0;while(k<10&&!ok){k++;let batch=c.nextBatch(ps,tq,ids);if(!batch.length)break;ids.push(...batch.map(x=>x.id));ok=batch.some(p=>c.simulate(p,3303+i*43).accept)}
 counts.push(ok?k:10)}
 t('百组不同种子含失败惩罚',counts.reduce((a,b)=>a+b,0)<=300,counts.reduce((a,b)=>a+b,0)/100)
 return rs}
