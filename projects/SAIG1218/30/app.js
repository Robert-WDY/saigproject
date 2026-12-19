const $=id=>document.getElementById(id), params=new URLSearchParams(location.search), admin=params.get('owner')==='1' && location.hostname==='127.0.0.1';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
let timer;
function toast(msg){$('toast').hidden=false;$('toast').textContent=msg;clearTimeout(timer);timer=setTimeout(()=>$('toast').hidden=true,3200)}
async function api(op,args={}){
 const res=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,...args})});
 const v=await res.json();if(!res.ok)throw Error(v.error);return v
}
window.addEventListener('unhandledrejection',e=>toast(e.reason.message));

let chosen=Number(params.get('id')||1),shops,link,examples,lines,shop
const header='<header><img src="mark.svg" alt=""><strong>黎黄陂路市集</strong><small>'+(admin?'摊主工作台':'逛摊指南')+'</small></header>'
const seed=['我的店叫山雀小铺。','我卖手绣布包45元，山雀胸针18元，风景纸卡8元。','在黎黄陂路花坛旁，周日13:00到18:30出摊。']
function products(s){
 return '<div class="grid">'+s.items.map((v,i)=>`<div class="card"><div class="illustration c${i%4}"><span>${esc(v.name.slice(0,1))}</span><i>0${i+1}</i></div><p>${esc(v.name)}</p><strong>¥${v.price/100}</strong></div>`).join('')+'</div>'
}
function page(s,id,preview=false){
 return `<div class="store"><div class="banner"><div class="awning"></div><div class="intro"><small>市集小店　/　${preview?'预览':String(id).padStart(2,'0')}</small><h1>${esc(s.name)}</h1><div>⌖　${esc(s.place)}</div><div>◷　${esc(s.hours)}</div></div></div>
 <h2>摊上好物 <small>${s.items.length} 件</small></h2>${products(s)}
 ${preview?'':`<article><h2>问问摊主助手</h2><div class="chips">${['最便宜的是哪件','几点收摊','在哪里'].map(t=>`<button onclick="ask('${t}')">${t}</button>`).join('')}</div>
 <form id="query"><input required maxlength="140" placeholder="问价格、地点或时间…" aria-label="向店铺提问"><button class="on">提问</button></form><div id="answer" aria-live="polite"></div></article><details><summary>扫码分享这家店</summary><img alt="店铺二维码" src="/qr?id=${id}"></details>`}
 </div>`
}
async function ask(text){
 const id=chosen,r=await api('ask',{id,text});
 if(chosen===id && $('answer'))$('answer').textContent=r.answer
}
function events(){
 $('query').onsubmit=e=>{e.preventDefault();ask(e.target.querySelector('input').value)}
}
async function home(){
 const r=await api('list');shops=r.shops;examples=r.examples;link=r.link
 $('main').innerHTML=header+`<section class="welcome"><div><small>摊主工具　/　OFFLINE</small><h1>说三句话，开一家小店</h1><p>写下店名、商品与价格、摆摊地点和时间。</p><button class="on" onclick="edit()">＋ 新建店铺</button></div><img src="mark.svg" alt=""></section>
 <h2>已开张 <small>${shops.length} 家 · 前 5 家为虚构示例</small></h2><section class="shelf">${shops.map((v,i)=>`<button class="sample" onclick="openShop(${i+1})"><small>NO. ${String(i+1).padStart(2,'0')}　/　${v.items.length} 件</small><strong>${esc(v.name)}</strong><small>${esc(v.items.map(x=>x.name).join(' · '))}</small><em>查看店铺 ↗</em></button>`).join('')}</section>`
}
function edit(values=seed){
 $('main').innerHTML=header+`<button onclick="home()">← 全部店铺</button><div class="editor"><h1>三句话开店</h1><p>下方是可修改的示例，也可以用手机或电脑输入法语音听写。请仅填写可公开的事实。</p>
 <form id="edit">${['店铺叫什么？','卖什么，分别多少钱？','在哪摆摊，什么时候来？'].map((s,i)=>`<label>0${i+1}　${s}<textarea required rows="2" maxlength="150" id="line${i}">${esc(values[i])}</textarea></label>`).join('')}
 <small>用逗号分隔商品，写明元或块。仅支持同日时段，如周六10:00到18:00。</small>
 <button class="on">生成店铺预览</button></form></div>`
 $('edit').onsubmit=async e=>{
  e.preventDefault();lines=[0,1,2].map(i=>$('line'+i).value)
  const r=await api('preview',{lines});
  $('main').innerHTML=header+'<div class="preview"><div class="pair"><button onclick="edit(lines)">返回修改</button><button onclick="publish()" class="on">确认并上线</button></div>'+page(r.shop,0,true)+'</div>'
  scrollTo(0,0)
 }
}
async function publish(){const r=await api('publish',{lines});await openShop(r.id)}
async function openShop(id){
 const r=await api('view',{id});chosen=id;shop=r.shop;
 const url=link+'?id='+id
 $('main').innerHTML=header+(admin?`<div class="desk"><aside><button onclick="home()">← 全部店铺</button><h2>扫码逛店</h2><img alt="店铺二维码" src="/qr?id=${id}"><p>手机与电脑连接同一 Wi-Fi</p><a target="_blank" href="${url}">${url}</a></aside><section class="work">${page(shop,id)}</section></div>`:page(shop,id))
 events();scrollTo(0,0)
}
;(admin?home():openShop(chosen)).catch(e=>$('main').textContent=e.message)

