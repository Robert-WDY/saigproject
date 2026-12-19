const $=s=>document.querySelector(s), dlg=$('dialog'), S=new Proxy({},{
  get:(_,k)=>sessionStorage.getItem('saig21:'+k),
  set:(_,k,v)=>{sessionStorage.setItem('saig21:'+k,v);return true},
  deleteProperty:(_,k)=>{sessionStorage.removeItem('saig21:'+k);return true}
})
let d,owner=false,tab=0,days=30,filter='可使用',busy=false,clock,delay
const paths={
  qr:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM6 6h1v1H6zM17 6h1v1h-1zM6 17h1v1H6zM14 14h3v3h4M14 19v2h3M21 14v.5M21 21v-.5',
  coin:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M12 6l1.7 3.8 4.2.6-3 3 .7 4.2-3.6-2-3.6 2 .7-4.2-3-3 4.2-.6Z',
  ticket:'M2 5h20v5a2 2 0 0 0 0 4v5H2v-5a2 2 0 0 0 0-4Z M15 6v2m0 3v2m0 3v2',
  bell:'M4 17h16l-2-4V9a6 6 0 0 0-12 0v4z M10 21h4 M12 2v1',
  user:'M4 21a8 7 0 0 1 16 0M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  shop:'M4 11v10h16V11M4 3h16l2 7q-2 4-5 0-2 4-5 0-2 4-5 0-3 4-5 0Z M9 21v-6h6v6',
  arrow:'m9 6 6 6-6 6',down:'m6 9 6 6 6-6',
  crown:'m3 6 5 5 4-7 4 7 5-5-2 12H5Z M6 21h12',
  scan:'M3 8V4h4m10 0h4v4M3 16v4h4m10 0h4v-4M7 8v8m3-8v8m4-8v8m3-8v8',
  bowl:'M2 12h20q-1 8-10 8T2 12ZM8 22h8M6 9q-2-3 13-7M10 9q1-2 11-3M15 10q2-3 5 0',
  history:'M4 5v5h5M4 10a9 9 0 1 1 0 5M12 7v5l4 2',
  x:'M6 6l12 12M18 6 6 18',chart:'M4 3v18h17M9 16v-5m5 5V6m5 10V9',
  gift:'M3 9h18v4H3z M5 13v8h14v-8M12 9v12M12 9Q4 9 6 4 9 0 12 9 15 0 18 4 20 9 12 9',
  shield:'m12 2 8 3v6q0 7-8 11-8-4-8-11V5Z M8 12l3 3 5-6'
}
const icon=(k,n=20)=>`<svg aria-hidden="true" width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`
const btn=(act,label,cls='',extra='')=>`<button type="button" data-a="${act}" class="${cls}" ${extra}>${label}</button>`
const money=c=>'¥'+(c/100).toFixed(2)
const day=t=>t.slice(0,10).replaceAll('-','.')
const head=(name,k,more='')=>`<div class="head"><h2>${icon(k,23)}${name}</h2>${more}</div>`
const panel=(title,body,cls='')=>`<section class="panel ${cls}">${title}${body}</section>`
const row=(a,b='',cls='')=>`<div class="row ${cls}">${a}${b&&!b.startsWith('<')?'<span>'+b+'</span>':b}</div>`
const more=i=>btn('tab:'+i,'查看全部'+icon('arrow',15),'link')
const mini=(title,body)=>`<div><strong>${title}</strong><small>${body}</small></div>`
const empty=txt=>`<p class="empty">${txt}</p>`
const mark=txt=>`<span class="mark">${txt}</span>`
function notify(txt){
  clearTimeout(delay); $('#toast').textContent=txt
  delay=setTimeout(()=>$('#toast').textContent='',2400)
}
function modal(title,html){
  dlg.innerHTML=`<div class="head"><h2>${title}</h2>${btn('close',icon('x'),'','aria-label="关闭"')}</div>${html}<div id="error" role="alert"></div>`
  if(!dlg.open)dlg.showModal()
  dlg.querySelector('input')?.focus()
}
async function api(action, body={}){
  let res
  for(let attempt=0;attempt<2;attempt++){
    try {
      res=await fetch('./api/'+action,{method:'POST',headers:{'Content-Type':'application/json',Authorization:owner?S.owner||'':S.customer||''},body:JSON.stringify(body),signal:AbortSignal.timeout(12000)})
      if(res.status>=500 && action==='state' && !attempt)continue
      break
    } catch (error){
      if(action!=='state'||attempt)throw new Error('连接不稳定，请刷新核对操作结果')
    }
  }
  let r=await res.json().catch(()=>({error:'服务繁忙，请刷新核对结果'}))
  if(res.status===401){delete S[owner?'owner':'customer'];location.reload()}
  if(!res.ok) throw Object.assign(new Error(r.error||'请求失败'),{status:res.status})
  return r
}
async function login(kind){
  const {token}=await api('login',{kind})
  owner=kind==='owner'
  S[owner?'owner':'customer']=token
  tab=0;filter='可使用'
}
function header(){
  const nav=owner?['经营概览','收银核销','顾客明细','到店提醒','用餐反馈']:['会员中心','积分明细','我的券包','到店提醒'+(d.messages.some(m=>!m.seen)?' •':'')]
  $('header').innerHTML=`<div class="wrap"><div class="brand"><img src="logo.svg" alt="">陶仙居<span>鱼籽炸酱面</span></div>
  <nav>${!owner&&!d.user.joined?'<span class="welcome">欢迎光临陶仙居</span>':nav.map((n,i)=>btn('tab:'+i,n,tab===i?'active':'')).join('')}</nav>
  <a class="scanLink" href="scan.html" target="_blank" rel="noopener">${icon('qr',20)}手机扫码</a>
  <div class="roles">${btn('customer',icon('user',17)+'顾客',owner?'':'chosen')}${btn('owner',icon('shop',17)+'老板',owner?'chosen':'')}</div></div>`
}
const status=c=>c.used?'已使用':c.expires<d.today?'已过期':'可使用'
const available=()=>d.coupons.filter(c=>status(c)==='可使用')
function tickets(list){
  return list.map(c=>`<div class="ticket ${c.discount===500?'gold':''} ${status(c)!=='可使用'?'muted':''}">
    <b><i>¥</i>${c.discount/100}</b>
    ${mini(c.title,`满 ${c.minimum/100} 元可用<br>${day(c.used||c.expires)} ${c.used?'已核销':'到期'}`)}
    ${status(c)==='可使用'?btn('use:'+c.id,'去使用','small'):'<strong>'+status(c)+'</strong>'}</div>`).join('')||empty('这里暂时没有券')
}
function orders(list){
  return list.map(o=>row(`<span class="symbol">${icon('bowl',23)}</span>`+mini((owner?o.name:'到店消费')+'　'+money(o.paid),
    '#'+o.id+' · '+o.created.slice(0,16)+(o.items?'<br>'+o.items:'')+(o.ticket?' · '+o.ticket:'')+(o.spent?' · 抵扣 '+o.spent+' 分':'')+(queueState(o)?'<br>'+queueState(o):'')+(notes(o)?'<br>'+notes(o):'')),
    `<div class="gain">${o.refunded?'已退':o.uid?'+'+o.earned+' <em>积分</em>':'散客'}${o.bill?'<br>'+btn('slip:'+o.id,'查看小票','link'):''}</div>`)).join('')||empty('还没有消费记录')
}
function hero(){
  let u=d.user
  const stat=(i,n,title)=>btn('tab:'+i,`<b>${n}</b><span>${title}</span>`,'stat')
  return `<section class="hero"><img src="noodles.svg" alt="陶仙居鱼籽炸酱面">
    <div class="heroText">${u.joined?`
    <div class="identity">${btn('switch',u.name+icon('down',19),'name','aria-label="切换模拟顾客"')}<span>${icon('crown',16)}街坊会员</span></div>
    <div class="number">会员号　${u.id}</div>
    <div class="stats">${stat(1,u.points,'可用积分')}${stat(2,available().length,'可用券')}${stat(1,new Set(d.orders.filter(o=>!o.refunded).map(o=>o.created.slice(0,10))).size,'到店天数')}</div>
    ${btn('show',icon('scan',21)+'出示会员码','cream')}${btn('guest','体验新顾客'+icon('arrow',15),'newguest')}`:`
    <h1>来碗面，交个朋友</h1><p>加入陶仙居街坊会员，即领 5 元见面券。</p>
    ${btn('join',icon('crown')+'一键入会','cream')}<div class="note">自愿加入，默认不订阅任何提醒</div>`}
    </div></section>`
}
function benefits(){
  return panel(head('街坊会员权益','gift',btn('regular','体验 8 天前来过的会员','link')),'<div class="benefits">'+[
    ['coin','消费攒积分','实付每满 1 元积 1 分，10 分可抵 1 元。'],
    ['ticket','生日有好礼','自愿登记生日，生日月领取满 30 减 10 元券。'],
    ['shield','提醒由你做主','自行选择接收方式，随时一键退订。']
  ].map(([k,a,b])=>row('<span class="symbol">'+icon(k)+'</span>'+mini(a,b))).join('')+'</div>')
}
function consentBar(){
  let ch=d.user.channel
  return `<section class="panel strip">${icon('bell',24)}${mini('到店提醒',ch?'已订阅 · '+ch:'未订阅，只有你同意后才会收到提醒')}
    ${ch?btn('unsub','一键退订','border'):btn('tab:3','提醒设置'+icon('arrow',16),'border')}</section>`
}
function birthday(){
  let birth=d.user.birth
  return `<section class="panel strip">${icon('gift',24)}${mini('生日礼遇',birth?birth.replace('-',' 月 ')+' 日 · 每年生日月自动发券，限当月使用':'自愿登记生日，生日月领满 30 减 10 元券。')}${birth?'':btn('birth','登记生日','border')}</section>`
}
function reminders(){
  const u=d.user
  return panel(head('到店提醒','bell',u.channel?mark('已订阅 · '+u.channel):mark('未订阅')),
  `<p>偶尔提醒你来吃面，每天最多一条。可随时退订，选择新方式将替换原方式。</p><p>两种方式均写入下方模拟收件箱，不会向手机发送短信。</p>
  <div class="actions">${['站内信','模拟短信'].filter(x=>x!==u.channel).map(x=>btn('sub:'+x,'同意接收'+x,'border')).join('')}${u.channel?btn('unsub','一键退订','red'):''}</div>`)+
  panel(head('模拟收件箱','history',btn('refresh','刷新','link')),d.messages.map(m=>row(mini(m.channel+'　'+m.sent,m.seen?m.body:'你有一条到店提醒'),m.seen?mark('已读'):btn('read:'+m.id,'查看消息','border'))).join('')||empty('暂无消息'))+
  panel(head('授权记录','shield'),d.consent.map(x=>row(x.channel?'同意接收'+x.channel:'已退订',x.changed)).join('')||empty('尚未授权'))
}
function customer(){
  if(!d.user.joined) return hero()+benefits()+ '<small>同一浏览器记住当前顾客 30 天。老会员演示会另建一位 8 天前有一笔 28 元消费的顾客。</small>'
  if(tab===1)return panel(head('可用积分　'+d.user.points,'coin',btn('show','出示会员码','red')), '<p>实付每满 1 元积 1 分。10 积分抵 1 元，每单最多抵 5 元，可和一张券叠加。</p>')+
    panel(head('消费记录 · '+d.orders.length+' 笔','history'),orders(d.orders))
  if(tab===2)return panel(head('我的券包','ticket'),`<div class="actions">${['可使用','已使用','已过期'].map(x=>btn('filter:'+x,x,x===filter?'red':'border')).join('')}</div>`+tickets(d.coupons.filter(c=>status(c)===filter)))+birthday()
  if(tab===3)return reminders()
  return pickup()+hero()+(d.pending?panel(head('待确认账单','scan',btn('show','核对金额','red')),d.pending.items+' · '+money(d.pending.paid)):'')+feedbackPrompt()+`<div class="grid">${panel(head('我的券包','ticket',more(2)),tickets(available().slice(0,2)))}${panel(head('最近消费','history',more(1)),orders(d.orders.slice(0,3)))}</div>`+consentBar()+birthday()
}
function prepare(id){
  let max=Math.min(5,Math.floor(d.user.points/10))
  modal('出示会员码',`<label>本次用券<select id="coupon"><option value="">不使用优惠券</option>${available().map(c=>`<option value="${c.id}" ${c.id===id?'selected':''}>${c.title} · 满 ${c.minimum/100} 减 ${c.discount/100} 元</option>`).join('')}</select></label>
  <label>积分抵扣 · 可用 ${d.user.points} 分<select id="points"><option value="0">不使用积分</option>${Array.from({length:max},(_,i)=>`<option value="${10*(i+1)}">${10*(i+1)} 积分抵 ${i+1} 元</option>`).join('')}</select></label>
  <p>生成后，允许本店在此页面展示本次账单。请在 5 分钟内出示并保持页面打开，旧码将失效。</p>${btn('generate','生成会员码','red full')}`)
}
function showCode(){
  if(d.pending)return showRequest()
  const t=d.code, c=d.coupons.find(x=>x.id===t.coupon)
  modal('到店会员码',`<div class="receipt"><b id="pass">${t.code}</b><p>${c?c.title+' · 满 '+c.minimum/100+' 减 '+c.discount/100:'不用券'}　${t.points?'抵扣 '+t.points+' 分':'不抵积分'}</p>
  <p>请向老板出示，${t.expires.slice(11)} 前有效</p><small>保持页面打开，等老板开单后核对付款。</small></div>
  <div class="actions">${btn('cancel','作废此码','border')}${btn('owner','切到老板核销','red')}</div>`)
  watchCode()
}
