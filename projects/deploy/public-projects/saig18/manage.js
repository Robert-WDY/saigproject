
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

