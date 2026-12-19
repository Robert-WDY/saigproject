'use strict'
const table = Number(new URLSearchParams(location.search).get('table'))
let seat = Number.isInteger(table)&&table>0&&table<100?table:0
const cart = new Map()
const dish = id=>menu.find(d=>d.id===id)
let menu=[], category='全部', mode='堂食', view='', note='', question='', seenMenu='', fetching=false
let pending=null, lastToken='', busy=false
const storagePrefix=apiBase==='/api/'?'':'saig17:'
let cartKey='saig17:cart:'+seat
let restored=false
try {
  pending=JSON.parse(localStorage.getItem(storagePrefix+'unsent')||'null')
  lastToken=localStorage.getItem(storagePrefix+'lastOrder')||''
  document.body.classList.toggle('big',localStorage.getItem(storagePrefix+'large')==='yes')
} catch {}
if(new URLSearchParams(location.search).get('large')==='1')document.body.classList.add('big')
function save(k,v){try {localStorage.setItem(storagePrefix+k,v)} catch {}}
const receiptPrefix=storagePrefix+'receipt:'
const validToken=t=>typeof t==='string'&&/^[a-f0-9]{32}$/.test(t)
const sessionReceipts=new Map()
let ticketToken='',historyPage=0
function remember(token,created){
  if(!validToken(token))return
  sessionReceipts.set(token,created)
  try{
    const key=receiptPrefix+token
    if(created||localStorage.getItem(key)===null)localStorage.setItem(key,String(created))
  }catch{}
}
remember(lastToken,0)
function myTokens(){
  const all=new Map(sessionReceipts)
  try{
    for(let i=0;i<localStorage.length;i++){
      const key=localStorage.key(i)
      if(!key?.startsWith(receiptPrefix))continue
      const token=key.slice(receiptPrefix.length)
      if(validToken(token))all.set(token,Number(localStorage.getItem(key))||0)
    }
  }catch{}
  return [...all].sort((a,b)=>b[1]-a[1]).map(([token])=>token)
}
async function myOrders(page=0){
  view='history'
  const tokens=myTokens()
  historyPage=page
  const chunk=tokens.slice(page*10,page*10+10)
  openSheet('我的订单','<p class="historyHint">仅显示当前浏览器在此入口保留的订单。点开可看明细。</p>'+
    '<div id="records" aria-live="polite">正在查询…</div>')
  const box=$('records')
  if(!chunk.length){box.innerHTML='<div class="empty">还没有订单，先去选一碗面吧。</div>';return}
  try{
    const orders=await readOrders('track',{tokens:chunk})
    if(!box.isConnected||view!=='history')return
    box.innerHTML=(orders.map((t,i)=>historyCard(t,i)).join('')||'<p>这一页没有可用的订单记录。</p>')+
      '<div class="pageNav">'+(page?'<button id="newer">上一页</button>':'')+
      '<button id="reloadOrders">刷新进度</button>'+(tokens.length>(page+1)*10?'<button id="older">下一页</button>':'')+'</div>'
    box.onclick=e=>{
      if(e.target.id==='newer')myOrders(page-1)
      if(e.target.id==='older')myOrders(page+1)
      if(e.target.id==='reloadOrders')myOrders(page)
      if(e.target.dataset.receipt!==undefined){
        const t=orders[Number(e.target.dataset.receipt)]
        ticketToken=chunk[t.slot]
        showTicket(t)
        track()
      }
    }
  }catch(e){
    box.innerHTML='<p class="warn">'+esc(e.message)+'</p><button class="wide" id="tryOrders">重新加载</button>'
    box.querySelector('button').onclick=()=>myOrders(page)
  }
}
$('myOrders').onclick=()=>myOrders()
function saveCart(){
  if(!restored)return
  try{
    if(!cart.size)return sessionStorage.removeItem(cartKey)
    const lines=Array.from(cart,([id,qty])=>({id,qty,ver:dish(id).ver}))
    sessionStorage.setItem(cartKey,JSON.stringify({lines,mode,note,at:Date.now()}))
  }catch{}
}
function restoreCart(){
  restored=true
  try{
    const draft=JSON.parse(sessionStorage.getItem(cartKey)||'null')
    if(!draft||Date.now()-draft.at>30*60*1000||!Array.isArray(draft.lines))return
    let changed=false
    for(const {id,qty,ver} of draft.lines){
      const d=dish(id)
      if(!d||d.sold||!Number.isInteger(qty)||qty<1||qty>20){changed=true;continue}
      cart.set(id,qty)
      if(d.ver!==ver)changed=true
    }
    note=String(draft.note||'').slice(0,60)
    setMode(draft.mode==='打包'?'打包':'堂食')
    if(changed)$('notice').textContent='菜单有变化，请重新核对价格和数量。'
  }catch{}
}
function zoom(){
  const big=document.body.classList.contains('big')
  $('zoom').textContent=big?'标准版':'大字版'
  $('zoom').setAttribute('aria-pressed',big)
}
zoom()
$('zoom').onclick=()=>{
  document.body.classList.toggle('big')
  save('large',document.body.classList.contains('big')?'yes':'no')
  zoom()
  category='全部'
  render()
}
document.querySelector('.bag').innerHTML=logo
function setMode(m){
  mode=m
  for(const b of document.querySelectorAll('[data-mode]')){
    b.setAttribute('aria-pressed',b.dataset.mode===mode)
    b.onclick=()=>setMode(b.dataset.mode)
  }
  $('where').textContent=label({mode,seat:mode==='堂食'?seat:0})+' · 到店付款'
  $('chooseSeat').hidden=mode!=='堂食'
  $('chooseSeat').textContent=seat?'桌'+seat+' · 换桌 ›':'选择桌号 ›'
  update()
}
function selectSeat(fromReview=false){
  view='seats'
  openSheet('选择桌号','<p>请按桌上标注的号码选择，或输入 1 至 99。</p>'+
    '<div class="seatGrid">'+Array.from({length:12},(_,i)=>'<button data-seat="'+(i+1)+'" aria-pressed="'+(seat===i+1)+'">桌'+(i+1)+'</button>').join('')+'</div>'+
    '<form id="seatForm"><label for="seatInput">桌号</label><div class="seatField"><input id="seatInput" type="text" inputmode="numeric" placeholder="输入桌号" value="'+(seat||'')+'"><button class="dark">确认桌号</button></div><p id="seatError" role="alert"></p></form>'+
    (fromReview?'<button class="wide" id="seatBack">返回核对</button>':''))
  function choose(value){
    if(!/^0?[1-9]$|^[1-9][0-9]$/.test(value)){
      $('seatError').textContent='请输入 1 至 99 的整数桌号'
      $('seatInput').focus()
      return
    }
    const n=Number(value)
    if(n!==seat){
      try{sessionStorage.removeItem(cartKey)}catch{}
      seat=n
      cartKey='saig17:cart:'+seat
      const url=new URL(location.href)
      url.searchParams.set('table',seat)
      window.history.replaceState(null,'',url)
    }
    setMode('堂食')
    if(fromReview)review()
    else $('sheet').close()
  }
  document.querySelector('.seatGrid').onclick=e=>{if(e.target.dataset.seat)choose(e.target.dataset.seat)}
  $('seatForm').onsubmit=e=>{e.preventDefault();choose($('seatInput').value.trim())}
  if(fromReview)$('seatBack').onclick=()=>review()
}
$('chooseSeat').onclick=()=>selectSeat()
function update(){
  saveCart()
  let count=0,total=0
  for(const [id,qty] of cart){count+=qty;total+=dish(id).price*qty}
  $('total').textContent=money(total)
  $('count').textContent=count?mode+' · 已选 '+count+' 份':'还没选菜'
  $('review').disabled=!count||!!pending
  $('review').textContent=count?'核对订单 ›':'请先选菜'
  $('last').hidden=!pending
  $('last').textContent='有订单待确认，点此核实 ›'
  return total
}
function control(d){
  const q=cart.get(d.id)||0, name=esc(d.name)
  if(d.sold)return '<span class="sold">已售罄</span>'
  return '<div class="stepper">'+(q?'<button aria-label="减少'+name+'" data-id="'+d.id+'" data-change="-1">−</button><b>'+q+'</b>':'')+
    '<button aria-label="添加'+name+'" data-id="'+d.id+'" data-change="1" '+(q===20?'disabled':'')+'>'+(!q&&document.body.classList.contains('big')?'加一份':'+')+'</button></div>'
}
function cards(ds){
  return ds.map(d=>'<article class="food '+(d.sold?'out':'')+'">'+(document.body.classList.contains('big')?'':'<img alt="" width="128" height="128" loading="lazy" decoding="async" style="height:auto;aspect-ratio:1" src="'+artUrl(d)+'">')+'<div class="info"><h3>'+esc(d.name)+'</h3>'+(d.flavor||d.detail?'<p>'+[d.flavor,d.detail].filter(Boolean).map(esc).join(' · ')+'</p>':'')+'<div class="flex"><strong class="price">'+money(d.price)+'</strong>'+control(d)+'</div></div></article>').join('')
}
function render(){
  const active=['全部',...new Set(menu.map(d=>d.category))]
  if(!active.includes(category))category='全部'
  $('tabs').innerHTML=active.map(c=>'<button aria-pressed="'+(c===category)+'" data-tab="'+esc(c)+'">'+esc(c)+'</button>').join('')
  $('menu').innerHTML=cards(menu.filter(d=>document.body.classList.contains('big')||category==='全部'||category===d.category))||'<p>这里暂时没有菜品</p>'
  update()
}
$('tabs').onclick=e=>{
  if(e.target.dataset.tab){category=e.target.dataset.tab;render()}
}
document.addEventListener('click',e=>{
  let b=e.target.closest('[data-change]')
  if(!b)return
  if(pending)return toast('请先核实上笔订单')
  const id=Number(b.dataset.id),qty=(cart.get(id)||0)+Number(b.dataset.change)
  if(qty>20||!dish(id)||dish(id).sold)return
  if(qty>0)cart.set(id,qty)
  else cart.delete(id)
  const focus=b.getAttribute('aria-label')
  render()
  if(view==='review'){
    if(!cart.size)$('sheet').close()
    else review()
  }else if(view==='ask')answer()
  const area=view?$('body'):$('menu')
  Array.from(area.querySelectorAll('[data-change]')).find(x=>x.getAttribute('aria-label')===focus)?.focus({preventScroll:true})
})
function recommend(raw){
  const q=raw.replace(/\s/g,'').replace(/块钱?/g,'元').replace(/[一二两三四五六七八九十]+(?=元|以内)/g,s=>{
    const digit=c=>c==='两'?2:'零一二三四五六七八九'.indexOf(c)
    if(!s.includes('十'))return s.length===1?digit(s):s
    const [a,b]=s.split('十')
    return (a?digit(a):1)*10+(b?digit(b):0)
  })
  const restrictions=q.replace(/不能吃辣|不吃辣|不要辣|不能辣|不辣|无辣|别辣/g,'')
  if(/过敏|忌口|无麸质|清真|素食|吃素|纯素|能不能吃|孕妇|降糖|治病|不要|不加|不想|不爱|不吃|不能|不含|不放|不带|别放|去掉|免葱|无糖|无肉|少油|除.+以外|不喜欢/.test(restrictions))
    return ['菜单只列部分配料，无法判断是否适合您。请先向店员确认。',[]]
  let ds=menu.filter(d=>!d.sold)
  const named=menu.find(d=>q.includes(d.name))
  if(named&&named.sold)return [named.name+'已售罄。可以看看其他在售菜品。',[]]
  if(named)ds=[named]
  const budget=q.match(/(\d+(?:\.\d{1,2})?)元?以内|不超过(\d+(?:\.\d{1,2})?)|预算(\d+(?:\.\d{1,2})?)|(\d+(?:\.\d{1,2})?)元/)
  if(budget){
    const limit=Math.round(Number(budget.slice(1).find(Boolean))*100)
    ds=ds.filter(d=>d.price<=limit)
  }
  const mild=/不能吃辣|不吃辣|不辣|别辣|不要辣|不能辣|无辣|清淡/.test(q)
  const spicy=!mild&&/辣/.test(q)
  if(mild)ds=ds.filter(d=>!(d.name+d.flavor+d.detail).includes('辣'))
  if(spicy)ds=ds.filter(d=>(d.name+d.flavor+d.detail).includes('辣'))
  const cat=menu.map(d=>d.category).sort((a,b)=>b.length-a.length).find(c=>q.includes(c))||
    (/喝|饮品|饮料/.test(q)?'饮品':/小菜|配菜/.test(q)?'小菜':/面/.test(q)?'面食':/主食/.test(q)?'主食':'')
  if(!named&&cat)ds=ds.filter(d=>d.category===cat||cat==='主食'&&d.category==='面食')
  const key=['鱼籽','炸酱','牛肉','番茄','鸡蛋','葱油','黄瓜','梅汤'].find(s=>q.includes(s))
  if(!named&&key)ds=ds.filter(d=>(d.name+d.detail).includes(key))
  if(!named&&!budget&&!mild&&!spicy&&!cat&&!key&&!/菜单|吃什么|多少钱|有哪些|吃点啥|随便/.test(q))
    return ['我可以查菜名、价格、预算和辣度。试试问“15 元以内有什么面？”',[]]
  if(!ds.length)return ['在售菜单里没有符合条件的菜品，可以换个条件试试。',[]]
  if(/便宜|实惠/.test(q)||budget)ds.sort((a,b)=>a.price-b.price)
  else if(mild)ds.sort((a,b)=>Number(b.flavor==='清淡')-Number(a.flavor==='清淡'))
  if(/推荐|招牌|随便/.test(q))ds=ds.slice(0,2)
  const text=(mild?'这些菜的菜单描述没标辣，辣度请向店员确认。':'')+ds.map(d=>[d.name,d.flavor,money(d.price).slice(1)+'元'].filter(Boolean).join('，')).join('。')+'。'
  return [text,ds]
}
function answer(){
  let [text,ds]=recommend(question)
  $('reply').textContent=text
  $('matches').innerHTML=cards(ds)
  $('read').disabled=!('speechSynthesis'in window&&'SpeechSynthesisUtterance'in window)
  $('read').textContent=$('read').disabled?'设备暂不支持朗读':'听推荐'
  $('toCart').textContent=cart.size?'核对订单 · '+money(update()):'返回菜单'
}
$('ask').onclick=()=>{
  view='ask'
  question='推荐面食'
  openSheet('点单小助手','<form id="query"><input maxlength="60" aria-label="问菜单" placeholder="比如，15 元以内有什么面？" id="q"><button class="dark">问问</button></form>'+
    '<div class="chips">'+['15元以内的面','不吃辣','想吃辣','喝什么','小菜'].map(q=>'<button>'+q+'</button>').join('')+'</div>'+
    '<div class="answer"><div id="reply" aria-live="polite"></div><button id="read">听推荐</button></div><div id="matches"></div><button id="toCart" class="primary wide"></button>')
  $('query').onsubmit=e=>{e.preventDefault();question=$('q').value||'推荐面食';answer()}
  document.querySelector('.chips').onclick=e=>{if(e.target.tagName==='BUTTON'){question=$('q').value=e.target.textContent;answer()}}
  $('read').onclick=()=>{
    speechSynthesis.cancel()
    let speech=new SpeechSynthesisUtterance($('reply').textContent)
    speech.lang='zh-CN';speech.rate=.92
    speech.onerror=()=>toast('朗读不可用，请看文字推荐')
    speechSynthesis.speak(speech)
  }
  $('toCart').onclick=()=>cart.size?review():$('sheet').close()
  answer()
}
$('sheet').onclose=()=>{view='';window.speechSynthesis?.cancel()}
function review(msg=''){
  view='review'
  window.speechSynthesis?.cancel()
  const total=update()
  const needsSeat=mode==='堂食'&&!seat
  openSheet('核对订单','<div class="ticketTitle flex"><b>'+esc($('where').textContent)+'</b>'+
    (mode==='堂食'?'<button id="changeSeat">'+(seat?'换桌':'选择桌号')+'</button>':'')+'</div>'+
    (msg?'<p class="warn" role="alert">'+esc(msg)+'</p>':'')+
    Array.from(cart,([id,n])=>'<div class="line"><b>'+esc(dish(id).name)+'<small>'+money(dish(id).price)+' / 份</small></b>'+control(dish(id))+'<strong>'+money(dish(id).price*n)+'</strong></div>').join('')+
    '<label>口味备注（选填）<input id="note" maxlength="60" placeholder="例如，少葱、酱另放"></label><div class="flex due">合计 <strong>'+money(total)+'</strong></div>'+
    '<button class="primary wide" id="send" '+(!total?'disabled':'')+'>'+(needsSeat?'先选择桌号':'确认下单 · '+money(total))+'</button><button class="wide" id="back">返回菜单</button>')
  if($('changeSeat'))$('changeSeat').onclick=()=>selectSeat(true)
  $('note').value=note
  $('note').oninput=e=>{note=e.target.value;saveCart()}
  $('back').onclick=()=>$('sheet').close()
  $('send').onclick=()=>{
    if(needsSeat)return selectSeat(true)
    if(!navigator.onLine)return toast('网络已断开，请联网后提交。选菜已保留。')
    const token=Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('')
    const items=Array.from(cart,([id,qty])=>({id,qty,price:dish(id).price,ver:dish(id).ver}))
    pending={token,mode,seat:mode==='堂食'?seat:0,note,items,total}
    save('unsent',JSON.stringify(pending))
    send()
  }
}
$('review').onclick=()=>review()
async function send(){
  if(busy||!pending)return
  busy=true
  view='sending'
  openSheet('正在提交','请稍候，正在向后厨发单…')
  update()
  try{
    let ticket
    try{ticket=await api('order',pending)}
    catch(err){
      if(!navigator.onLine||err.status&&err.status<500)throw err
      // Exact same token and contents if the response was lost after committing.
      await new Promise(resolve=>setTimeout(resolve,450))
      ticket=await api('order',pending)
    }
    lastToken=pending.token;save('lastOrder',lastToken)
    remember(lastToken,ticket.created)
    ticketToken=lastToken
    historyPage=0
    pending=null;save('unsent','')
    cart.clear();note=''
    render()
    showTicket(ticket)
  }catch(e){
    if(e.status&&e.status<500){
      pending=null;save('unsent','')
      view=''
      await sync()
      if(cart.size)review(e.message)
      else { $('sheet').close();toast(e.message) }
    }else{
      view='uncertain'
      openSheet('等待核实','<p>连接中断，订单可能已经送达。请重试原单，系统会自动去重。</p><button id="retry" class="primary wide">重试原单</button>')
      $('retry').onclick=send
    }
  }finally{busy=false;update()}
}
function showTicket(t){
  view='ticket'
  openSheet('已下单','<section class="receipt"><small>取餐号</small><h1>'+number(t)+'</h1><b>'+states[t.state]+'</b><p>'+label(t)+' · '+new Date(t.created).toLocaleDateString('zh-CN')+' '+timeOf(t)+'</p></section>'+lines(t)+
    (t.note?'<p>备注　'+esc(t.note)+'</p>':'')+'<div class="flex due">到店付款<strong>'+money(t.total)+'</strong></div><button class="dark wide" id="again">返回菜单</button><button class="wide" id="allReceipts">查看我的订单</button>')
  $('allReceipts').onclick=()=>myOrders(historyPage)
  $('again').onclick=()=>$('sheet').close()
  $('body').dataset.state=t.state
}
async function track(){
  const token=ticketToken
  try{
    const t=await api('track',{token})
    if(view==='ticket'&&token===ticketToken&&Number($('body').dataset.state)<t.state)showTicket(t)
  } catch(e){
    if(e.status===404&&view==='ticket'&&token===ticketToken){toast(e.message);ticketToken=''}
  }
}
$('last').onclick=()=>pending&&send()
function applyMenu(packet){
    const next=unpackMenu(packet)
    if(!next)return
    if($('notice').dataset.offline){$('notice').textContent='';delete $('notice').dataset.offline}
    const key=JSON.stringify(next)
    if(key!==seenMenu){
      let changes=[]
      for(const [id] of cart){
        let a=dish(id),b=next.find(x=>x.id===id)
        if(!b||b.sold){changes.push(a.name+(b?'已售罄':'已下架')+'，已移除');cart.delete(id)}
        else if(a.ver!==b.ver)changes.push(a.name===b.name&&a.price!==b.price?
          a.name+'从 '+money(a.price)+' 改为 '+money(b.price):a.name+'已更新为 '+b.name+' '+money(b.price))
      }
      menu=next;seenMenu=key
      const msg=changes.join('。')
      $('notice').textContent=msg
      if(!restored)restoreCart()
      render()
      if(view==='review'&&msg){
        const editing=document.activeElement===$('note')
        const pos=$('note')?.selectionStart
        review(msg)
        if(editing){$('note').focus();$('note').setSelectionRange(pos,pos)}
      }
      if(view==='ask')answer()
    }
}
async function sync(){
  if(fetching)return
  fetching=true
  try{
    applyMenu(await api('menu'))
  }catch(e){$('notice').textContent=e.message;$('notice').dataset.offline='1'}
  finally {fetching=false}
}
setMode(mode)
const initial=$('initialMenu')
if(initial)applyMenu(JSON.parse(initial.content.textContent))
watchMenu(applyMenu,sync,!!initial)
let tracking=false
async function updateTicket(){
  if(view!=='ticket'||!ticketToken||$('body').dataset.state==='2'||document.hidden||tracking||!navigator.onLine)return
  tracking=true
  try{await track()}finally{tracking=false}
}
setInterval(updateTicket,1000)
window.addEventListener('online',updateTicket)
