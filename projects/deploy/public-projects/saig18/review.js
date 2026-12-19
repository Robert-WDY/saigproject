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
 <div class="head fileBar"><label class="upload">${ic('FileAudio',16)} 导入录音<input type="file" id="audiofile" accept="audio/*"></label><small>云端转写 · 最长 30 秒</small></div>`}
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
     batch.push({id:editing?.id||crypto.randomUUID(),orderId:id,orderNo,date:day,time:editing?.time||new Date().toTimeString().slice(0,5),kind,name:v('name'),unit:v('unit'),qty:+v('qty'),cents:Math.round(+v('money')*100)})
    }
   }
   if(!batch.length)throw Error('请先填写明细');
   next=editing?rows.map(r=>r.id===editing.id?batch[0]:r):batch.concat(rows)
 }
 const oldPlan=stockPlan();await persist(account,next);rows=next;recordChange(oldPlan);filter='all';dialog.close();render();notice(remove?'流水已删除':account?'已加密保存':'已记入演示账本')
}

