const {inspectBlade,analyze,allowed}=require('./rules.js'),assert=require('node:assert/strict'),fs=require('node:fs');
const data=JSON.parse(fs.readFileSync(__dirname+'/实测.json','utf8')).results;
const full=[[0,0],[1,0],[1,1],[0,1]],zones={ban:[[.55,0],[1,0],[1,1],[.55,1]],walk:[]};
const c={sequence:true,dt:.5,limit:15,metres:16,start:'06:30',windows:'06:00-08:00,22:00-02:00'};
const road=(cfg={},kind='非机动车')=>{
 const pair=structuredClone([data.street01,data.street02]);
 for (const f of pair)for(const d of f.items)if(d.kind==='非机动车')d.kind=kind;
 return analyze(pair,zones,{...c,...cfg})[1].events
};
const current={box:[.45,.45,.55,.55],arm:{wrist:[.5,.5],elbow:[.5,.4]}};
const earlier={box:[.45,.45,.55,.55],arm:{wrist:[.6,.4],elbow:[.5,.4]}};
const fr=(obj,n=.1)=>({items:[obj],size:[600,600],people:[[.42-n,.3,.52-n,.6],[.48+n,.3,.58+n,.6]]});
const blade=(old,now=fr(current),cfg={})=>inspectBlade(now,old,current,full,{...c,...cfg});
const tests={
 '跨夜放宽':allowed('00:35',c.windows)&&!allowed('02:00',c.windows),
 '不设时段不放宽':!allowed('06:30',''),
 '低速降级':road({dt:4,start:''}).every(e=>e.quiet),
 '时段内中速降级':road({dt:1}).some(e=>e.quiet&&e.relaxed),
 '时段外中速普通提示':road({dt:1,start:'12:00'}).some(e=>!e.quiet),
 '放宽不压制快速混行':road().some(e=>e.speed&&e.nearest<3),
 '距离不满足不触发':!road({distance:1}).some(e=>e.speed),
 '人工推行排除':!road({},'推行').length,
 '轮椅排除':!road({},'轮椅').length,
 '童车排除':!road({},'婴儿车').length,
 '单图无动作':!blade(null).motion,
 '餐饮普通候选降级':blade(fr(current)).quiet,
 '前臂转角较大优先复核':blade(fr(earlier)).urgent&&!blade(fr(earlier)).quiet,
 '间隔过长不判挥动':!blade(fr(earlier),fr(current),{dt:2}).motion,
 '两人外移提醒':blade(fr(current),fr(current,.16)).outward===2&&blade(fr(current),fr(current,.16)).urgent,
 '不同尺寸不推断':!blade({...fr(earlier),size:[800,600]}).linked
};
console.log(tests);assert(Object.values(tests).every(Boolean));
fs.writeFileSync(__dirname+'/场景规则复测.json',JSON.stringify({tests,scope:'交通以两张合成图预测为基础更改条件。手腕、人群移动使用人工坐标，不能证明真实动作识别能力。'},null,2));
