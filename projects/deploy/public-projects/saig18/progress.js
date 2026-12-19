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

