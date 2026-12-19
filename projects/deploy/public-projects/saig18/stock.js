
// Monetary unit: cents. Stock unit: kg, recipe unit: g/bowl. Persist only in the selected book.
function stockDefaults(demo=false){
 const prices=Object.entries(menu).map(([name,price])=>({name,price}));
 const inventory=[
 ['鲜面条','*',150,6,6],['鱼籽','鱼籽炸酱面',15,.35,72],
 ['猪肉','鱼籽炸酱面',45,1.2,30],['牛肉','牛肉面',60,.5,68],['芝麻酱','热干面',25,1,24]
 ].map(([name,dish,grams,kg,cost])=>({name,dish,grams,kg:demo?kg:0,cost:demo?cost:0,reserve:0,since:0}));
 return {period:7,extra:0,inventory,prices}
}
function stockName(name){return name==='面条'?'鲜面条':name==='鱼子'?'鱼籽':name}
function itemCount(item,r){
 if(r.kind==='buy'){
   if(stockName(r.name)!==stockName(item.name))return 0;
   const unit={斤:500,公斤:1000,千克:1000,克:1,两:50}[r.unit];
   return unit?r.qty*unit:null
 }
 return isBowl(r)&&(item.dish==='*'||item.dish===r.name)?-item.grams*r.qty:0
}
function stockAnalysis(data,date,config){
 const start=shift(date,1-config.period),prior=shift(start,-config.period);
 const current=[],previous=[];
 for(const r of data){
   if(r.date<prior||r.date>date||r.kind!=='sale'||!isBowl(r))continue;
   (r.date>=start?current:previous).push(r)
 }
 const daysFor=arr=>new Set(arr.map(r=>r.date)).size;
 const days=daysFor(current),sum=totals(current).bowls,base=sum/(days||1);
 const oldDays=daysFor(previous),oldBase=totals(previous).bowls/(oldDays||1);
 const soldToday=data.filter(r=>r.date===date&&r.kind==='sale');
 const orders=new Set(soldToday.map(r=>r.orderId||r.id)).size;
 const sold=+totals(soldToday).bowls.toFixed(2);
 const count=days?Math.ceil(Math.max(base,sold)-1e-9)+config.extra:0;
 const shares=new Map(),byDish=new Map();
 for(const r of current){
   shares.set(r.name,(shares.get(r.name)||0)+r.qty);
   if(r.date===date)byDish.set(r.name,(byDish.get(r.name)||0)+r.qty)
 }
 const plan=Array.from(shares,([name,n])=>{
   const todayQty=byDish.get(name)||0,raw=todayQty+n*(count-sold)/sum;
   return {name,n,todayQty,raw,qty:Math.floor(raw)}
 });
 const extra=count-plan.reduce((s,r)=>s+r.qty,0);
 plan.sort((a,b)=>(b.raw-b.qty)-(a.raw-a.qty)).slice(0,extra).forEach(r=>r.qty++);
 plan.sort((a,b)=>b.qty-a.qty);
 const materials=config.inventory.map(item=>{
    const bowls=item.dish==='*'?count:(plan.find(x=>x.name===item.dish)?.qty||0);
    let incoming=0,used=0,unmatched=0;
    for(const r of data){
      if(!r.recordedAt||r.recordedAt<=item.since||r.date>date||(item.countDate&&r.date<item.countDate))continue;
      const delta=itemCount(item,r);
      if(delta===null){unmatched++;continue}
      if(delta>0)incoming+=delta;else used-=delta
    }
    const stock=Math.round(item.kg*1000+incoming-used),onHand=Math.max(stock,0);
    const gross=Math.round(bowls*item.grams),gap=days?Math.max(0,gross+Math.round(item.reserve*1000)-onHand):0;
    const buy=Math.ceil(gap/100)/10;
    return {...item,bowls,incoming,used,stock,onHand,gross,buy,budget:Math.round(buy*Math.round(item.cost*100)),unmatched}
 });
 const budget=materials.reduce((a,x)=>a+x.budget,0);
 const missing=materials.filter(x=>x.buy>0&&!x.cost).length;
 const need=materials.filter(x=>x.buy>0).length;
 return {days,sum,base,oldDays,oldBase,sold,orders,count,start,plan,materials,budget,need,missing}
}
if(typeof module!=='undefined')Object.assign(module.exports,{stockAnalysis,stockDefaults,itemCount})

