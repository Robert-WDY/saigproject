const assert=require('node:assert/strict');
const {diagnose,validName,price,samples}=require('./www/engine.js');
let count=0;
for(let i=0;i<6;i++)for(let j=0;j<5;j++)for(let v=0;v<4;v++)for(let m=0;m<4;m++)for(let n=0;n<5;n++)for(let b=0;b<3;b++){
 const r=diagnose(['测试',i,j,v,m,n,b]);
 assert.equal(r.first.title,['客服答疑助手','单据核对助手','岗位带教助手','商机跟进助手','周报汇总助手'][j]);
 assert.equal(new Set(r.plans.map(p=>p.title)).size,3);
 assert.equal(r.extra,[4,2,1,5][m]+[0,2,4,6,0][n]+[3,1,3][b]+[0,1,2,1][v]);
 assert.equal(r.total.days,r.extra+r.plans.reduce((s,p)=>s+p.base,0));
 assert.equal(r.total.high,r.plans.reduce((s,p)=>s+Math.ceil(p.days*1.25),0));
 for(let p of r.plans)assert(p.input&&p.test.length>24&&p.flow.length>28&&p.owner);
 count++;
}
assert.equal(price(diagnose(samples[1]).first),'¥19,530–¥24,955');
for(let s of ['承 诺 年 增 收 100 万元','保底收益翻倍','<svg onload=x>','123456789','１００％利润','R O I 300','  '])assert(!validName(s));
console.log(count,'combinations passed');

const briefFor=require('node:vm').runInNewContext(require('node:fs').readFileSync(__dirname+'/www/brief.js','utf8')+'\nbriefFor',{window:{addEventListener(){}}});
const testInputs=['小馆',3,0,1,1,0,0];
const answers=[1,1,2,2,2,2].map(turn=>({source:{turn,type:'对话确认'}}));
answers[1].source.quote='顾客总问包间能坐几人';
const trial={turn:1,anchor:'包间',title:'测试自动回复',step:'搭建知识库',example:'甲房可容纳八人',gate:'模拟五次'};
const history=[{q:'顾客总问包间能坐几人',trial},{q:'都是Excel表格，先不接系统，敏感数据不能上云'},{q:'先给我方案',stop:true}];
const brief=()=>briefFor(diagnose(testInputs),answers,testInputs,[],history);
assert.match(brief().step,/Excel/);
assert.doesNotMatch(brief().title,/自动回复/);
history[1].trial=trial;
assert.doesNotMatch(brief().title,/自动回复/);
history[1].trial={...trial,title:'前台查表',step:'查Excel'};
assert.equal(brief().title,'前台查表');
for(const gate of ['预计每月节约五千块','每月省两万','效率提高三倍','预计每天少花两小时']){
 history[1].trial={...trial,title:'测试',step:'查前台的表格',gate};
 assert.notEqual(brief().gate,gate);
}
console.log('Latest constraints and compatible trials passed');

const {caseBook}=require('./www/cases.js');
let variants=0;
for (const [topic,words] of [[null,''],[0,'包间'],[0,'还要确认空位，包间'],[0,'咨询'],[0,'实时状态'],[1,'分批'],[1,'编号不统一'],[1,'纸质'],[2,'培训'],[2,'找不到操作'],[3,'交接'],[3,'跟进'],[4,'周报'],[4,'去重'],[4,'解释变化']]){
 const [title,cases]=caseBook(topic,words);
 assert.equal(new Set(cases.map(x=>x.name)).size,3);
 for(const item of cases){
    const indices=item.options?item.options.map((_,i)=>i):[1,item.initial,item.max];
    for(const i of indices){
      const result=item.show(i,item.options?.[i]);
      assert.equal(result.length,2);
      assert(result.every(s=>typeof s==='string'&&s.length>1&&!/undefined|NaN|保证收益/.test(s)));
      variants++;
    }
 }
}
const [,stock]=caseBook(1,'分批');
assert.match(stock[0].show(36)[0],/差 4 件/);
assert.match(stock[0].show(40)[0],/数量一致/);
assert.match(stock[0].show(44)[0],/多 4 件/);
assert.match(caseBook(1,'编号不统一')[1][0].show(1)[1],/缺订单号/);
console.log(variants,'interactive example checks passed');
