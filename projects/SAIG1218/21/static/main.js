let keyword='', subset='全部', sale, dest
const ranges=()=>`<select id="range" aria-label="统计区间">${[7,30,90].map(n=>`<option value="${n}" ${days===n?'selected':''}>近 ${n} 天</option>`).join('')}</select>`
function summary(){
  const count=d.people.reduce((n,u)=>n+u.visits,0)
  const groups=[0,1,2,3].map(i=>d.people.filter(u=>i===3?u.visits>=3:u.visits===i).length)
  return `<div class="head"><h1>经营概览</h1>${ranges()}</div>
  <div class="grid"><section class="panel rate"><h2>会员复购率</h2>
  <b id="rate">${d.rate===null?'—':d.rate+'%'}</b>
  <div>${d.repeat} 人复购　/　${d.buyers} 人消费</div>
  <small>${d.start} 至 ${d.today} · 按会员去重</small></section>
  ${panel(head('到店频次','chart',btn('tab:2','核对明细'+icon('arrow',16),'link')),
  groups.map((g,i)=>`<div class="bar">${['未到店','1 次','2 次','3 次及以上'][i]}<div><i style="width:${g/d.people.length*100}%"></i></div><b>${g} 人</b></div>`).join(''))}</div>
  ${panel(head('统计口径','coin'),`<p>区间内有至少 2 笔实付订单的会员人数 ÷ 有至少 1 笔实付订单的会员人数。同日多笔按多次计，未消费会员不计入分母。</p><div class="actions">${mark('会员 '+d.people.length+' 人')}${mark('实付 '+count+' 笔')}${mark('已订阅 '+d.people.filter(x=>x.channel).length+' 人')}</div>`)}
  ${panel(head('近期收银 · 最多 80 笔','history',btn('tab:1','收银核销','red')),orders(d.recent))}`
}
function people(){
  const sending=tab===3
  const list=d.people.filter(u=>(u.name+u.id).includes(keyword)&&
    (sending?!!u.channel:subset==='全部'||(subset==='复购'?u.visits>=2:subset==='仅一次'?u.visits===1:!u.visits)))
  return '<p>共 '+list.length+' 人</p>'+list.map(u=>row(
    mini(u.name+'　'+u.id,sending?u.channel+' · 授权于 '+u.changed:'消费 '+u.visits+' 次　'+money(u.paid)),
    sending?btn('send:'+u.id,u.sent?'今日已提醒':'模拟发送','border',u.sent?'disabled':''):
    mark(u.visits>=2?'复购':u.visits?'仅一次':'未到店'))).join('')+(list.length?'':empty('没有符合条件的顾客'))
}
function manage(){
  const sending=tab===3
  return panel(head(sending?'已授权顾客':'顾客明细',sending?'shield':'user',sending?btn('refresh','刷新授权','link'):ranges()),
    (sending?`<p>只列出已同意的顾客，按授权渠道写入模拟收件箱，每人每天最多一条。</p><blockquote>${d.template}</blockquote>`:
    `<p>${d.start} 至 ${d.today}，共 ${d.buyers} 人消费，${d.repeat} 人复购。</p>`)+
    `<div class="actions"><input id="search" placeholder="搜索姓名或会员号" aria-label="搜索顾客" maxlength="30">${sending?'':`<select id="subset" aria-label="到店频次">${['全部','复购','仅一次','未到店'].map(n=>'<option>'+n+'</option>').join('')}</select>`}</div><div id="people">${people()}</div>`)+
    (sending?panel(head('最近发送 · 最多 30 条','history'),d.history.map(m=>row(mini(m.name+' · '+m.channel,m.sent),mark('模拟送达'))).join('')||empty('暂无发送记录')):'')
}
function cashier(){
  return `<div class="grid">${panel(head('收银核销','scan'),`
    <label>顾客出示的会员码<input id="code" inputmode="numeric"  placeholder="输入 6 位数字"></label>
    <label>订单原价（元）<input id="amount" inputmode="decimal"  placeholder="例如 38.50"></label>
    ${btn('preview','核对订单','red full')}<div id="error" role="alert"></div>`)}
    ${panel(head('结算明细','ticket'),'<div id="bill">'+empty('输入会员码与原价，核对优惠后再收款')+'</div>')}</div>
    ${panel(head('最近收银','history'),orders(d.recent.slice(0,4)))}`
}
function receipt(r){
  return row(r.name,'会员 '+r.uid)+row('订单原价',money(r.gross))+row(r.ticket||'未使用优惠券','−'+money(r.discount))+row('抵扣 '+r.spent+' 积分','−'+money(r.spent*10))+row('实付金额','<strong class="gain">'+money(r.paid)+'</strong>')+row('本单 +'+r.earned+' 积分','结余 '+r.balance+' 积分')
}
async function render(){
  d=await api('state',{days})
  keyword='';subset='全部';sale=null
  header()
  $('main').innerHTML=owner?[summary,cashier,manage,manage][tab]():customer()
}
async function act(key){
  const [a,b]=key.split(':')
  switch(a){
    case 'close':return dlg.close()
    case 'owner':
      if(owner)return
      return modal('老板登录',`<label>门店口令<input id="pin" type="password" inputmode="numeric" placeholder="请输入老板口令" maxlength="48"></label>${btn('signin','进入老板端','red full')}<p>口令见随附的一页说明。切回顾客端将退出老板登录。</p>`)
    case 'signin':
      await login('owner',$('#pin').value)
      if(d.code)tab=1
      break
    case 'customer':
      if(owner){await api('logout');delete S.owner;S.mode='customer';owner=false;tab=0;break}
    case 'switch':
      return modal('切换模拟顾客',`<p>两位演示顾客均可随时切回。阿禾首次体验时尚未入会。</p>${btn('regular','林小满 · 老会员','border full')}${btn('guest','阿禾 · 新客体验（保留记录）','red full')}`)
    case 'regular':case 'guest':
      await login(a);tab=0;break
    case 'tab':tab=Number(b);filter='可使用';break
    case 'join':await api('join');tab=0;notify('入会成功，5 元见面券已放入券包');break
    case 'filter':filter=b;break
    case 'show':return d.code?showCode():prepare(null)
    case 'use':return prepare(Number(b))
    case 'generate':
      await api('code',{coupon:Number($('#coupon').value)||null,points:Number($('#points').value)})
      await render();return showCode()
    case 'cancel':await api('cancel');notify('会员码已作废');break
    case 'birth':
      const opts=(n,x)=>Array.from({length:n},(_,j)=>`<option value="${String(j+1).padStart(2,'0')}">${j+1} ${x}</option>`).join('')
      return modal('登记生日',`<p>生日仅用于发券，登记后不能自行修改。不会开启到店提醒。</p>
        <div class="actions"><select aria-label="月" id="month">${opts(12,'月')}</select><select aria-label="日" id="day">${opts(31,'日')}</select></div>${btn('saveBirth','确认登记','red full')}`)
    case 'saveBirth':await api('birth',{birth:$('#month').value+'-'+$('#day').value});notify('生日已登记');break
    case 'sub':case 'unsub':
      await api('subscribe',{channel:b||''});notify(b?'已订阅 · '+b:'已退订，不再接收提醒');break
    case 'send':
      dest=d.people.find(x=>x.id===Number(b))
      return modal('确认模拟发送',`<p>${dest.name} · ${dest.channel}</p><blockquote>${d.template}</blockquote>${btn('confirm','确认发送','red full')}`)
    case 'confirm':
      await api('send',{uid:dest.id,channel:dest.channel});notify('已写入顾客模拟收件箱');break
    case 'preview':{
      let v=$('#amount').value
      if(!/^\d{1,5}(\.\d{1,2})?$/.test(v))throw new Error('请输入有效金额，最多两位小数')
      sale={code:$('#code').value,gross:Math.round(Number(v)*100)}
      const r=await api('preview',sale)
      if(sale)$('#bill').innerHTML=receipt(r)+btn('pay','确认收款并核销','red full')
      return
    }
    case 'pay':{
      if(!sale)return
      const r=await api('pay',sale)
      await render()
      $('#bill').innerHTML=mark('核销成功 · 订单 #'+r.order)+receipt(r)
      return
    }
  }
  dlg.close();await render()
  if(['customer','signin','guest','regular','tab','join'].includes(a))window.scrollTo(0,0)
}
async function run(a){
  if(!busy && a!=="refresh")$('#toast').textContent=""
  if(busy)return
  busy=true
  const error=dlg.open?dlg.querySelector('#error'):document.querySelector('main #error')
  if(error)error.textContent=''
  try {await act(a)} catch(e){
    if(error && error.isConnected)error.textContent=e.message
    else notify(e.message)
  } finally {busy=false}
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-a]')
  if(b)run(b.dataset.a)
})
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.id==='pin')run('signin')})
document.addEventListener('input',e=>{
  if(e.target.id==='search'){keyword=e.target.value.trim();$('#people').innerHTML=people()}
  if(['amount','code'].includes(e.target.id)){sale=null;$('#bill').innerHTML=empty('请重新核对金额和会员码');$('main #error').textContent=''}
})
document.addEventListener('change',e=>{
  if(e.target.id==='range'){days=Number(e.target.value);run('refresh')}
  if(e.target.id==='subset'){subset=e.target.value;$('#people').innerHTML=people()}
})
window.addEventListener('focus',()=>{if(d&&!owner&&!dlg.open&&!busy)run('refresh')})
async function start(){
  if(!S.customer)await login('regular')
  owner=S.mode==='owner'&&!!S.owner
  await render()
  if(location.pathname==='/' && location.search==='?owner'&&!owner)act('owner')
}
start().catch(e=>$('main').textContent='载入失败，请刷新重试。'+e.message)
