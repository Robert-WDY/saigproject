'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const ic=(name,size=20)=>`<svg width="${size}" height="${size}" aria-hidden="true"><use href="icons.svg#${name}"/></svg>`;
const cash=n=>(n/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const dm=d=>d.slice(5).replace('-','/'),cn=d=>Number(d.slice(5,7))+'月'+Number(d.slice(8))+'日',wd=d=>'周'+'日一二三四五六'[weekday(d)];
let today=dateString(),day=today,page=0,week=false,filter='all',sample=demo(today),account=null,rows=sample,toastId;
const dialog=$('#dialog');
const labels=['记账台','营业报表','明日备料','备货管理'];
const iconNames=['NotebookPen','ChartNoAxesCombined','CookingPot','SlidersHorizontal'];
const btn=(action,text,cls='',title='')=>`<button type="button" data-act="${action}" class="${cls}" ${title?'aria-label="'+title+'" title="'+title+'"':''}>${text}</button>`;
function notice(text){$('#toast').textContent=text;clearTimeout(toastId);toastId=setTimeout(()=>$('#toast').textContent='',3000)}
function modal(title,body){
 dialog.innerHTML=`<div class="head"><h2>${title}</h2>${btn('close',ic('X'),'circle','关闭')}</div>${body}<p role="alert" id="error"></p>`;
 if(!dialog.open)dialog.showModal()
}
function error(s){if($('#error'))$('#error').textContent=s;else notice(s)}
function dates(){
 return `<div class="dates">${btn('prev',ic('ChevronLeft',17),'','上一期')}<label>${ic('CalendarDays',17)}${week&&page===1?dm(monday())+' – '+dm(shift(monday(),6)):cn(day)+' '+wd(day)}<input type="date" id="date" aria-label="选择日期" value="${day}" max="${today}"></label>${btn('next',ic('ChevronRight',17),'','下一期')}</div>${day!==today?btn('today','今天','link'):''}`
}
const monday=()=>shift(day,-(weekday(day)+6)%7);
function render(){
 $('#side').innerHTML=`<div class="brand"><span>${ic('Soup',29)}</span>陶仙居</div>
 <div class="cap">小店账本</div><nav>${labels.map((x,i)=>btn('nav'+i,ic(iconNames[i])+x,i===page?'active':'')).join('')}</nav>
 <div class="foot">${btn('help',ic('CircleHelp',18)+'使用说明','help')}
 <div class="tip">${ic('ShieldCheck',17)} 账本本机加密</div>
 ${btn('account',`<span class="avatar">${ic(account?'LockKeyhole':'Store')}</span><span>${account?esc(account.name):'演示店铺'}<small>${account?'锁账或切换账户':'进入店主账户'}</small></span>${ic('ChevronRight',16)}`,'profile')}</div>`;
 let list=rows.filter(r=>r.date===day);
 $('#main').innerHTML=`<header><div><h1>${labels[page]}</h1>${account?btn('account',ic('LockKeyhole',14)+' 店主账本','tag'):btn('account','演示账本 · 30 天模拟','tag')}</div><div>${page===3?'':page===2?`<span class="muted">${cn(shift(today,1))} ${wd(shift(today,1))}</span>`:dates()}${btn('account',ic('UserRound'),'circle mobile','店主账户')}${btn('help',ic('CircleHelp'),'circle mobile','使用说明')}</div></header>`+
 (page===0?dashboard(list):page===1?report():page===2?prepare():stockAdmin());if(page===3)setupAdmin();
 if($('#date')){
  $('#date').onchange=e=>{if(e.target.value&&e.target.value<=today&&e.target.value>='2000-01-01')day=e.target.value;render()};
  $('[data-act=next]').disabled=day===today||(week&&page===1&&shift(monday(),6)>=today)
 }
}
function metrics(list){
 let t=totals(list);
 return `<section class="metrics panel">${[['销售收入','HandCoins',t.sale],['进货支出','ShoppingBasket',t.buy],['收支差额','Wallet',t.net],['售出面食','Soup',t.bowls]].map(([s,i,n],k)=>`<div><div class="sub">${ic(i,18)}${s}</div><strong>${k===3?Number(n.toFixed(2))+'<small> 碗</small>':'<em>¥</em>'+cash(n)}</strong></div>`).join('')}</section>`
}
function dashboard(list){
 const p=stockPlan();
 return `<section class="pair"><div class="hero"><div class="copy"><div class="over">${ic('AudioLines',18)} 语音记账</div><h2>说一次，记多单</h2><p>试试说“卖了五碗热干面和两杯豆浆”</p>
 <div class="actions">${btn('mic',ic('Mic')+'开始说话','primary')}${btn('type',ic('PencilLine',17)+'文字录入','ghost')}</div>
 <div class="cloudhint">本机离线识别 · 说完后核对</div></div></div>
 ${stockPreview(p)}</section>
 ${metrics(list)}
 <section class="panel ledger"><div class="head"><h3>${day===today?'今日':cn(day)}流水 <small>${list.length} 笔</small></h3>
 <div class="switch">${[['all','全部'],['sale','销售'],['buy','进货']].map(([k,v])=>btn('filter'+k,v,filter===k?'on':'')).join('')}</div></div>
 <div class="row th"><span>时间</span><span>品名</span><span>类型</span><span>数量</span><span>金额（元）</span><span></span></div>
 ${list.filter(r=>filter==='all'||r.kind===filter).map(r=>`<button class="row" data-act="edit:${r.id}"><span>${r.time}${r.orderNo?'<small class="orderTag">第 '+r.orderNo+' 单</small>':''}</span><b>${esc(r.name)}</b><span><i class="${r.kind}">${r.kind==='sale'?'销售':'进货'}</i></span><span>${r.qty} ${esc(r.unit)}</span><strong class="${r.kind}">${r.kind==='sale'?'+':'−'}${cash(r.cents)}</strong>${ic('ChevronRight',16)}</button>`).join('')||'<p class="empty">暂无相应流水</p>'}</section>`
}
function report(){
 let start=week?monday():day,dates=Array.from({length:week?7:1},(_,i)=>shift(start,i));
 let a=rows.filter(r=>dates.includes(r.date)),t=totals(a),days=dates.map(d=>({...totals(a.filter(r=>r.date===d)),d}));
 let max=Math.max(1,...days.flatMap(o=>[o.sale,o.buy]));
 let group=new Map();
 for(const r of a){let k=[r.kind,r.name,r.unit].join('/');if(!group.has(k))group.set(k,{...r,qty:0,cents:0});let g=group.get(k);g.qty+=r.qty;g.cents+=r.cents}
 return `<div class="head tools"><div class="switch">${btn('daily','日报',!week?'on':'')}${btn('weekly','周报',week?'on':'')}</div><span class="muted">${week?'周一至周日':'当日汇总'} · ${a.length} 笔</span></div>
 ${metrics(a)}
 <section class="panel block"><div class="head"><h3>${week?'每日收支':'收支构成'}</h3><div class="legend"><i></i> 销售 <i></i> 进货</div></div>
 ${week?`<div class="chart">${days.map(o=>`<div><small>${o.d>today?'待营业':o.sale?'¥'+cash(o.sale).replace('.00',''):'—'}</small><div class="bars"><b style="height:${o.sale/max*100}%"></b><b style="height:${o.buy/max*100}%"></b></div>${wd(o.d)}<small>${dm(o.d)}</small></div>`).join('')}</div>`:
 `<div class="track"><b style="width:${100*t.sale/(t.sale+t.buy||1)}%"></b></div><div class="head"><b>销售 ¥${cash(t.sale)}</b><b>进货 ¥${cash(t.buy)}</b></div>`}
 <p class="note">收支差额 = 销售收入 − 进货支出。未扣除人工、租金等费用，不能视为净利润。</p></section>
 <section class="panel block"><h3>${week?'按日核对':'按品名核对'}</h3>
 <div class="tablewrap"><table><thead><tr>${(week?['日期','销售（元）','进货（元）','差额（元）','面食（碗）']:['品名','类型','数量','金额（元）']).map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>
 ${week?days.map(o=>`<tr><td>${o.d>today?dm(o.d):btn('goto'+o.d,dm(o.d),'link')}</td>${o.d>today?'<td colspan="4">待营业</td>':`<td>${cash(o.sale)}</td><td>${cash(o.buy)}</td><td>${cash(o.net)}</td><td>${+o.bowls.toFixed(2)}</td>`}</tr>`).join(''):[...group.values()].map(r=>`<tr><td>${esc(r.name)}</td><td><i class="${r.kind}">${r.kind==='sale'?'销售':'进货'}</i></td><td>${+r.qty.toFixed(2)} ${esc(r.unit)}</td><td>${cash(r.cents)}</td></tr>`).join('')||'<tr><td>暂无流水</td></tr>'}
 </tbody></table></div></section>`
}
let lastChange=null;
function recordChange(old){
 const p=stockPlan(),bits=[];
 const delta=(n,unit)=> (n>0?'+':'−')+Math.abs(+n.toFixed(3))+' '+unit;
 if(p.sold!==old.sold)bits.push('今日 '+delta(p.sold-old.sold,'碗'));
 if(p.count!==old.count)bits.push('明日 '+delta(p.count-old.count,'碗'));
 const changed=p.materials.find(m=>old.materials.some(x=>x.name===m.name&&x.onHand!==m.onHand));
 if(changed){
  const prev=old.materials.find(x=>x.name===changed.name);
  bits.push(esc(changed.name)+' '+delta((changed.onHand-prev.onHand)/1000,'公斤'))
 }
 if(!bits.length&&p.orders!==old.orders)bits.push('销售 '+delta(p.orders-old.orders,'单'));
 if(!bits.length&&p.budget!==old.budget)bits.push('补货预算 '+delta((p.budget-old.budget)/100,'元'));
 lastChange=bits.length?{day:today,text:bits.map(bit=>'<span>'+bit+'</span>').join('')}:null
}
function stockMeter(p){
 const percent=p.count?Math.min(100,p.sold/p.count*100):0;
 return `<div class="stockMeter" aria-live="polite">
 <div class="meterLabels"><span>今日已售 <b>${p.sold}</b> 碗 · 销售 ${p.orders} 单</span><span>明日 ${p.count} 碗</span></div>
 <div class="salesTrack" role="meter" aria-label="今日已售占明日建议备料的比例" aria-valuemin="0" aria-valuenow="${percent.toFixed(2)}" aria-valuemax="100"><i style="width:${percent}%"></i></div>
 ${lastChange?.day===today?'<div class="stockDelta"><b>本次</b>'+lastChange.text+'</div>':''}</div>`
}
function stockPreview(p){
 return `<div class="preview panel"><div class="head"><h3>明日备料</h3><span class="livePill">随入账更新</span></div>
 <div class="big">${p.count}<small> 碗</small></div>
 ${stockMeter(p)}
 ${btn('nav2','查看备料清单'+ic('ArrowRight',17),'link')}</div>`
}
function forecastPanel(p){
 return `<section class="forecast"><div><span>明日建议准备</span><div class="big">${p.count}<small> 碗面</small></div></div>
 <div class="forecastBody">${stockMeter(p)}
 <p>近 ${config.period} 天有 ${p.days} 天卖面，日均 ${p.base.toFixed(2)} 碗。</p>
 <p>今日与日均取高，按${p.sold>=p.base?'今日销量':'日均销量'}备 ${p.count-config.extra} 碗${config.extra?'，另加预订 '+config.extra+' 碗':''}。</p></div></section>`
}


const defaults={...menu};
let demoConfig=stockDefaults(true),config=demoConfig,changedStock=false;
function freshConfig(){
 const c=stockDefaults(false);
 c.prices=Object.entries(defaults).map(([name,price])=>({name,price}));
 return c
}
function loadConfig(c){
 config=c;
 for(const key of Object.keys(menu))delete menu[key];
 for(const {name,price} of config.prices)menu[name]=price;
 changedStock=false
}
function stockPlan(){return stockAnalysis(rows,today,config)}
const kg=g=>+(g/1000).toFixed(3);
function stockPrice(p){return p.need===0?'无需补货':p.missing===p.need?'待填采购价':(p.missing?'已知部分 ':'')+'¥'+cash(p.budget)}
function purchaseSummary(p){
 if(!p.days)return '暂无面食销量，先录入流水再估算';
 return `<span>预计 <b>${p.count}</b> 碗</span><span>补货 <b>${p.need}</b> 种</span><span>${stockPrice(p)}</span>`
}
function prepare(){
 const p=stockPlan();
 const trend=p.oldBase?Math.round((p.base/p.oldBase-1)*100):null;
 return `${p.days?`${forecastPanel(p)}
 <section class="panel block"><div class="head"><h3>采购清单</h3>${btn('nav3','调整库存和配方','link')}</div>
 <div class="buySummary">${purchaseSummary(p)}</div>
 <div class="supplyTable"><div class="supplyRow supplyTitle"><span>食材</span><span>需求</span><span>可用</span><span>补货</span><span>预算</span></div>
 ${p.materials.map(m=>`<details><summary class="supplyRow"><b>${esc(m.name)}</b><span>${kg(m.gross)}</span><span>${kg(m.onHand)}</span><strong class="${m.buy?'buy':'sale'}">${m.buy?m.buy.toFixed(1):'够用'}</strong><span>${m.buy&&!m.cost?'待定':'¥'+cash(m.budget).replace('.00','')}</span></summary>
 <div class="derive">${m.dish==='*'?'全部面食':esc(m.dish)} ${m.bowls} 碗 × ${m.grams} 克，另留 ${m.reserve} 公斤。<br>盘点 ${m.kg} 公斤，进货 +${kg(m.incoming)}，估算用量 −${kg(m.used)}。<br>${m.cost?'按 ¥'+m.cost+'/公斤估算。':'可在备货管理填写采购单价。'}</div></details>
 ${m.stock<0||m.unmatched?`<div class="warnStock">${esc(m.name)} · ${m.stock<0?'估算余额为负，已按 0 计算，请重新盘点。':''}${m.unmatched?m.unmatched+' 笔进货无法换算重量，请手动盘点。':''}</div>`:''}`).join('')}</div>
 <p class="note">重量单位为公斤。点食材看计算过程。需求加预留，扣除可用库存，缺口向上取到 0.1 公斤。${p.missing?'有 '+p.missing+' 种食材缺少单价，预算暂未计入。':''}</p></section>
 <section class="twocol"><div class="panel block"><h3>销量变化</h3><p class="trend">${trend===null?'暂无上期数据':trend===0?'与上期持平':(trend>0?'上升 ':'下降 ')+Math.abs(trend)+'%'}</p><p>本期日均 ${p.base.toFixed(1)} 碗${trend!==null?'，上期 '+p.oldBase.toFixed(1)+' 碗':''}。</p><p class="note">比较最近两个 ${config.period} 天，仅统计有面食销售的日期。本期有 ${p.days} 天记录，今天按已入账销量统计。</p>
 <p class="note">${p.plan.length?'明日建议备得最多的是 '+esc(p.plan[0].name)+'，预计需要 '+p.plan[0].qty+' 碗。':''}${p.need?'优先盘点 '+p.materials.filter(m=>m.buy).sort((a,b)=>b.buy-a.buy).slice(0,2).map(m=>esc(m.name)).join('、')+'。':'按当前库存无需补货。'}</p></div>
 <div class="panel block"><h3>面食分配</h3>${p.plan.map(o=>`<div class="head dist"><span>${esc(o.name)}</span><b>${o.qty} 碗</b></div><div class="track thin"><b style="width:${100*o.n/p.sum}%"></b></div><small>今日 ${+o.todayQty.toFixed(2)} 碗 · 近期占 ${(o.n/p.sum*100).toFixed(1)}%</small>`).join('')}
 <p class="note">先按今天各面食的销量备料，剩余碗数按近期销量占比分配。</p></div></section>`:'<section class="panel empty">近期没有面食销量，暂不推算采购量。<br>可先在备货管理设置库存，再到记账台录入销售。</section>'}`
}
const numField=(key,label,val,max,step='0.01',min=0)=>`<label>${label}<input class="stockInput" data-key="${key}" type="number" inputmode="decimal" min="${min}" max="${max}" step="${step}" required value="${val}"></label>`;
function materialEditor(m,index){
 const names=new Set([m.dish,...config.prices.map(x=>x.name).filter(x=>x.endsWith('面')),...rows.filter(r=>r.kind==='sale'&&isBowl(r)).map(r=>r.name)]);
 names.delete('*');
 return `<div class="stockItem" data-index="${index}">
 <div class="stockFields"><label>食材<input data-key="name" required maxlength="18" value="${esc(m.name)}" placeholder="食材名"></label>
 <label>适用菜品<select data-key="dish"><option value="*">全部面食</option>${[...names].map(n=>`<option value="${esc(n)}" ${m.dish===n?'selected':''}>${esc(n)}</option>`).join('')}</select></label>
 ${numField('grams','克 / 碗',m.grams,5000,'1',1)}
 ${numField('kg','可用公斤',kg(m.onHand),99999,'0.001')}
 ${numField('reserve','预留公斤',m.reserve,9999,'0.001')}
 ${numField('cost','元 / 公斤',m.cost,99999)}
 </div><div class="head stockResult"><span></span>${btn('delMaterial','移除','dropBtn')}</div></div>`
}
function stockAdmin(){
 const p=stockPlan();
 return `<form id="stockForm" autocomplete="off">
 <section class="panel block"><div class="head"><h3>库存与配方</h3>${btn('addMaterial',ic('Plus',16)+'添加食材','link')}</div>
 <p class="info">${account?'修改后点保存，设置随当前店主账本加密保存。':'演示账本可试改，刷新后重置。店主账户可长期保存。'}修改可用库存即重新盘点，之后录入的进货和销量会自动更新余量。</p>
 <div id="stockItems">${p.materials.map(materialEditor).join('')}</div>
 <p class="note">进货按同名食材匹配，面条归入鲜面条。斤、两、克和公斤自动换算。销售按配方估算消耗，损耗或盘点差异可直接修正。采购单价填 0 表示未知。</p></section>
 <section class="panel block"><h3>备货规则</h3>
 <div class="forecastFields"><label>销量窗口<select id="period">${[3,7,14,30].map(v=>`<option value="${v}" ${config.period===v?'selected':''}>近 ${v} 天</option>`).join('')}</select></label>
 ${numField('extra','额外预订（碗）',config.extra,10000,'1')}</div>
 <p class="info">今日销量和近期日均销量取较高值，向上取整后另加预订。只统计有面食销量的日期。</p>
 </section>
 <section class="panel block"><h3>菜单单价</h3><p class="info">口述未报金额时按这里的价格估算。已有流水金额保持不变。</p>
 <div class="priceGrid">${config.prices.map((x,i)=>numField('price'+i,esc(x.name)+'（元）',x.price,9999,'0.01',.01)).join('')}</div></section>
 <div class="stockBar"><div id="stockSummary"></div><div>${btn('resetChanges','撤销改动','link')}${btn('saveStock','保存并查看','primary')}</div></div></form>`
}
function readStock(){
 const f=$('#stockForm');
 if(!f.checkValidity())throw Error('请检查数值和必填项');
 const v=(key,el=f)=>el.querySelector('[data-key="'+key+'"]').value;
 const next={period:+$('#period').value,extra:+v('extra'),prices:config.prices.map((x,i)=>({...x,price:+v('price'+i)}))};
 const prev=stockPlan().materials,seen=new Set();
 next.inventory=$$('.stockItem').map(el=>{
   const index=+el.dataset.index,old=prev[index];
   const item={name:v('name',el).trim(),dish:v('dish',el),grams:+v('grams',el),reserve:+v('reserve',el),cost:+v('cost',el),kg:+v('kg',el)};
   const key=stockName(item.name);
   if(!key||seen.has(key))throw Error('食材名必填且不能重复');
   seen.add(key);
   if(!old||el.dataset.counted||item.name!==old.name||item.grams!==old.grams||item.dish!==old.dish||item.kg!==kg(old.onHand)){
      item.since=Date.now();item.countDate=today
   }else{item.kg=old.kg;item.since=old.since;item.countDate=old.countDate}
   return item
 });
 if(!next.inventory.length)throw Error('请至少设置一种食材');
 return next
}
function previewStock(){
 try{
   const p=stockAnalysis(rows,today,readStock());
   $('#stockSummary').innerHTML=purchaseSummary(p);
   $$('.stockItem').forEach((el,i)=>{
     const m=p.materials[i];
     el.querySelector('.stockResult span').textContent=p.days?'需 '+kg(m.gross)+' 公斤 · '+(m.buy?'补 '+m.buy+' 公斤'+(m.cost?' · ¥'+cash(m.budget):' · 单价待填'):'库存充足'):'暂无销量'
   })
 }catch(e){$('#stockSummary').textContent=e.message;$$('.stockResult span').forEach(el=>el.textContent='请核对设置')}
}
function setupAdmin(){
 const f=$('#stockForm');f.onsubmit=e=>e.preventDefault();
 f.oninput=e=>{changedStock=true;if(e.target.dataset.key==='kg')e.target.closest('.stockItem').dataset.counted='1';previewStock()};
 previewStock()
}
async function handleAdmin(k,b){
 if(k==='saveStock'){
  if(!$('#stockForm').reportValidity())return;
  const draft=readStock(),old=stockPlan();await persist(account,rows,draft);loadConfig(draft);recordChange(old);page=2;render();window.scrollTo(0,0);notice(account?'已加密保存并重新计算':'已更新模拟数据，刷新重置');return
 }
 if(k==='addMaterial'){
   $('#stockItems').insertAdjacentHTML('beforeend',materialEditor({name:'',dish:'*',grams:10,onHand:0,reserve:0,cost:0},-1));
   $('.stockItem:last-child input').focus()
 }
 if(k==='delMaterial')b.closest('.stockItem').remove();
 if(k==='resetChanges'){changedStock=false;render();return}
 changedStock=true;previewStock()
}


const enc=new TextEncoder(),random=n=>crypto.getRandomValues(new Uint8Array(n));
const b64=x=>{let text='',bytes=new Uint8Array(x);for(let i=0;i<bytes.length;i+=8192)text+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(text)};
const un64=x=>Uint8Array.from(atob(x),c=>c.charCodeAt(0));
async function derive(password,salt){
 const master=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},master,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
async function persist(a,data,cfg=config){
 if(!a){sample=data;demoConfig=cfg;return}
 const iv=random(12);
 const bytes=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(a.id)},a.key,enc.encode(JSON.stringify({rows:data,config:cfg})));
 const blob=JSON.stringify({salt:b64(a.salt),iv:b64(iv),data:b64(bytes)});
 await navigator.locks.request(a.id,()=>{
   if(localStorage.getItem(a.id)!==a.last)throw Error('另一个页面已更改此账户，请重新解锁。');
   localStorage.setItem(a.id,blob);a.last=blob
 })
}
function switchBook(a,data,cfg){lastChange=null;loadConfig(a?(cfg||freshConfig()):demoConfig);
 stopAudio();account=a;rows=data;day=today=dateString();filter='all';page=0;week=false;dialog.close();dialog.innerHTML='';render();window.scrollTo(0,0)
}
function auth(create=false){
 if(account){
  modal('店主账户',`<p>${esc(account.name)} 的账本已在当前浏览器加密保存。关闭页面或手动锁账后，须用口令重新打开。</p>${btn('lock',ic('LockKeyhole')+'锁账并回到演示','primary full')}`);return
 }
 modal(create?'创建店主账户':'打开店主账本',`<p>预设账户「陶仙居」可直接解锁。账本仅保存在当前浏览器，真实经营请另建私人账户。</p>
 <label>店主账户名<input id="username" maxlength="32" value="${create?'':'陶仙居'}" placeholder="输入本机账户名"  autocomplete="off"></label>
 <label>账本口令<input type="password" id="password" placeholder="至少 8 位" maxlength="128" autocomplete="off"></label>
 ${create?'<label>再次输入口令<input id="again" type="password" autocomplete="off"></label>':''}
 <p class="note">仅保存在本机此浏览器，清除网站数据或忘记口令将无法恢复。请勿使用无痕模式。</p>
 ${btn(create?'create':'login',create?'创建空白账本':'解锁账本','primary full')}
 ${btn(create?'account':'register',create?'已有账户，返回解锁':'首次使用，创建店主账户','link full')}`)
}
const starter={"id":"tao18.hq6+Lw0Wz1pw6QIrksYih69ZktrzNkyLiECiqGwIflA=","salt":"x/aQrwlTAJcwlWYC7yqtBg==","iv":"QMSFsQMA04/zpx+r","data":"eFX9kbSJkS5B2XDgIJH5eANSb670wJloxRKs"};
// The starter contains an encrypted empty book only. Always prefer a locally saved book.
async function openBook(key,id,obj){
 const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:un64(obj.iv),additionalData:enc.encode(id)},key,un64(obj.data));
 return JSON.parse(new TextDecoder().decode(plain))
}
async function login(create){
 const name=$('#username').value.trim(),password=$('#password').value;
 if(!name||password.trim().length<8)return error('请填写账户名和至少 8 位口令');
 if(create&&$('#again').value!==password)return error('两次口令不一致');
 const id='tao18.'+b64(await crypto.subtle.digest('SHA-256',enc.encode(name)));
 const last=localStorage.getItem(id);
 if(create&&last)return error('账户名已存在');
 if(!create&&!last&&id!==starter.id)return error('当前浏览器中找不到此账户');
 const obj=last?JSON.parse(last):starter;
 const salt=last?un64(obj.salt):random(16);
 let book={rows:[],config:freshConfig()},key;
 if(!create)try{
   key=await derive(password,un64(obj.salt));
   book=await openBook(key,id,obj)
 }catch{return error('口令不正确或本地账本已损坏')}
 // Give every newly provisioned local copy a unique salt and encryption key.
 if(!last)key=await derive(password,salt);
 const a={id,name,salt,key,last};
 if(!last)await persist(a,book.rows,book.config||freshConfig());
 switchBook(a,book.rows,book.config)
}
async function refreshLocalBook(){
 const a=account;
 if(!a||busy||dialog.open||page===3&&changedStock)return;
 const last=localStorage.getItem(a.id);
 if(!last||a.last===last)return;
 try{
   const book=await openBook(a.key,a.id,JSON.parse(last));
   if(a!==account||localStorage.getItem(a.id)!==last||busy||dialog.open||page===3&&changedStock)return;
   const prev=stockPlan();
   rows=book.rows;loadConfig(book.config||freshConfig());a.last=last;
   recordChange(prev);render()
 }catch{if(account===a)notice('账本已有更新，请重新解锁')}
}
window.addEventListener('storage',e=>{if(account&&e.key===account.id)refreshLocalBook()});
window.addEventListener('focus',refreshLocalBook);
dialog.addEventListener('close',()=>setTimeout(refreshLocalBook,0));

