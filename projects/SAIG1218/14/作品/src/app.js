const $=s=>document.querySelector(s);
const storeKey='tuntun14.v1';
let rows=generate(),released=[],person=0,page=0,filter='全部',query='',limit=10,scope='我的订单',selected=0,cases,hold,stars,tag,active,previous,local=true;
const editable=new Set(rows.filter(o=>o.state==='完成'&&!paired(o)).map(o=>o.id));
const tabs=['我的信用','互助订单','异常复核','公开规则'];
const statusList=['全部','待我评价','待对方评价','已互评','暂缓计分','未完成'];
let snapshot=null;
function recalc(){cases=detect(rows);hold=held(cases,released)}
try{
  snapshot=localStorage.getItem(storeKey); const saved=JSON.parse(snapshot);
  if(saved){
    for(const o of rows) o.people.forEach((p,i)=>{
      const a=saved.reviews?.[o.id]?.[i];
      if(a)review(o,p,a[0],String(a[1]));
    });
    if(Array.isArray(saved.released))released=saved.released;
    if(Number.isInteger(saved.person)&&names[saved.person])person=saved.person;
  }
}catch{local=false}
function save(){
  const reviews=Object.fromEntries(rows.filter(o=>editable.has(o.id)).map(o=>[o.id,o.stars.map((s,i)=>[s,o.tags[i]])]));
  try{snapshot=JSON.stringify({reviews,released,person});localStorage.setItem(storeKey,snapshot)}catch{local=false}
}
function esc(s){return String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;').replaceAll('>','&gt;')}
function date(o){return new Date(o.minute*60000).toISOString().slice(5,16).replace('T',' ').replace('-','/')}
function btn(label,act,cls='',attrs=''){return `<button class="${cls}" data-act="${act}" ${attrs}>${label}</button>`}
const arrow=icon('next',15);
const nav=()=>tabs.map((t,i)=>btn(icon(['home','orders','risk','rules'][i])+t,'page:'+i,i===page?'on':'')).join('');
function avatar(p){return `<span class="avatar c${p%5}">${names[p].slice(-1)}</span>`}
function symbol(o){return `<span class="symbol c${[1,2,0,3,4,2][o.task]}">${icon(['food','rules','box','print','box','star'][o.task],23)}</span>`}
function stat(p=person){return credit(rows,p,hold)}
function pct(s){return s.rate===null?'—':(s.rate*100).toFixed(1)+'%'}
function status(o){
  if(o.state!=='完成')return o.state;
  if(hold.has(o.id))return '暂缓计分';
  if(paired(o))return '已互评';
  if(who(o,person)<0)return '互评中';
  return o.stars[who(o,person)]?'待对方评价':'待我评价';
}
function title(t,note,action=''){
  return `<div class="title"><div><h1>${t}</h1>${note?'<p>'+note+'</p>':''}</div>${action}</div>`;
}
function home(){
  const s=stat();
  const metrics=[
    ['check','履约率',pct(s),`履约 ${s.done} / ${s.total} 单`,2],
    ['star','收到的评分',s.count?s.average.toFixed(2):'—',`${s.count} 条有效评价`,1],
    ['orders','已履约',s.done+'<small> 单</small>',`本人违约 ${s.broken} 单`,0],
    ['bubble','待我评价',s.pending+'<small> 单</small>',s.pending?'去评价 '+arrow:'全部完成',3]
  ];
  return title('我的互助信用','',`<div class="local"><span>${icon('lock',14)} 仅限互助 · 本地模拟</span>${btn(icon('reset',16)+'重置演示','reset','plain')}</div>`)+
  `<div class="overview"><section class="hero">${scene}<div class="heroContent"><div class="label">${icon('risk',21)} 互助信用分</div>
    <div class="score">${s.score}<small> / 100</small></div>
    ${btn('查看计分明细 '+icon('arrow',17),'math','light')}</div></section>
    <section class="card metrics">${metrics.map(([ico,t,v,n,k],i)=>btn(`<span class="symbol c${k}">${icon(ico,22)}</span><span><span class="metricTitle">${t}</span><b>${v}</b><span class="metricNote">${n}</span></span>`,i<2?'math':i===2?'done':'todo','metric')).join('')}</section>
  </div><section class="card recent"><div class="bar"><h2>近期互助</h2>${btn('全部订单 '+arrow,'page:1','link')}</div>
    <div class="filters">${filters(['全部','待我评价','已互评','暂缓计分'])}</div>
    ${listHTML()}</section>`;
}
function filters(opts=statusList){return opts.map(t=>btn(t,'filter:'+t,filter===t?'chip active':'chip')).join('')}
function result(){
  return rows.filter(o=>(scope==='全部模拟订单'||who(o,person)>=0)&&
    (filter==='全部'||filter==='未完成'&&o.state!=='完成'||filter==='已履约'&&o.state==='完成'&&!hold.has(o.id)||filter===status(o))&&
    [o.id,tasks[o.task],...o.people.map(p=>names[p])].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
}
function row(o){
  const mine=who(o,person)>=0,st=status(o);
  const style=({'待我评价':'c0','待对方评价':'c3','已互评':'c2','暂缓计分':'c1'})[st]||'c4';
  const action=st==='待我评价';
  return `<div class="row">
   <div class="info">${symbol(o)}<div><strong>${tasks[o.task]}</strong><small>${o.id}　·　${mine?(who(o,person)?'我帮忙':'我求助'):'模拟订单'}</small></div></div>
   <span class="peer">${mine?avatar(other(o,person))+names[other(o,person)]:o.people.map(p=>names[p]).join(' → ')}</span>
   <span class="date">${date(o)}</span><span class="badge ${style}">${st}</span>
   ${btn(action?'去评价':'查看详情','open:'+o.id,action?'primary compact':'border compact')}</div>`;
}
function listHTML(){
  const a=result(), n=page===0?5:limit;
  return (page===1?`<div class="bar count">共 ${a.length} 单<span>按订单结束时间倒序</span></div>`:'')+
    (a.length?a.slice(0,n).map(row).join(''):'<div class="empty">暂无符合条件的订单</div>')+
    (a.length>n&&page===1?btn('加载更多 '+icon('down',16),'more','more'):'');
}
function orders(){
  return title('互助订单','共 '+rows.length+' 条模拟记录，可按同学、订单号或任务查找。',btn('查看计分明细 '+arrow,'math','link'))+
   `<section class="card recent"><div class="tools"><div class="toggle">${['我的订单','全部模拟订单'].map(t=>btn(t,'scope:'+t,scope===t?'on':'')).join('')}</div>
   <label class="search">${icon('search',17)}<input type="search" id="query" aria-label="搜索订单" placeholder="搜索订单号、任务或同学" value="${esc(query)}"></label></div>
   <div class="filters">${filters([...statusList,'已履约'])}</div><div id="list">${listHTML()}</div></section>`;
}
function evidence(c){
  const span=c.group.at(-1).minute-c.group[0].minute;
  const duration=span%60===0?span/60+' 小时':span+' 分钟';
  const ns=c.subject.map(p=>names[p]);
  if(c.k===0)return ns.join(' 与 ')+`在 ${duration}内有 ${c.group.length} 单互给五星。`;
  if(c.k===1)return ns[0]+`在 ${duration}内收到 ${new Set(c.group.map(o=>other(o,c.subject[0]))).size} 位同学的五星。`;
  return [...ns,ns[0]].join(' → ')+`，${duration}内闭环，三单均互给五星。`;
}
function risk(){
  return title('异常复核',`已检查 ${rows.length} 单，发现 ${cases.length} 组线索，${hold.size} 单暂缓计分。命中仅供复核。`,btn('查看公开规则 '+arrow,'page:3','link'))+
  `<div class="riskGrid">${types.map((t,k)=>btn(`<span class="symbol c${[0,1,3][k]}">${icon(['loop','bolt','ring'][k],23)}</span><b>${t}</b><span>${cases.filter(c=>c.k===k).length} 组</span><p>${conditions[k]}</p>`,'risk:'+k,'riskCard card '+(selected===k?'selected':''))).join('')}</div>`+
  (cases.filter(c=>c.k===selected).map(c=>{
    const cleared=released.includes(c.key);
    return `<section class="card recent"><div class="bar"><h2>${types[c.k]} · 订单证据</h2><span class="badge ${cleared?'c2':'c1'}">${cleared?'本组已放行':'待复核'}</span></div>
    <p class="evidence">${evidence(c)}</p>
    ${c.group.map(o=>`<div class="proof"><b>${o.id}</b><span>${date(o)}</span><strong>${o.people.map(i=>names[i]).join(' → ')}</strong><span>${o.stars.join(' 星 / ')} 星</span>${btn('详情 '+arrow,'open:'+o.id,'link')}</div>`).join('')}
    <div class="bar decision"><p>左为求助方，右为帮忙方。星数按双方给出的顺序排列。</p>${btn(cleared?'撤销放行':'复核并放行','decide:'+c.key,'border')}</div></section>`
  }).join('')||'<div class="card empty">未发现此类线索</div>');
}
function rules(){
 return `<article class="card rules"><div class="bar"><strong>豚豚互助　/　SAIG #14</strong><span>公开规则　v1.0</span></div>
 <h1>互助信用怎么算？</h1>
 <p>只在同学互助中使用，不向外提供信用分。演示使用 22 位虚拟同学、240 条模拟订单，无真实支付。</p>
 <h2>01　完成后，双方各评一次</h2>
 <p>仅求助方和帮忙方可互评，每人给对方 1 至 5 星，提交后锁定。双方交齐才公开并计星。只有一方提交时，正常完成的订单仍计履约。取消和违约订单不能评价。</p>
 <h2>02　先看履约，再看收到的星数</h2>
 <div class="formula">信用分 ＝ ${policy.delivery} × 履约率 ＋ ${policy.rating} × 收到的平均星数 ÷ 5</div>
 <p><b>履约率</b> ＝ 完成单数 ÷（完成单数 ＋ 本人违约单数）。两个角色合并统计，排除取消和对方违约。分母为零时暂无履约率和信用分。</p>
 <p><b>平均星数</b> ＝ 有效收到的星数之和 ÷ 有效评价数。没有有效评价时按 3 星计算。全程用原值，只将最终信用分四舍五入至一位小数，满分 100。</p>
 <p class="example"><b>手算示例</b>　完成 9 单，本人违约 1 单，收到 5 星和 3 星各一次。履约率为 90%，均星为 4，信用分为 70 × 0.9 ＋ 30 × 4 ÷ 5 ＝ 87.0 分。</p>
 <h2>03　三种情况先复核</h2>
 <p>仅检查已互评订单，以订单结束时间计算滚动窗口，包含时间边界。</p>
 ${types.map((t,i)=>`<div class="ruleLine"><b>${t}</b><span>${conditions[i]}</span></div>`).join('')}
 <p>命中组内所有订单暂时从双方履约和评分中剔除，不直接判定作弊。核实为正常互助后可整组放行并重算。同一单命中多组时，全部放行后才恢复。</p>
 <footer>武汉市青年卡 · 豚豚　 /　同学互助场景专用　　　　　　　　　2026.12.18</footer></article>`;
}
function draw(){
  recalc();
  $('#app').innerHTML=`<header><div class="navWrap"><div class="brand">${logo}豚豚互助</div><nav>${nav()}</nav>
  ${btn(avatar(person)+names[person]+icon('down',16),'users','profile','aria-label="切换虚拟同学"')}</div></header>
  <main>${[home,orders,risk,rules][page]()}</main>
  <footer>${icon('lock',15)} 仅限同学互助场景 · 信用分不对外提供　 |　 ${local?'本地模拟':'临时模拟，刷新后可能重置'} · ${rows.length} 条订单</footer>`;
}
function go(n,f='全部'){
  page=n; filter=f;query='';scope='我的订单';limit=10;draw();window.scrollTo(0,0);
}
function modal(t,body){
 const d=$('dialog');
 d.innerHTML=`<div class="bar"><h2 id="dialogTitle">${t}</h2>${btn(icon('close',21),'close','x','aria-label="关闭"')}</div>${body}`;
 if(!d.open)d.showModal();
 d.scrollTop=0;
}
function closeDialog(){$('dialog').close()}
function math(){
  const s=stat();
  modal('计分明细',`<div class="mathTop"><span>${names[person]} 的互助信用分</span><b>${s.score}</b></div>
   <div class="calc"><b>履约部分 · 70 分</b><p>完成 ${s.done} 单，本人违约 ${s.broken} 单，履约率 ${pct(s)}</p>
   <strong>${s.total?'70 × '+s.done+' ÷ '+s.total+' ≈ '+(s.rate*70).toFixed(2):'暂无有效订单'}</strong></div>
   <div class="calc"><b>评价部分 · 30 分</b><p>收到 ${s.count} 条有效评价，合计 ${s.sum} 星</p>
   <strong>${s.count?'30 × '+s.sum+' ÷ '+s.count+' ÷ 5':'无有效评价，按 3 星'} ≈ ${(6*s.average).toFixed(2)}</strong></div>
   <div class="formula">${s.total?'70 × '+s.done+'/'+s.total+' ＋ 30 × '+(s.count?s.sum+'/'+s.count:'3')+' ÷ 5 ≈ '+s.score:'无履约分母，暂不计分'}</div>
   <p>分项展示近似值，用原值合计后取一位小数。共 ${s.mine.length} 单，暂缓 ${s.frozen} 单，取消或对方违约 ${s.mine.length-s.total-s.frozen} 单。</p>
   <div class="actions">${btn('公开规则','page:3','border')}${btn('核对我的订单','page:1','primary')}</div>`);
}
function openOrder(id){
 active=rows.find(o=>o.id===id);stars=0;tag='';previous=null;showOrder();
}
function showOrder(){
 const o=active,i=who(o,person),can=i>=0&&o.state==='完成'&&!o.stars[i],both=paired(o);
 const heading=`<div class="orderTitle">${symbol(o)}<div><strong>${tasks[o.task]}</strong><small>${o.id}　·　${date(o)}　·　${o.state==='完成'?'已完成':o.state}</small></div></div>
 <div class="people">${o.people.map((p,j)=>`<span>${avatar(p)}${names[p]}${p===person?'（我）':''}<small>${j?'帮忙方':'求助方'}</small></span>`).join(icon('loop',22))}</div>`;
 if(can){
   const labels=['请选择星数','很不满意','不太满意','一般','满意','非常满意'];
   const chips=stars>=4?['准时守约','沟通顺畅','认真负责']:['时间需改进','沟通需改进','交接需改进'];
   modal('互助评价',heading+`<div class="rate"><h3>给${names[other(o,person)]}的表现打几星？</h3>
    <div class="stars">${[1,2,3,4,5].map(n=>btn(icon('star',35,true),'star:'+n,n<=stars?'lit':'',`aria-label="${n} 星" aria-pressed="${n===stars}"`)).join('')}</div>
    <div class="ratingLabel">${labels[stars]}</div>
    <div class="tags">${stars?chips.map(t=>btn(t,'tag:'+t,'chip '+(tag===t?'active':''))).join(''):'可选评价标签'}</div></div>
    <p class="hint">${icon('lock',16)} 双方提交后才公开评分，每人只能评一次。</p>
    ${btn('提交评价','submit','primary full',stars?'':'disabled')}`);
 }else{
   const missing=o.people.find((p,j)=>!o.stars[j]);
   const msg=hold.has(o.id)?'命中异常规则，双方履约和评分均暂缓计入。':o.state!=='完成'?(o.state==='取消'?'取消不计入双方履约。':'仅计入违约方的履约分母。')+'本单不可评价。':both?'双方已互评，本单已计入信用。':'已完成，双方交齐后才公开星数并计入评分。';
   const ratings=o.state==='完成'?o.people.map((p,j)=>`<div class="given"><span>${names[p]} → ${names[o.people[1-j]]}</span><b>${!o.stars[j]?'待评价':both?`<span class="gold">${'★'.repeat(o.stars[j])}</span> ${o.stars[j]} 星`:'已提交 · 保密'}</b>${both&&o.tags[j]?'<small>'+esc(o.tags[j])+'</small>':''}</div>`).join(''):'';
   modal(both?'互评结果':previous?'评价已提交':'订单详情',heading+ratings+'<p class="hint">'+msg+'</p>'+
    (previous&&both?`<div class="changes">${o.people.map((p,j)=>`<div class="bar"><span>${names[p]} · 信用分</span><strong>${previous[j]} → ${stat(p).score}</strong></div>`).join('')}</div>`:'')+
    (o.state==='完成'&&!both?btn('切换为'+names[missing]+'评价','switch:'+missing,'primary full'):btn('完成','close','primary full')));
 }
}
function confirmAction(key){
 const c=cases.find(item=>item.key===key),clear=c&&!released.includes(key);
 const t=c?(clear?'放行这组订单？':'撤销这组放行？'):'重置演示？';
 let body='将清除本地模拟评价和复核操作，恢复初始 240 单和林小满的视角。';
 if(c){
   const next=held(cases,clear?[...released,key]:released.filter(x=>x!==key));
   body=evidence(c)+'<br>确认后，以下同学的信用分将重新计算。<div class="changes">'+[...new Set(c.group.flatMap(o=>o.people))].map(p=>`<div class="bar">${names[p]}<b>${stat(p).score} → ${credit(rows,p,next).score}</b></div>`).join('')+'</div>';
 }
 modal(t,`<div class="confirm">${body}</div><div class="actions">${btn('取消','close','border')}${btn(c?(clear?'确认放行':'确认撤销'):'重置','confirm:'+(key||''),'primary')}</div>`);
}
document.addEventListener('input',e=>{if(e.target.id==='query'){query=e.target.value;limit=10;$('#list').innerHTML=listHTML()}});
document.addEventListener('click',e=>{
 const target=e.target.closest('button[data-act]');
 if(!target)return;
 const [act,v]=target.dataset.act.split(':');
 if(act==='refresh'){location.reload();return}
 if(local&&['submit','confirm','user','switch'].includes(act)){
   try{
     if(localStorage.getItem(storeKey)!==snapshot){
       modal('另一页已更新演示','<p class="hint">本次操作未写入，避免覆盖已提交的评价或复核决定。请刷新并核对最新状态。</p>'+btn('刷新查看','refresh','primary full'));
       return;
     }
   }catch{local=false}
 }
 switch(act){
  case 'page':closeDialog();go(+v);break;
  case 'math':math();break;
  case 'open':openOrder(v);break;
  case 'done':go(1,'已履约');break;
  case 'todo':go(1,'待我评价');break;
  case 'filter':filter=v;limit=10;draw();break;
  case 'scope':scope=v;filter='全部';query='';limit=10;draw();break;
  case 'more':limit+=20;$('#list').innerHTML=listHTML();break;
  case 'risk':selected=+v;draw();break;
  case 'reset':confirmAction();break;
  case 'decide':confirmAction(v);break;
  case 'confirm':
    closeDialog();
    if(!v){rows=generate();released=[];person=0;selected=0;save();go(0)}
    else{released=released.includes(v)?released.filter(x=>x!==v):[...released,v];save();draw()}
    break;
  case 'users':modal('切换虚拟同学','<p>仅用于模拟互助双方的操作。</p><div class="users">'+names.map((n,j)=>btn(avatar(j)+n,'user:'+j,j===person?'active':'')).join('')+'</div>');break;
  case 'user':person=+v;save();closeDialog();go(0);break;
  case 'switch':person=+v;save();go(0);openOrder(active.id);break;
  case 'star':stars=+v;tag='';showOrder();break;
  case 'tag':tag=tag===v?'':v;showOrder();break;
  case 'submit':
    previous=active.people.map(p=>stat(p).score);
    if(review(active,person,stars,tag)){save();draw();showOrder()}
    break;
  case 'close':closeDialog();break;
 }
});
draw();
