const {test}=require('node:test'),assert=require('node:assert/strict');
const {generate,detect,credit,held,review,paired,names}=require('../src/engine');
let i=0;
const row=(a,b,minute,stars=[5,5])=>({people:[a,b],minute,stars,id:'XX'+(++i),state:'完成',tags:['','']});
test('self-dealing and malformed scores do not pass mutual review',()=>{
 const self=row(0,0,0,[0,0]);
 assert.equal(review(self,0,5),false);
 for(const stars of [[5,2.5],[5,'5'],[5],[]])assert.equal(paired(row(1,0,0,stars)),false);
 assert.equal(detect([row(0,0,0),row(0,0,1),row(0,0,2)]).length,0);
});
test('two partially overlapping 10min windows retain shared orders on release',()=>{
 const rs=[0,4,8,12].map((m,k)=>row(k+1,0,m,[5,4])).reverse();
 const c=detect(rs);
 assert.deepEqual(c.map(z=>z.group.map(o=>o.minute)),[[0,4,8],[4,8,12]]);
 assert.deepEqual([...held(c,[c[0].key])],rs.slice(0,3).reverse().map(o=>o.id));
 assert.equal(credit(rs,0,held(c,[])).score,'暂无');
 assert.equal(credit(rs,0,held(c,[c[0].key])).done,1);
});
test('unilateral five-star does not trigger fraud until second submission',()=>{
 const rs=[row(1,0,0,[5,4]),row(0,2,5,[2,5]),row(3,0,10,[5,0])];
 assert.equal(detect(rs).length,0);
 assert.equal(review(rs[2],0,1),true);
 assert.equal(detect(rs)[0].k,1);
 assert.equal(credit(rs,0,held(detect(rs),[])).score,'暂无');
});
test('all 8 release masks and 22 students match independent JSON integer oracle',()=>{
 const data=require('../模拟订单.json'),rows=generate(),cases=detect(rows);
 const groups=[[1232,1235,1238],[1233,1236,1239],[1234,1237,1240]];
 assert.equal(data.length,240);
 for(let mask=0;mask<8;mask++){
  const skip=new Set(groups.flatMap((g,i)=>mask&(1<<i)?[]:g).map(x=>'TT'+x));
  const h=held(cases,cases.filter(c=>mask&(1<<c.k)).map(c=>c.key));
  assert.deepEqual(h,skip);
  names.forEach((name,p)=>{
   let ok=0,bad=0,s=0,n=0;
   for(const o of data){
    const role=o.求助方===name?'求助方':o.帮忙方===name?'帮忙方':null;
    if(!role||skip.has(o.订单号))continue;
    if(o.状态===role+'违约')bad++;
    if(o.状态!=='完成')continue;
    ok++;
    if(o.求助方给出星数*o.帮忙方给出星数){
      n++;s+=role==='求助方'?o.帮忙方给出星数:o.求助方给出星数;
    }
   }
   const c=credit(rows,p,h);
   const units=BigInt(700*ok*n+60*s*(ok+bad)),den=BigInt(n*(ok+bad));
   const tenth=units/den+((units%den)*2n>=den?1n:0n);
   assert.deepEqual([c.rate,c.score],[ok/(ok+bad),(Number(tenth)/10).toFixed(1)]);
  });
 }
});