let editing=null;
const emptyLine=()=>({kind:'sale',name:'',qty:'',unit:'碗',cents:0});
function lineHTML(r){
 return `<div class="lineBox"><div class="draft">
 <label>类型<select class="kind"><option value="sale">销售</option><option value="buy" ${r.kind==='buy'?'selected':''}>进货</option></select></label>
 <label>品名<input maxlength="30" class="name" value="${esc(r.name)}" placeholder="必填"></label>
 <label>数量<input class="qty" type="number" inputmode="decimal" step="0.01" min="0.01" value="${r.qty}"></label>
 <label>单位<input class="unit" maxlength="5" value="${esc(r.unit)}"></label>
 <label>金额（元）<input class="money" type="number" inputmode="decimal" step="0.01" min="0.01" placeholder="必填" value="${r.cents?(r.cents/100).toFixed(2):''}"></label></div>
 ${editing?'':`<div class="rowTools">${btn('split','从这里分单','splitBtn')}${btn('drop','移除','dropBtn')}</div>`}</div>`
}
function orderHTML(g){
 return `<section class="orderBox"><div class="orderHead"><b></b><strong></strong></div>
 ${g.note?`<div class="orderNote">${esc(g.note)}</div>`:''}<div class="orderLines">${g.rows.map(lineHTML).join('')}</div>
 ${editing?'':`<div class="orderTools">${btn('addLine','＋ 加商品','link')}${btn('join','合到上一单','joinBtn')}</div>`}</section>`
}
function syncOrders(){
 const boxes=$$('.orderBox');
 let sold=0,bought=0,missing=false;
 boxes.forEach((box,i)=>{
   const items=[...box.querySelectorAll('.draft')],kinds=new Set();
   let subtotal=0,ready=true;
   items.forEach(line=>{
     const value=k=>line.querySelector('.'+k).value.trim();
     const kind=value('kind'),cents=Math.round(Number(value('money'))*100);
     if(!value('name')||!value('unit')||!(+value('qty')>0)||!(cents>0))ready=false;
     kinds.add(kind);
     subtotal+=cents;
     if(kind==='sale')sold+=cents;else bought+=cents
   });
   let mixed=kinds.size>1;
   const kind=mixed?'请分开收支':kinds.has('buy')?'进货':'销售';
   box.querySelector('.orderHead b').textContent=(editing?'修改明细':'第 '+(i+1)+' 单')+' · '+kind;
   box.querySelector('.orderHead strong').textContent=mixed||!ready?'待核对':'¥'+cash(subtotal);
   box.classList.toggle('bad',mixed||!ready);
   missing ||= mixed||!ready
 });
 $('#summary').textContent=editing?'请核对金额':boxes.length+' 单 · '+$$('.draft').length+' 项'+(missing?' · 待核对':'');
 $('#figures').textContent=(sold?'收 ¥'+cash(sold):'')+(sold&&bought?'  /  ':'')+(bought?'支 ¥'+cash(bought):'')
}
function entry(text='',parsed=null,old=null){
 editing=old;
 const groups=old?[{rows:parsed}]:orderDrafts(text);
 if(!groups.length)groups.push({rows:[emptyLine()]});
 modal(old?'修改流水':text?'核对入账':'记一笔',`
 <div class="head muted"><span>${day} · ${account?'店主账本':'演示账本（刷新重置）'}</span>${!old?btn('mic',ic('Mic',16)+'语音','link'):''}</div>
 ${old?'':`<div class="inputline"><textarea rows="2" maxlength="1000" id="words" aria-label="记账内容" placeholder="卖了两碗热干面，又卖了一碗牛肉面，进了十斤面条花了三十元">${esc(text)}</textarea>${btn('parse','识别','soft')}</div>
 <div class="head fileBar"><label class="upload">${ic('FileAudio',16)} 导入录音<input type="file" id="audiofile" accept="audio/*"></label><small>本机识别 · 最长 30 秒</small></div>`}
 <div class="drafts">${groups.map(orderHTML).join('')}</div>
 ${old?'':btn('addOrder','＋ 新增一单','addOrder')}
 <p class="note">${old?'修改品名或数量时，请同步核对金额。':'按口述线索分组，连报菜名默认同组。未报价按菜单估算，请核对分组和金额。'}</p>
 <div class="reviewEnd"><div><b id="summary"></b><small id="figures"></small></div>
 ${old?btn('delete','删除','danger'):''}${btn('save',ic('Check',17)+(old?'保存修改':'确认入账'),'primary')}</div>`);
 dialog.scrollTop=0;
 if(!old){
  $('#words').oninput=()=>{
   const changed=$('#words').value!==text;
   $('[data-act=save]').disabled=changed;
   error(changed?'原文有变，请点「识别」重新分单。':'')
  };
  $('#words').onkeydown=e=>{if(e.key==='Enter'&&e.ctrlKey)entry(e.target.value)};
  $('#audiofile').onchange=e=>readAudio(e.target.files[0]).catch(()=>error('录音无法读取，请使用 WAV 等常见格式'));
  if(!text&&innerWidth>740)$('#words').focus()
 }
 $('.drafts').oninput=e=>{
   const d=e.target.closest('.draft');
   if(!d)return;
   const f=k=>d.querySelector('.'+k);
   if(!old&&e.target.matches('.kind,.name,.qty')){
     const name=f('name').value.trim();
     if(Object.hasOwn(menu,name)&&f('kind').value==='sale'&&+f('qty').value)f('money').value=(menu[name]*Number(f('qty').value)).toFixed(2);
     else f('money').value=''
   }
   syncOrders()
 };
 syncOrders()
}
function revise(k,b){
 const line=b.closest('.lineBox'),box=b.closest('.orderBox'),holder=box?.querySelector('.orderLines');
 if(k==='addOrder')$('.drafts').insertAdjacentHTML('beforeend',orderHTML({rows:[emptyLine()]}));
 if(k==='addLine')holder.insertAdjacentHTML('beforeend',lineHTML({...emptyLine(),kind:box.querySelector('.kind').value}));
 if(k==='drop'){
   if($$('.draft').length<=1)return error('至少保留一条明细，或关闭窗口取消。');
   line.remove();if(!holder.children.length)box.remove()
 }
 if(k==='join'){
   const prev=box.previousElementSibling;
   if(!prev||prev.querySelector('.kind').value!==box.querySelector('.kind').value)return error('销售和进货需要分单。');
   prev.querySelector('.orderLines').append(...holder.children);
   box.remove()
 }
 if(k==='split'&&line.previousElementSibling){
   box.insertAdjacentHTML('afterend',orderHTML({rows:[]}));
   const target=box.nextElementSibling.querySelector('.orderLines');
   let current=line;
   while(current){const next=current.nextElementSibling;target.append(current);current=next}
 }
 if(!$('#words')||!$('[data-act=save]').disabled)error('');
 syncOrders();
 if(k==='addOrder')$('.orderBox:last-child .name').focus();
 if(k==='addLine')holder.lastElementChild.querySelector('.name').focus()
}
async function save(remove=false){
 let next;
 if(remove)next=rows.filter(r=>r.id!==editing.id);
 else {
   let seq=rows.reduce((n,r)=>r.date===day?Math.max(n,r.orderNo||0):n,0);
   const batch=[];
   for(const box of $$('.orderBox')){
    const id=editing?.orderId||crypto.randomUUID(),orderNo=editing?.orderNo||++seq;
    const kind=box.querySelector('.kind').value;
    for(const d of box.querySelectorAll('.draft')){
     const v=k=>d.querySelector('.'+k).value.trim();
     if(v('kind')!==kind)throw Error('一单里同时有进货和销售，请点「从这里分单」。');
     if(!v('name')||!v('unit')||![v('qty'),v('money')].every(n=>/^\d{1,7}(\.\d{1,2})?$/.test(n)&&+n>0))throw Error('请补全每单的品名、数量、单位和金额。数量和金额须大于零，最多两位小数。');
     if(editing&&editing.orderId&&kind!==editing.kind&&rows.some(x=>x.id!==editing.id&&x.orderId===id))throw Error('同单其他商品的收支方向不同，请先删除这条再另记。');
     batch.push({recordedAt:editing?.recordedAt??(editing?0:Date.now()),id:editing?.id||crypto.randomUUID(),orderId:id,orderNo,date:day,time:editing?.time||new Date().toTimeString().slice(0,5),kind,name:v('name'),unit:v('unit'),qty:+v('qty'),cents:Math.round(+v('money')*100)})
    }
   }
   if(!batch.length)throw Error('请先填写明细');
   next=editing?rows.map(r=>r.id===editing.id?batch[0]:r):batch.concat(rows)
 }
 const oldPlan=stockPlan();await persist(account,next);rows=next;recordChange(oldPlan);filter='all';dialog.close();render();notice(remove?'流水已删除':account?'已加密保存':'已记入演示账本')
}



