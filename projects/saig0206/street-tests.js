'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {analyze,pushEvidence,homography,inspectBlade}=require('./rules.js');
const ground={points:[[.35,.1],[.65,.1],[.95,.9],[.05,.9]],width:6,depth:12};
const map=homography(ground);
const near=(a,b)=>Math.abs(a-b)<1e-6;
const vehicle=x=>({kind:'机动车',cls:3,score:.81,box:[x-.1,.5,x+.1,.8]});
const person=x=>({cls:0,kind:'行人',box:[x-.05,.15,x+.05,.8],
 pose:{5:[x,.22],6:[x,.24],9:[x+.095,.51],11:[x,.53],13:[x,.64],15:[x,.8]}});
const frame=(x,...items)=>({size:[1000,1000],items:x==null?[]:[vehicle(x),...items]});
const z={walk:[],ban:[[.4,.4],[.97,.4],[.97,.95],[.4,.95]]};
const cfg={sequence:true,metres:20,dt:1,limit:15,distance:3};
const slow=analyze([frame(.33,person(.22)),frame(.4,person(.29))],z,cfg)[1];
const crowd=x=>frame(x,person(x+.05),person(x-.04));
const fast=analyze([crowd(.3),crowd(.45),crowd(.6),frame(null),crowd(.85)],z,{...cfg,dt:.5});
const chair=frame(.45);Object.assign(chair.items[0],{screen:{vehicle:.48,chair:0},context:'轮椅',kind:'轮椅'});
const restore=()=>analyze([frame(.3),chair],z,{...cfg,dt:.5})[1];
const tests={
 '四角对应米制矩形':ground.points.every((p,i)=>near(map(p)[0],[0,6,6,0][i])&&near(map(p)[1],[0,0,12,12][i])),
 '同像素远处位移是近处三倍':near(map([.6,.1])[0]-3,(map([.6,.9])[0]-3)*3),
 '标定面外不外推':map([.1,.1])===null,
 '自交拒绝':!homography({...ground,points:[[0,0],[1,1],[0,1],[1,0]]}),
 '退化拒绝':!homography({...ground,depth:0}),
 '米制估速':near(analyze([frame(.4),frame(.5)].map(f=>{f.items[0].box[3]=.9;return f}),{...z,ground},cfg)[1].observations[0].speed,2.4),
 '无脚点不自动排除':!pushEvidence(vehicle(.5),[{...person(.4),pose:{}}],3,1).pushed,
 '偏侧直立慢行静默':slow.observations[0].evidence.pushed&&slow.flow===0&&slow.events.length===0,
 '步速临界':pushEvidence(vehicle(.5),[person(.4)],5.4,1).pushed&&!pushEvidence(vehicle(.5),[person(.4)],5.41,1).pushed,
 '居中不自动排除':!pushEvidence(vehicle(.5),[person(.5)],3,1).pushed,
 '速度不明不自动排除':!pushEvidence(vehicle(.5),[person(.4)],null,1).pushed,
 '连续快速混行只报一次':fast.flatMap(o=>o.events).filter(e=>e.speed).length===1,
 '遮挡后续接':fast.at(-1).observations[0].id===1&&fast.at(-1).flow===1,
 '快速目标回查':restore().observations[0].restored,
 '超时丢失分轨':analyze([frame(.45),frame(),frame(),frame(),frame(.45)],z,cfg).at(-1).flow===2
};
chair.items[0].screen={vehicle:0,chair:.8};
tests['轮椅有独立证据时不因位移误配而恢复']=restore().observations[0].excluded;
chair.items[0].manual=true;
tests['人工排除不恢复']=restore().observations.length===0;
const target=arm=>({arm,box:[.48,.43,.52,.52]});
const arm={side:9,person:0,wrist:[.5,.5],elbow:[.45,.5]};
const pic=(d,x=.12)=>({size:[1000,1000],items:[d],people:[...[.5,.5-x,.5+x].map(c=>[c-.02,.3,c+.02,.7])]});
const d=target(arm),now=pic(d),before=pic(target({...arm,wrist:[.45,.43]}));
const test=(a,b)=>inspectBlade(a,b,a.items[0],z.ban,{sequence:true,dt:.25});
Object.assign(tests,{
 '单帧没有动态升级':!test(now,null).urgent,
 '同侧急转突破餐饮降级':test(now,before).urgent&&test(now,before).stallHit,
 '左右手不串联':!test(now,pic(target({...before.items[0].arm,side:10}))).urgent,
 '平静经过留档':test(now,now).risk===1,
 '两人外移且近手才升级':test(pic(d,.18),now).urgent&&!test(pic(target(null),.18),now).urgent
});
console.log(tests);assert(Object.values(tests).every(Boolean));
const pairs=JSON.parse(fs.readFileSync(__dirname+'/challenge/results.json','utf8')).filter(r=>r.mode==='02');
const poses=pairs.map(row=>{
 const v=row.result.items.filter(d=>[1,3].includes(d.cls)).sort((a,b)=>b.score-a.score)[0];
 const h=row.result.items.filter(d=>d.cls===0);
 const pose=v&&pushEvidence(v,h,3.6,row.result.size[1]/row.result.size[0]);
 return {file:row.file,label:row.group,vehicle:!!v,pose,push:!!pose?.pushed}
});
console.log(poses.map(o=>[o.file,o.vehicle,o.push]));
fs.writeFileSync(__dirname+'/街区规则复测.json',JSON.stringify({tests,poses,scope:'前半使用模拟坐标。后半对生成图片的最高分两轮框及实际姿态统一假设 1 m/s，仅作姿态排查。没有实测运动。'},null,2));

