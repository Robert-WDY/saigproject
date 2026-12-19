let keyword='', subset='全部', sale, dest
const ranges=()=>`<select id="range" aria-label="统计区间">${[7,30,90].map(n=>`<option value="${n}" ${days===n?'selected':''}>近 ${n} 天</option>`).join('')}</select>`
function trendChart(){
  return '<div class="trend" aria-label="各截止日的滚动复购率">'+d.trend.map(t=>{
    const rate=t.buyers?t.repeat*100/t.buyers:null
    const label=rate===null?'—':rate.toFixed(1)+'%'
    return `<div title="截至 ${t.end} 的 ${days} 天 · ${t.repeat} / ${t.buyers} 人"><strong>${label}</strong><div><i style="height:${rate||0}%"></i></div>${t.end.slice(5).replace('-','/')}</div>`
  }).join('')+'</div>'
}
function outreach(){
  const m=d.outreach
  return panel(head('提醒后的回店情况','bell',tab===3?ranges():btn('tab:3','查看与提醒'+icon('arrow',15),'link')),
    `<div class="metrics outreach">
      ${mini(m.sent+' 人','收到提醒 · '+m.messages+' 条')}${mini(m.read+' 人','主动查看')}
      ${mini(m.returned+' 人','7 天内回店')}${mini(money(m.paid),'回店实付')}
    </div><small>按近 ${days} 天发出的提醒统计，人数各自去重。每笔实付只匹配此前 7 天内最后一条提醒，退款剔除。回店原因无法仅凭提醒记录判断。</small>`+
    (tab===3?`<details><summary>查看已读与回店记录（最近 30 条）</summary>${
      d.history.map(m=>row(mini(m.name+' · '+m.channel,m.sent+(m.orders?'<br>'+m.orders+' 笔实付 '+money(m.paid):'')),mark((m.seen?'已读':'未读')+(m.returned?' · 已回店':'')))).join('')||empty('所选期间没有发出提醒')
    }</details>`:''))
}
function summary(){
  const groups=[0,1,2,3].map(i=>d.people.filter(u=>i===3?u.visits>=3:u.visits===i).length)
  const t=d.totals
  return `<div class="head"><h1>经营概览</h1>${ranges()}</div>
  <div class="grid"><section class="panel rate"><h2>跨日复购率</h2>
  <b id="rate">${d.rate===null?'—':d.rate+'%'}</b>
  <div>${d.repeat} 人复购　/　${d.buyers} 人消费</div>
  <small>${d.start} 至 ${d.today} · 同一天多单只算一次到店</small>${trendChart()}<small>各截止日往前 ${days} 天的复购率</small></section>
  ${panel(head('会员到店天数','chart',btn('tab:2','核对明细'+icon('arrow',16),'link')),
  groups.map((g,i)=>`<div class="bar">${['未到店','1 天','2 天','3 天及以上'][i]}<div><i style="width:${g/(d.people.length||1)*100}%"></i></div><b>${g} 人</b></div>`).join(''))}</div>
  ${panel(head('门店收支','coin',reviewCount()),`<div class="metrics">
  ${mini(money(t.gross_paid-t.refunds),'净收款（含散客）')}${mini(t.n-t.cancelled+' 单','有效订单 · 散客 '+t.walkins+' 单')}
  ${mini(money(t.refunds),'整单退款 · '+t.cancelled+' 单')}${mini(d.people.filter(u=>u.suggested).length+' 人','可提醒 · 已有 7 天未到店')}</div>
  <details><summary>复购怎么算？</summary><p>有效订单覆盖至少两个自然日的会员人数 ÷ 有效消费会员人数。仅统计所选区间，按北京时间去重，排除退款和散客。另按两笔及以上订单计算，共 ${d.repeat_orders} 人，${d.buyers?(d.repeat_orders*100/d.buyers).toFixed(1)+'%':'暂无有效消费'}。两种算法的差额来自同日多单。</p>
  <p>会员 ${d.people.length} 人，已订阅 ${d.people.filter(x=>x.channel).length} 人。退款按原订单日期冲减。数据含模拟样例及现场操作。</p></details>`)}
  ${outreach()}
  ${panel(head('近期收银 · 最多 80 笔','history',btn('tab:1','收银核销','red')),orders(d.recent))}`
}
function suggestion(u){
  const offer=u.offer?u.offer.title+' · '+u.offer.expires.slice(5).replace('-','/')+' 到期':''
  return `<div class="reason"><strong>${u.name}　${u.id}</strong>${u.suggested?'<span>建议联系</span>':''}
    <small>${whenVisit(u)} · 近 30 天到店 ${u.visits30} 天</small>
    ${offer?'<small class="offer">'+icon('ticket',16)+offer+'</small>':''}
    <small>${u.channel} · 授权于 ${u.changed}</small></div>`
}
function people(){
  const sending=tab===3
  const list=d.people.filter(u=>(u.name+u.id).includes(keyword)&&
    (sending?!!u.channel&&(subset!=='建议联系'||u.suggested):subset==='全部'||(subset==='复购'?u.visits>=2:subset==='仅一天'?u.visits===1:!u.visits)))
  if(sending)list.sort((a,b)=>Number(b.suggested)-Number(a.suggested)||
    (a.offer?.expires||'9999').localeCompare(b.offer?.expires||'9999')||b.visits30-a.visits30||(b.gap||0)-(a.gap||0))
  return '<p>共 '+list.length+' 人</p>'+list.map(u=>row(
    sending?suggestion(u):mini(u.name+'　'+u.id,'消费 '+u.purchases+' 笔 · '+u.visits+' 天　'+money(u.paid)+(u.last?'<br>最近到店 '+u.last.slice(0,16):'')),
    sending?btn('send:'+u.id,u.blocked||'模拟发送','border',u.blocked?'disabled':''):
    mark(u.visits>=2?'复购':u.visits?'仅一天':'未到店'))).join('')+(list.length?'':empty('没有符合条件的顾客'))
}
function manage(){
  const sending=tab===3
  return (sending?outreach():'')+panel(head(sending?'已授权顾客':'顾客明细',sending?'shield':'user',sending?btn('refresh','刷新授权','link'):ranges()),
    (sending?`<p>当前有 ${d.people.filter(u=>u.channel).length} 人授权。建议联系至少 7 天没来的熟客，优先展示 14 天内有券到期的人。发送前可预览，需逐人确认。</p>`:
    `<p>${d.start} 至 ${d.today}，共 ${d.buyers} 人消费，${d.repeat} 人跨日复购。</p>`)+
    `<div class="actions"><input id="search" placeholder="搜索姓名或会员号" aria-label="搜索顾客" maxlength="30"><select id="subset" aria-label="筛选">${(sending?['全部','建议联系']:['全部','复购','仅一天','未到店']).map(n=>'<option>'+n+'</option>').join('')}</select></div><div id="people">${people()}</div>`)
}
function cashier(){
  return `<div class="grid">${panel(head('点单收银','scan','<div class="deskTools" aria-label="用餐方式">'+choices('dine',['堂食','打包'])+btn('clear','清空','link')+'</div>'),`
    <div class="dishes">${menuButtons()}</div><div id="lines"></div>
    <small>模拟菜单，可点选加购，也可手输原价。</small>
    <label>订单原价（元）<input id="amount" inputmode="decimal" maxlength="8" placeholder="例如 28.00"></label>
    <label class="walk"><input type="checkbox" id="walkin"> 散客直接结账，不办会员</label>
    <label id="codeLabel">顾客出示的会员码<input id="code" inputmode="numeric" maxlength="6" placeholder="输入 6 位数字"></label>
    ${btn('preview','核对订单','red full')}<div id="error" role="alert"></div>`,'register')}
    ${panel(head('结算明细','ticket'),'<div id="bill">'+empty('核对无误后，请顾客在手机确认或当面收取现金')+'</div>')}</div>
    ${kitchen()}${panel(head('最近收银','history',btn('refresh','刷新记录','link')),'<div id="recent">'+orders(d.recent.slice(0,8))+'</div>')}`
}
function receipt(r){
  return (r.items?'<small>'+r.items+'</small>':'')+row(r.name,r.uid?'会员 '+r.uid:'不积分')+row('订单原价',money(r.gross))+row(r.ticket||'未使用优惠券','−'+money(r.discount))+row('抵扣 '+r.spent+' 积分','−'+money(r.spent*10))+row('实付金额','<strong class="gain">'+money(r.paid)+'</strong>')+(r.uid?row('本单 +'+r.earned+' 积分','结余 '+r.balance+' 积分'):'')
}
async function render(cached=false){
  if(!cached)d=await api('state',{days})
  keyword='';subset='全部';sale=null
  header()
  $('main').innerHTML=owner?[summary,cashier,manage,manage,reviewList][tab]():customer()
  renderDesk()
}
async function act(key){
  const [a,b]=key.split(':')
  switch(a){
    case 'close':return dlg.close()
    case 'owner':{
      if(owner)return
      await login('owner')
      history.replaceState(null,'',location.pathname+'?owner')
      if(d.code){
        const current=d.code.code
        tab=1;dlg.close();await render();$('#code').value=current;$('#amount').focus()
        return
      }
      break
    }
    case 'customer':
      if(owner){
        await api('logout')
        delete S.owner
        owner=false;tab=0
        history.replaceState(null,'',location.pathname)
        await ensureCustomer()
        break
      }
    case 'switch':
      return modal('切换模拟顾客',`<p>体验会员权益或从一位未入会的顾客开始。切换后即离开当前账号。本浏览器记住当前顾客 30 天，清除网站数据或换设备无法找回。</p>${btn('regular','体验 8 天前来过的会员','border full')}${btn('guest','体验新顾客','red full')}`)
    case 'regular':case 'guest':
      await login(a);tab=0;break
    case 'tab':tab=Number(b);filter='可使用'
      if(owner&&tab===1){
        await render(true);window.scrollTo(0,0)
        const desk=$('.register')
        api('state',{days}).then(fresh=>{
          if(!busy&&owner&&desk===$('.register')){
            d=fresh
            if($('.kitchen'))$('.kitchen').outerHTML=kitchen()
            else if(d.kitchen.length)$('.grid').insertAdjacentHTML('afterend',kitchen())
            $('#recent').innerHTML=orders(d.recent.slice(0,8))
          }
        }).catch(()=>notify('请点击刷新记录重试'))
        return
      }
      break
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
      return modal('登记生日',`<p>请使用虚构月日，生日仅用于发券，登记后不能自行修改。不会开启到店提醒。</p>
        <div class="actions"><select aria-label="月" id="month">${opts(12,'月')}</select><select aria-label="日" id="day">${opts(31,'日')}</select></div>${btn('saveBirth','确认登记','red full')}`)
    case 'saveBirth':await api('birth',{birth:$('#month').value+'-'+$('#day').value});notify('生日已登记');break
    case 'sub':case 'unsub':
      await api('subscribe',{channel:b||''});notify(b?'已订阅 · '+b:'已退订，不再接收提醒');break
    case 'send':
      dest=d.people.find(x=>x.id===Number(b))
      return modal('确认模拟发送',`${suggestion(dest)}<blockquote>${dest.preview}</blockquote><p>仅写入模拟收件箱，每人每天最多一条。</p>${btn('confirm','确认发送','red full')}`)
    case 'confirm':
      try{
        await api('send',{uid:dest.id,channel:dest.channel,consent_id:dest.consent_id,preview:dest.preview})
      }catch(e){
        if(![403,409].includes(e.status))throw e
        modal('本次提醒未发送',mini(dest.name+' · '+dest.id,'原定渠道 · '+dest.channel)+
          '<blockquote role="alert">'+e.message+'</blockquote><p>顾客收件箱没有新增消息。请刷新授权名单，重新核对后再操作。</p>'+
          btn('refresh','刷新名单','red full'))
        await render()
        return
      }
      notify('已写入顾客模拟收件箱');break
    case 'preview':{
      let v=$('#amount').value
      if(!/^\d{1,5}(\.\d{1,2})?$/.test(v))throw new Error('请输入有效金额，最多两位小数')
      sale={code:$('#walkin').checked?'':$('#code').value,walkin:$('#walkin').checked,gross:Math.round(Number(v)*100),items:{...basket},mode:$('#dine').value,ref:crypto.randomUUID().replaceAll('-','')}
      const r=await api('preview',sale)
      if(sale){
        sale.paid=r.paid;sale.itemsText=r.items
        $('#bill').innerHTML=receipt(r)+(r.uid?tender():btn('cash','现金收款','red full'))
        if(innerWidth<=850)$('#bill').scrollIntoView({block:'center'})
      }
      return
    }
    case 'pay':{
      if(!sale)return
      const r=await api('pay',sale)
      dlg.close()
      await render()
      $('#bill').innerHTML=mark('核销成功 · 订单 #'+r.order)+receipt(r)
      return
    }
    case 'refresh':break
    default:return handleShop(a,b)
  }
  dlg.close();await render()
  if(['customer','owner','guest','regular','tab','join'].includes(a))window.scrollTo(0,0)
}
async function run(a){
  if(busy)return
  busy=true;document.body.setAttribute('aria-busy','true')
  const error=dlg.open?dlg.querySelector('#error'):document.querySelector('main #error')
  if(error)error.textContent=''
  try {await act(a)} catch(e){
    if(error && error.isConnected)error.textContent=e.message
    else notify(e.message)
  } finally {busy=false;document.body.removeAttribute('aria-busy')}
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-a]')
  if(b)run(b.dataset.a)
})
document.addEventListener('input',e=>{
  if(e.target.id==='search'){keyword=e.target.value.trim();$('#people').innerHTML=people()}
  if(e.target.id==='amount'){basket={};$('#lines').innerHTML=''}
  if(e.target.id==='walkin')$('#codeLabel').hidden=e.target.checked
  if(['amount','code','walkin','dine'].includes(e.target.id))resetPreview()
})
document.addEventListener('change',e=>{
  if(e.target.id==='range'){days=Number(e.target.value);run('refresh')}
  if(e.target.id==='subset'){subset=e.target.value;$('#people').innerHTML=people()}
})
window.addEventListener('focus',async()=>{
  if(!d||owner||dlg.open||busy)return
  const previous=d, token=S.customer
  try{
    const fresh=await api('state')
    if(!owner&&previous===d&&S.customer===token&&!busy&&!dlg.open){
      d=fresh; await render(true)
    }
  }catch{notify('可点击当前栏目刷新')}
})
async function ensureCustomer(){
  if(!S.customer)await login('resume')
}
async function start(){
  const entry=new URLSearchParams(location.search)
  if(entry.has('owner')){
    if(S.owner)owner=true
    else await login('owner')
  }else{
    if(entry.has('guest')&&!S.newVisit){await login('guest');S.newVisit='1'}
    await ensureCustomer()
  }
  await render()
  if(!owner&&d.pending)showRequest()
}
start().catch(e=>$('main').textContent='载入失败，请刷新重试。'+e.message)