let audio=null,token=0;
function stopAudio(){
 token++;
 if(!audio)return;
 const a=audio;audio=null;
 clearInterval(a.timer);a.stream.getTracks().forEach(t=>t.stop());a.proc.disconnect();a.node.disconnect();a.ctx.close()
}
async function listen(){
 stopAudio();
 const session=token;
 modal('语音记账',`<p>请允许浏览器使用麦克风。录音只在本机识别。</p>${btn('type','切换文字录入','link')}`);
 let stream,ctx;
 try{
  ctx=new AudioContext();
  await ctx.resume();
  const proc=ctx.createScriptProcessor(2048,1,1);
  stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
  if(session!==token||!dialog.open){stream.getTracks().forEach(t=>t.stop());ctx.close();return}
  const node=ctx.createMediaStreamSource(stream);
  const a=audio={stream,ctx,node,proc,frames:[],start:Date.now()};
  modal('正在听…',`<div class="record"><span>${ic('Mic',34)}</span><h2 id="elapsed">00:00</h2><p>说出品名、数量和金额，最多 30 秒</p>${btn('finish',ic('Square',16)+'结束并识别','primary')}</div>`);
  proc.onaudioprocess=e=>{let f=e.inputBuffer.getChannelData(0).slice();a.frames.push(f);
   if($('.record span'))$('.record span').style.transform='scale('+(1+Math.min(.32,Math.max(...f)))+')'};
  node.connect(proc);proc.connect(ctx.destination);
  a.timer=setInterval(()=>{const s=Math.floor((Date.now()-a.start)/1000);if(s>=30)finish();else if($('#elapsed'))$('#elapsed').textContent='00:'+String(s).padStart(2,'0')},250);
 }catch{
  if(ctx&&ctx.state!=='closed')ctx.close();
  stream?.getTracks().forEach(t=>t.stop());stopAudio();
  if(dialog.open){entry();error('麦克风不可用，请检查权限。也可导入录音或打字。')}
 }
}
async function finish(){
 if(!audio)return;
 let a=audio;stopAudio();
 let data=new Float32Array(a.frames.length*a.proc.bufferSize);a.frames.forEach((v,i)=>data.set(v,i*a.proc.bufferSize));
 await recognize(data,a.ctx.sampleRate)
}
async function readAudio(file){
 if(!file)return;if(file.size>12000000)return error('录音文件过大，请控制在 12 MB 内');
 const session=token,ctx=new AudioContext();
 try{const buf=await ctx.decodeAudioData(await file.arrayBuffer());
 if(session!==token||!dialog.open)return;
 if(buf.duration>30)return error('请使用 30 秒以内的录音');
 await recognize(buf.getChannelData(0),buf.sampleRate)
 }finally{ctx.close()}
}
async function recognize(data,rate){
 const session=++token;
 modal('正在本机识别','<p>正在把语音转成流水，请稍候…</p>');
 try{
  let size=Math.min(480000,Math.floor(data.length*16000/rate)),pcm=new Int16Array(size);
  for(let i=0;i<size;i++){
    let sum=0,j=Math.floor(i*rate/16000),end=Math.max(j+1,Math.floor((i+1)*rate/16000)),n=end-j;
    for(;j<end;j++)sum+=data[j];pcm[i]=Math.max(-32768,Math.min(32767,Math.round(sum/n*32767)))
  }
  if(size<6400||!pcm.some(v=>Math.abs(v)>130))throw Error('没听清，请靠近麦克风重试');
  let res=await fetch('/listen',{method:'POST',body:pcm,headers:{'Content-Type':'application/octet-stream'},signal:AbortSignal.timeout(30000)});
  if(!res.ok)throw Error('本机识别服务未就绪，请检查模型文件');
  let {text}=await res.json();
  if(!text)throw Error('未识别到语音，请重试');
  if(token===session&&dialog.open)entry(text)
 }catch(e){if(token===session&&dialog.open){entry();error(e.message)}}
}
dialog.onclose=()=>{if(!dialog.open){stopAudio();dialog.innerHTML='';editing=null}};
window.addEventListener('pagehide',()=>{stopAudio();if(account)switchBook(null,sample)});
function help(){
 modal('使用说明',`<h3>01　语音识别与分单</h3><p>点击开始说话，结束后检查品名、数量和总额。可以说“卖了十二碗热干面，每碗六元”或“买了五斤猪肉，花了七十五块”。可连续说销售和进货。系统按顾客、收款和收支动作分组，没说换人时保留同组明细。分组不代表真实客流，可拆开、合并或移除。可点流水修改、删除。</p>
 <h3>02　核对日报和周报</h3><p>点日期可查历史或补录。周报从周一开始，点行内日期看日报。售出面食统计按碗销售和按份销售的面。</p>
 <h3>03　实时备料</h3><p>在备货管理填写盘点数、每碗克数、预留和单价。每次确认或修改流水都会重算。今日已售和近期日均取较高值，加上预订，扣除库存后计算采购量。</p>
 <h3>04　使用自己的账本</h3><p>演示账本刷新重置。点账户创建空白账本，口令加密保存在当前浏览器。请用完锁账。录音只在本机识别。文字录入、账目计算与保存都在本机完成。不同浏览器之间不会自动同步。语音模型为 Alibaba / FunAudioLLM 的 SenseVoiceSmall。</p>
 <p class="note">菜单单价（元）　${Object.entries(menu).map(([n,v])=>n+' '+v).join('，')}。炸酱面简称归入鱼籽炸酱面。实际单价请口述或改总额。</p>${btn('account','店主账户','primary full')}`)
}
async function act(k,button){
 if(['saveStock','addMaterial','delMaterial','resetChanges'].includes(k))return handleAdmin(k,button);
 if(page===3&&changedStock&&(k.startsWith('nav')||k==='account')&&!confirm('备货修改尚未保存，放弃这次改动？'))return;
 if(k.startsWith('nav'))changedStock=false;
 if(['addOrder','addLine','drop','join','split'].includes(k))return revise(k,button);
 if(k==='close'){stopAudio();dialog.close();return}
 if(k==='help')return help();
 if(k==='account'||k==='register')return auth(k==='register');
 if(k==='create'||k==='login')return login(k==='create');
 if(k==='lock')return switchBook(null,sample);
 if(k==='mic')return listen();
 if(k==='finish')return finish();
 if(k==='type')return entry();
 if(k==='parse')return entry($('#words').value);
 if(k.startsWith('edit:')){let r=rows.find(x=>x.id===k.slice(5));return entry('',[r],r)}
 if(k==='save'||k==='remove')return save(k==='remove');
 if(k==='delete')return modal('删除这笔流水？',`<p>${esc(editing.name)} · ¥${cash(editing.cents)}。删除后无法恢复。</p><div class="head">${btn('close','取消','soft')}${btn('remove','确认删除','danger')}</div>`);
 if(k.startsWith('nav')){page=+k.slice(3);week=false;filter='all';window.scrollTo(0,0)}
 if(k==='daily'||k==='weekly')week=k==='weekly';
 if(k.startsWith('goto')){day=k.slice(4);week=false}
 if(k.startsWith('filter'))filter=k.slice(6);
 if(k==='today')day=today;
 if(k==='prev'||k==='next'){
   day=shift(day,(k==='prev'?-1:1)*(week&&page===1?7:1));if(day>today)day=today
 }
 render()
}
let busy=false;
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-act]');if(!b||busy&&b.dataset.act!=='close')return;
 busy=true;
 try{await act(b.dataset.act,b)}catch(err){error(err.message||'操作失败，请重试')}finally{busy=false}
});
setInterval(()=>{if(today!==dateString()&&!dialog.open){if(day===today)day=dateString();today=dateString();render()}},30000);
render();