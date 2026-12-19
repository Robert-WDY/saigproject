// 双端账单。金额均为分，计算结果以服务端为准。
let basket={}, waiting, tracking=false
const choices=(key,items)=>`<select id="${key}">${items.map(t=>'<option>'+t+'</option>').join('')}</select>`
const notes=o=>o.refunded?'已退款 · '+o.reason:o.rating?o.rating+' · '+o.tag+(o.resolution?' · '+o.resolution:o.rating==='满意'?'':' · 门店待处理'):''
const whenVisit=u=>u.gap===null?'还没有消费':u.gap===0?'今天来过':'距上次到店 '+u.gap+' 天'
function reviewList(){
  const list=d.reviews
  return panel(head('用餐反馈','user',btn('refresh','刷新反馈','link')),
    list.map(o=>row(mini(o.name+' · #'+o.id+'　'+o.tag,o.reviewed+' · '+o.rating+(o.refunded?' · 已退款':'')+'<br>'+o.items),
      o.resolution?mark(o.resolution):o.rating==='满意'?mark('满意'):btn('resolve:'+o.id,'记录处理','border'))).join('')||empty('暂无顾客反馈'))
}
function reviewCount(){
  const n=d.people.filter(u=>u.problem).length
  return btn('tab:4',n?'待跟进 '+n+' 人':'用餐反馈','border')
}
function receiptView(o){
  const label=o.uid?'会员 '+o.uid:'散客'
  return `<div class="slip">${row('订单 #'+o.id,label)}${queueState(o)?mark(o.mode+' · '+queueState(o)):''}
    ${mini(o.items||'历史到店记录',o.created+' · '+(o.method||'模拟历史订单'))}
    ${row('原价',money(o.gross))}
    ${o.ticket?row(o.ticket,'−'+money(o.gross-o.paid-o.spent*10)):''}
    ${o.spent?row(o.spent+' 积分','−'+money(o.spent*10)):''}
    ${row(o.refunded?'已全额退回':'实际支付','<b>'+money(o.paid)+'</b>')}
    ${o.uid?row(o.refunded?'已冲回积分':'本单积分',o.refunded?'−'+o.earned+' / 返还 '+o.spent:'+'+o.earned):''}
    ${o.refunded?mini(o.reason,o.refunded):''}${notes(o)&&!o.refunded?mark(notes(o)):''}</div>`
}
function orderActions(o){
  if(!o.bill||o.refunded)return ''
  if(owner)return btn('refund:'+o.id,'办理整单退款','border full')
  if(o.picked&&!o.rating)return btn('feedback:'+o.id,'评价这顿饭','red full')
  return ''
}
function queueState(o){
  if(!o.mode||o.refunded)return ''
  return o.picked?'已取餐 · '+o.picked.slice(11,16):o.ready?'请到出餐口取餐':'正在制作'
}
function pickup(){
  return d.orders.filter(o=>o.mode&&!o.picked&&!o.refunded).map(o=>
    `<section class="panel strip pickup ${o.ready?'ready':''}">${icon('bowl',27)}${mini('#'+o.id+' · '+queueState(o),o.mode+' · '+o.items)}${btn('refresh','刷新进度','border')}</section>`).join('')
}
function kitchen(){
  if(!d.kitchen.length)return ''
  return panel(head('出餐台 · '+d.kitchen.length+' 单','bowl',btn('refresh','刷新出餐台','link')),
    '<small>按收款时间排列。叫号只更新取餐页，不向手机发短信。</small>'+
    d.kitchen.map(o=>row(mini('#'+o.id+'　'+o.mode+' · '+o.name,o.created.slice(5,16)+' 下单 · '+o.items),
    btn((o.ready?'picked:':'ready:')+o.id,o.ready?'确认已取餐':'出餐叫号',o.ready?'border':'red'))).join(''),'kitchen')
}
function activitySignature(){
  return [d.orders.filter(o=>o.mode&&!o.picked&&!o.refunded).map(o=>[o.id,o.ready]).sort(),d.messages.filter(m=>!m.seen).length]
}
let checking=false
setInterval(async()=>{
  if(owner||!d?.user?.joined||busy||checking||document.hidden||dlg.open)return
  if(!d.user.channel&&!d.orders.some(o=>o.mode&&!o.picked&&!o.refunded))return
  const previous=d
  checking=true
  try{
    let a=await api('activity')
    if(previous!==d||owner||busy||dlg.open)return
    let sig=[a.active.map(o=>[o.id,o.ready]).sort(),a.unread]
    if(JSON.stringify(sig)!==JSON.stringify(activitySignature())){
      const fresh=await api('state')
      if(previous===d&&!owner&&!busy&&!dlg.open){d=fresh;await render(true)}
    }
  }catch{}finally{checking=false}
},6000)
function feedbackPrompt(){
  let o=d.orders.find(o=>o.bill&&o.picked&&!o.refunded&&!o.rating)
  if(!o)return ''
  return `<section class="panel strip">${icon('bowl',24)}${mini('这顿面吃得怎么样？','#'+o.id+' · '+o.items+' · '+money(o.paid))}${btn('feedback:'+o.id,'去评价','border')}</section>`
}
function menuButtons(){
  return Object.entries(d.menu).map(([name,price])=>btn('add:'+name,`<span>${name}</span><b>¥${price/100}</b>`,'dish')).join('')
}
function updateItems(){
  let total=0
  $('#lines').innerHTML=Object.entries(basket).map(([k,n])=>{
    total+=n*d.menu[k]
    return row(k,`<div class="counter">${btn('minus:'+k,'−','','aria-label="减少'+k+'"')} ${n} ${btn('add:'+k,'+','','aria-label="增加'+k+'"')}</div>`)
  }).join('')
  $('#amount').value=total?(total/100).toFixed(2):''
  resetPreview()
}
function resetPreview(){
  sale=null
  if($('#bill')&&!waiting)$('#bill').innerHTML=empty('请核对餐品、金额和会员码')
  if($('main #error'))$('main #error').textContent=''
}
function tender(){
  return btn('request','请顾客在手机上确认','red full')+btn('cash','现金收款','border full')
}
function showRequest(){
  const t=d.pending
  modal('请核对本次消费',`<div class="slip">${mini(t.mode+' · '+t.items,'陶仙居')}${receipt({...t,items:''})}</div>
    <small>模拟付款，不会真实扣款。金额不对可拒付，券和积分不变。</small>
    ${btn('approve:'+t.ref,'模拟支付 '+money(t.paid),'red full')}
    <div class="actions">${btn('decline:'+t.ref,'金额有误，拒付','border')}${btn('failed:'+t.ref,'模拟余额不足','border')}</div>`)
}
function watchCode(){
  clearInterval(clock)
  let pending=false
  const entry=d.code?.code
  clock=setInterval(async()=>{
    if(!dlg.open||owner||!$('#pass')||!entry)return clearInterval(clock)
    if(pending||busy)return
    pending=true
    try{
      const fresh=await api('state')
      if(busy||owner||!dlg.open||!$('#pass')||d.code?.code!==entry)return
      if(fresh.pending){clearInterval(clock);d=fresh;return showRequest()}
      if(fresh.code?.code!==entry){
        clearInterval(clock)
        const paid=fresh.orders.length>d.orders.length
        dlg.close();d=fresh;await render(true)
        notify(paid?'收款成功，券和积分已更新':'会员码已失效，可重新生成')
      }
    }catch{notify('连接不稳定，请刷新核对状态')}
    finally{pending=false}
  },2000)
}
function watchBill(ref){
  clearInterval(waiting)
  sessionStorage.setItem('saig21:waiting',ref)
  $('#bill').innerHTML=`<div class="wait">${icon('history',32)}<h3>等待顾客付款</h3>请顾客在会员码页面核对账单。<br>付款成功前，券和积分不会变动。</div>${btn('withdraw:'+ref,'撤回账单','border full')}`
  $('main .register').inert=true
  const poll=async()=>{
    if(!owner||tab!==1||!$('#bill')||!waiting)return clearInterval(waiting)
    if(tracking||busy)return
    tracking=true
    try{
      const result=await api('status',{ref})
      if(busy||!owner||tab!==1||sessionStorage.getItem('saig21:waiting')!==ref)return
      if(result.state==='待付款')return
      stopBill()
      await render()
      if(!owner||tab!==1)return
      $('#bill').innerHTML= result.order?mark(result.state+' · 订单 #'+result.order.id)+receiptView(result.order):
        '<div class="empty">'+result.state+'，未扣券或积分。请重新核对后收款。</div>'
    }catch{notify('暂未收到付款结果，请勿重复收款')}
    finally{tracking=false}
  }
  waiting=setInterval(poll,2000)
}
function stopBill(){
  clearInterval(waiting);waiting=null
  sessionStorage.removeItem('saig21:waiting')
  if($('main .register'))$('main .register').inert=false
}
function renderDesk(){
  clearInterval(waiting);waiting=null
  if(owner&&tab===1){
    basket={}
    const key=sessionStorage.getItem('saig21:waiting')
    if(key)watchBill(key)
  }
}
async function handleShop(a,b){
  const find=()=> (owner?d.recent:d.orders).find(o=>o.id===Number(b))
  switch(a){
    case 'ready':case 'picked':
      await api(a,{id:Number(b)})
      d=await api('state',{days})
      if($('.kitchen'))$('.kitchen').outerHTML=kitchen()
      if($('#recent'))$('#recent').innerHTML=orders(d.recent.slice(0,8))
      return notify(a==='ready'?'已更新取餐号 #'+b:'订单 #'+b+' 已取餐')
    case 'add':case 'minus':
      basket[b]=Math.min(30,(basket[b]||0)+(a==='add'?1:-1))
      if(!basket[b])delete basket[b]
      return updateItems()
    case 'clear':basket={};return updateItems()
    case 'read':
      await api('read',{id:Number(b)});await render();return
    case 'slip':{
      let o=find();return modal('消费小票',receiptView(o)+orderActions(o))
    }
    case 'feedback':{
      const o=find()
      return modal('这顿面吃得怎么样？',`${mini('订单 #'+o.id,o.items)}
       <label>整体感受${choices('rating',['请选择','满意','一般','不满意'])}</label>
       <label>说说具体原因${choices('tag',['请选择','味道好','出餐快','份量足','等餐太久','口味偏咸','份量偏少','订单有误','其他'])}</label>
       <small>只给本店查看。提交反馈不会开启营销提醒。</small>${btn('submitReview:'+b,'提交反馈','red full')}`)
    }
    case 'submitReview':
      await api('review',{id:Number(b),rating:$('#rating').value,tag:$('#tag').value})
      dlg.close();await render();return notify('已交给店主，处理进度可在消费小票中查看')
    case 'resolve':{
      const o=d.reviews.find(x=>x.id===Number(b))
      return modal('记录处理结果',mini('订单 #'+o.id+' · '+o.tag,o.items)+
        '<label>已完成的处理'+choices('fix',['请选择','已重做餐品','已补齐餐品','已向顾客解释','已调整备餐',...(o.refunded?['已核实退款']:[])])+'</label><small>处理记录展示在顾客小票，不额外发送消息。</small>'+btn('resolved:'+b,'确认记录','red full'))
    }
    case 'resolved':
      await api('resolve',{id:Number(b),fix:$('#fix').value})
      dlg.close();await render();return notify('已记录处理结果')
    case 'refund':{
      let o=find()
      return modal('确认整单退款',mini('#'+o.id+' · 退回 '+money(o.paid),o.items)+
      '<p>仅模拟原路退回。撤销本单所获积分，退还已用积分及原券，保留原到期日。此单从复购统计移除。</p>'+
       '<label>退款原因'+choices('reason',['请选择','收错金额','重复收款','餐品问题','顾客取消'])+'</label>'+btn('doRefund:'+b,'确认模拟退款','red full'))
    }
    case 'doRefund':
      await api('refund',{id:Number(b),reason:$('#reason').value})
      dlg.close();await render();return notify('退款成功，已更新权益和统计')
    case 'request':{
      if(!sale)return
      const {ref}=await api('request',sale)
      return watchBill(ref)
    }
    case 'withdraw':
      await api('withdraw',{ref:b});stopBill();resetPreview()
      return notify('已撤回，顾客权益未变化')
    case 'decline':case 'failed':case 'approve':{
      const r=await api(a,{ref:b})
      dlg.close();tab=0
      await render()
      if(a==='approve'){
        let o=d.orders.find(o=>o.id===r.order)
        window.scrollTo(0,0)
        if(o)return modal('付款成功',receiptView(o)+mark('当前余额 '+r.balance+' 积分')+btn('close','查看取餐进度','red full'))
      }
      return notify(a==='decline'?'已拒付，会员码已作废':'余额不足，未扣积分和券，可再次出示会员码')
    }
    case 'cash':
      if(!sale)return
      return modal('确认已收到现金',mini('应收 '+money(sale.paid),sale.itemsText)+
        '<p>请当面点清现金后再记账，本次仅模拟收款。</p>'+btn('pay','确认现金已收','red full'))
  }
}
