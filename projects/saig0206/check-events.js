// Optional Node.js regression tests. Uses the actual exported model predictions.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {analyze}=require('./rules.js');
const {results}=JSON.parse(fs.readFileSync(__dirname+'/实测.json','utf8'));
const a=results.street01,b=results.street02;
const zones={ban:[[.59,.57],[.99,.57],[.99,.94],[.53,.94]],walk:[]};
const config={sequence:true,metres:16,dt:.5,limit:15};
const run=(f,c={})=>analyze(f,zones,{...config,...c}).at(-1);
const tests={
 '单图不报驶入':run([b]).entries===0,
 '两张图驶入一次':run([a,b]).entries===1,
 '反序离开不报驶入':run([b,a]).entries===0,
 '停留不重复计数':run([a,b,b]).entries===1,
 '两车连续出现去重':run([a,b,b]).flow===2,
 '按标定估速并检查人群':run([a,b]).events.some(x=>x.speed>15&&x.nearby>=2),
 '慢速不触发':!run([a,b],{dt:4}).events.some(x=>x.speed),
 '无标定不估速':!run([a,b],{metres:0}).events.some(x=>x.speed),
 '独立图片不关联':run([a,b],{sequence:false}).entries===0,
 '无行人不报穿行':!run([a,{...b,items:b.items.filter(i=>i.kind!=='行人')}]).events.some(x=>x.speed),
 '不同尺寸不关联':run([a,{...b,size:[600,400]}]).entries===0
};
console.log(tests);
assert(Object.values(tests).every(Boolean));
fs.writeFileSync(__dirname+'/事件复测.json',JSON.stringify({tests,example:run([a,b]),scope:'同一对 AI 图片的规则回归，未测每小时误报。'},null,2));
