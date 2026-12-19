const test=require('node:test'),assert=require('node:assert/strict');
const {generate,detect,credit,held,review,names}=require('../src/engine');
const rows=generate(),cases=detect(rows),hold=held(cases,[]);
let seq=0;
function order(a,b,minute,stars=[5,5],state='完成'){return {id:String(++seq),people:[a,b],minute,stars,state,tags:['','']}}
const has=(k,orders)=>detect(orders).some(c=>c.k===k);
const calc=(arr,p=0)=>credit(arr,p,new Set());
test('240 unique records, 22 classmates, 3 expected groups',()=>{
 assert.equal(rows.length,240);assert.equal(new Set(rows.map(o=>o.id)).size,240);
 assert.ok(rows.every(o=>o.people[0]!==o.people[1]&&o.people.every(p=>names[p])));
 assert.equal(new Set(rows.flatMap(o=>o.people)).size,22);
 assert.deepEqual(cases.map(c=>c.group.map(o=>o.id)),[
  ['TT1232','TT1235','TT1238'],['TT1233','TT1236','TT1239'],['TT1234','TT1237','TT1240']]);
 assert.equal(hold.size,9);
 assert.deepEqual(detect(rows.filter(o=>!hold.has(o.id))),[]);
});
test('independent recalculation for every student before and after releasing each group',()=>{
 for(const h of [hold,...cases.map(c=>held(cases,[c.key])),new Set()]){
  names.forEach((_,p)=>{
   let d=0,f=0,n=0,s=0;
   for(const o of rows){
    const [a,b]=o.people;
    if(h.has(o.id)||a!==p&&b!==p)continue;
    if(o.state==='完成'){
     d++;if(!o.stars.includes(0)){n++;s+=o.stars[a===p?1:0]}
    }else if(a===p&&o.state==='求助方违约'||b===p&&o.state==='帮忙方违约')f++;
   }
   const actual=credit(rows,p,h);
   assert.deepEqual([actual.done,actual.broken,actual.count,actual.sum],[d,f,n,s]);
   assert.equal(actual.score,(Math.round((70*d/(d+f)+6*(n?s/n:3))*10+1e-9)/10).toFixed(1));
  });
 }
});
test('public 87.0 example, neutral fallback, absent denominator, exclusions and exact rounding',()=>{
 const a=Array.from({length:9},(_,i)=>order(0,1,i,[4,[5,3][i]||0]));
 a.push(order(0,1,9,[0,0],'求助方违约'),order(1,0,10,[0,0],'求助方违约'),order(0,1,11,[0,0],'取消'));
 assert.equal(calc(a).score,'87.0');assert.equal(calc(a).total,10);
 assert.equal(calc([]).score,'暂无');assert.equal(calc([a[2]]).score,'88.0');
 assert.equal(calc([a[9]]).score,'18.0');
 assert.equal(calc([order(0,1,0)]).score,'100.0');
 assert.equal(calc(Array.from({length:8},(_,i)=>order(0,1,i,[2,i?4:5]))).score,'94.8');
});
test('only participants can rate once after completion, blind until both submit',()=>{
 const a=generate(),o=a[0],score=()=>credit(a,0,hold).score;
 assert.equal(score(),'91.1');
 for(const n of [0,6,1.5,NaN,'5'])assert.equal(review(o,0,n),false);
 assert.equal(review(o,3,4),false);
 for(const state of ['取消','帮忙方违约','求助方违约','进行中'])assert.equal(review(order(0,1,0,[0,0],state),0,5),false);
 assert.equal(review(o,0,5),true);assert.equal(review(o,0,2),false);assert.equal(score(),'91.1');
 assert.equal(review(o,1,5),true);assert.equal(score(),'91.4');
 assert.equal(credit(a,1,hold).score,'95.1');
});
test('unordered pair at seven days inclusive, no sub-threshold or incomplete hit',()=>{
 const a=[order(0,1,0),order(1,0,100),order(0,1,10080)];
 assert.ok(has(0,a));a[2].minute++;assert.ok(!has(0,a));a[2].minute=200;
 a[2].stars=[5,4];assert.ok(!has(0,a));a[2].stars=[5,0];assert.ok(!has(0,a));
});
test('burst requires distinct senders, either role, at most ten minutes',()=>{
 const a=[order(0,1,2,[4,5]),order(2,0,7,[5,4]),order(0,3,12,[4,5])];
 assert.ok(has(1,a));a[2].minute++;assert.ok(!has(1,a));a[2]=order(0,1,12,[4,5]);assert.ok(!has(1,a));
});
test('directed triangle covers non-chronological cycles, excludes a chain and late closure',()=>{
 const a=[order(0,1,0),order(2,0,50),order(1,2,1440)];
 assert.ok(has(2,a));a[2].minute++;assert.ok(!has(2,a));a[2]=order(2,1,5);assert.ok(!has(2,a));
});
test('overlap stays excluded until every hit is released',()=>{
 const a=[order(0,1,0),order(0,1,30),order(0,1,60),order(1,2,70),order(2,0,80)];
 const c=detect(a);
 assert.ok(held(c,c.filter(z=>!z.k).map(z=>z.key)).has(a[0].id));
 assert.equal(held(c,c.map(z=>z.key)).size,0);
});
