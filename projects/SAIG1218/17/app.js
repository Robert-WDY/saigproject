const $=id=>document.getElementById(id), params=new URLSearchParams(location.search), admin=params.get('owner')==='1' && location.hostname==='127.0.0.1';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
let timer;
function toast(msg){$('toast').hidden=false;$('toast').textContent=msg;clearTimeout(timer);timer=setTimeout(()=>$('toast').hidden=true,3200)}
async function api(op,args={}){
 const res=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,...args})});
 const v=await res.json();if(!res.ok)throw Error(v.error);return v
}
window.addEventListener('unhandledrejection',e=>toast(e.reason.message));

const money=v=>'¥'+(v/100).toFixed(2);
let state,cart=[],mode='堂食',answer='',phase='menu',ticket,token,posting=false,tab='kitchen',changed=false;
function tokenForOrder(){
 if(!token)token=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')
 return token
}
function header(){return '<header><strong>陶仙居</strong>　鱼籽炸酱面 <small>'+(admin?'店主工作台':'扫码点单')+'</small></header>'}
function rows(lines){return lines.map(v=>'<p>'+esc(v.name)+' × '+v.q+' <b>'+money(v.price*v.q)+'</b></p>').join('')}
function receipt(t){return '<article class="ticket"><h2>取餐号 '+String(t.number).padStart(3,'0')+' · '+t.mode+'</h2>'+rows(t.lines)+'<hr><p>'+t.at+' <b>合计 '+money(t.total)+'</b></p></article>'}
function items(){return state.menu.flatMap((v,i)=>cart[i]?[{...v,q:cart[i]}]:[])}
function total(){return items().reduce((sum,v)=>sum+v.price*v.q,0)}
function qty(i,n){
 cart[i]=Math.max(0,Math.min(20,(cart[i]||0)+n));token=null;update()
}
function changeMode(m){mode=m;token=null;update()}
function update(){
 $('choices').innerHTML=['堂食','打包'].map(s=>`<button class="${mode===s?'on':''}" onclick="changeMode('${s}')">${s}</button>`).join('');
 $('list').innerHTML=state.menu.map((v,i)=>`<div class="dish"><section><strong>${esc(v.name)}</strong><small>${esc(v.note)}</small><em>${money(v.price)}</em></section>
 <div class="adjust">${v.sold?'<span>已售罄</span>':(cart[i]?`<button aria-label="减少${esc(v.name)}" onclick="qty(${i},-1)">−</button>${cart[i]}`:'')+`<button class="on" aria-label="加一份${esc(v.name)}" onclick="qty(${i},1)">＋</button>`}</div></div>`).join('');
 $('bar').innerHTML=`<strong>${items().reduce((a,v)=>a+v.q,0)} 份 · ${money(total())}</strong><button class="on" ${total()?'':'disabled'} onclick="review()">核对订单</button>`
}
function customer(){
 phase='menu';
 $('main').innerHTML=header()+`<div class="hero"><div>现点现做 · 示例菜单<h1>今天吃碗面</h1><div id="choices"></div></div><img src="mark.svg" alt=""></div>
 <article class="ask"><form id="ask"><input id="question" maxlength="120" placeholder="问菜单、口味、价格" aria-label="问菜单" required><button>问店员</button></form>
 <div class="chips">${['推荐不辣的面','15元以内','喝什么'].map(s=>`<button onclick="ask('${s}')">${s}</button>`).join('')}</div>
 <p id="answer">${esc(answer)}</p></article><h2>本店菜单</h2><article id="list"></article><footer id="bar"></footer>`;
 $('ask').onsubmit=e=>{e.preventDefault();ask($('question').value)};update()
}
async function ask(text){
 const ver=state.version,r=await api('ask',{text});
 if(ver===state.version&&phase==='menu')$('answer').textContent=answer=r.answer
}
function review(){
 phase='review';
 $('main').innerHTML=header()+`<h1>请核对 · ${mode}</h1><article>${rows(items())}<hr><p>合计 <b>${money(total())}</b></p></article><p>确认后送到后厨，现场结账。</p><div class="pair"><button onclick="customer()">返回修改</button><button class="on" id="post" onclick="send()">确认下单</button></div>`;scrollTo(0,0)
}
async function send(){
 if(posting)return;
 posting=true;$('post').disabled=true;
 try{
  const data=await api('order',{mode,version:state.version,items:state.menu.map((v,i)=>cart[i]||0),total:total(),token:tokenForOrder()});
  ticket=data.ticket;phase='done';mode='堂食';cart=[];token=null;answer='';
  $('main').innerHTML=header()+'<h1>已送到后厨</h1>'+receipt(ticket)+'<button class="on" onclick="customer()">再点一单</button>'
 }catch(e){toast(e.message);if($('post'))$('post').disabled=false}
 finally{posting=false;refresh()}
}
function owner(){
 $('main').innerHTML=header()+`<div class="desk"><aside><img src="/qr" alt="手机点单二维码"><h2>同一 Wi-Fi 扫码点餐</h2><a href="${state.link}" target="_blank">${state.link}</a></aside><div class="work">
 <div class="pair"><button class="${tab==='kitchen'?'on':''}" onclick="tab='kitchen';owner()">后厨收单</button><button class="${tab==='edit'?'on':''}" onclick="tab='edit';owner()">菜单管理</button></div>
 <section id="work"></section></div></div>`
 if(tab==='kitchen') kitchen();else editor()
}
function kitchen(){
 $('work').innerHTML='<h2>待出餐 · '+state.orders.filter(o=>!o.ready).length+'</h2>'+(state.orders.map(t=>receipt(t)+(t.ready?'<p>已出餐</p>':`<button class="on" onclick="ready(${t.number})">标记出餐 ${t.number}</button>`)).join('')||'<article>等候顾客下单…</article>')
}
async function ready(number){state=await api('ready',{number});kitchen()}
function editor(){
 $('work').innerHTML='<p>金额以元为单位。保存后立即更新，顾客需重新核对。</p>'+[...state.menu,{}].map((v,i)=>`<form class="dishform" id="f${i}">
 <input aria-label="菜名" name="title" required maxlength="18" placeholder="新增菜名" value="${esc(v.name||'')}">
 <input aria-label="口味" name="note" required maxlength="18" placeholder="口味" value="${esc(v.note||'')}">
 <input aria-label="价格" name="price" type="number" min=".01" max="999.99" step=".01" required value="${v.price?(v.price/100).toFixed(2):''}">
 <label><input type="checkbox" name="sold" ${v.sold?'checked':''}> 售罄</label>
 <button class="on">${v.name?'保存':'新增'}</button></form>`).join('')
 const version=state.version
 document.querySelectorAll('.dishform').forEach((f,id)=>f.onsubmit=async e=>{
  e.preventDefault();const values=new FormData(f);
  state=await api(id===state.menu.length?'add':'edit',{id,version,name:values.get('title'),price:Math.round(Number(values.get('price'))*100),sold:values.has('sold'),note:values.get('note')});
  owner();toast('已更新菜单')
 })
}
let polling=false
async function refresh(){
 if(polling||posting||admin&&tab==='edit'&&state)return;
 polling=true;
 try{
  const prev=state,n=await api(admin?'kitchen':'menu')
  if(posting||admin&&tab==='edit'||state!==prev)return
  state=n
  if(!prev)return admin?owner():customer()
  if(admin){
   if(tab==='kitchen'&&JSON.stringify(n.orders)!==JSON.stringify(prev.orders))kitchen()
  }else if(prev.version!==n.version){
   cart=[];token=null;answer='';
   if(phase!=='done'){customer();toast('菜单已更新，请重新选择并核对价格')}
  }
 }catch(e){toast('连接中断，正在重试')}
 finally{polling=false}
}
refresh();setInterval(refresh,900)


