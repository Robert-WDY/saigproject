'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const ic=(name,size=20)=>`<svg width="${size}" height="${size}" aria-hidden="true"><use href="icons.svg#${name}"/></svg>`;
const cash=n=>(n/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const dm=d=>d.slice(5).replace('-','/'),cn=d=>Number(d.slice(5,7))+'月'+Number(d.slice(8))+'日',wd=d=>'周'+'日一二三四五六'[weekday(d)];
let today=dateString(),day=today,page=0,week=false,filter='all',sample=demo(today),account=null,rows=sample,sky='小雨',toastId;
const dialog=$('#dialog');
const labels=['记账台','营业报表','明日备料'];
const weatherReason={'晴天':'天气晴好，预计到店客流增加','多云':'预计到店客流平稳','阴天':'天色阴沉，预计到店客流略减','小雨':'小雨可能减少到店客流','大雨':'大雨使出行不便，预计到店客流减少','下雪':'路面湿滑，预计到店客流减少'};
const iconNames=['NotebookPen','ChartNoAxesCombined','CookingPot'];
const btn=(action,text,cls='',title='')=>`<button type="button" data-act="${action}" class="${cls}" ${title?'aria-label="'+title+'" title="'+title+'"':''}>${text}</button>`;
function notice(text){$('#toast').textContent=text;clearTimeout(toastId);toastId=setTimeout(()=>$('#toast').textContent='',3000)}
function modal(title,body){
 dialog.innerHTML=`<div class="head"><h2>${title}</h2>${btn('close',ic('X'),'circle','关闭')}</div>${body}<p role="alert" id="error"></p>`;
 if(!dialog.open)dialog.showModal()
}
function error(s){if($('#error'))$('#error').textContent=s;else notice(s)}
function dates(){
 return `<div class="dates">${btn('prev',ic('ChevronLeft',17),'','上一期')}<label>${ic('CalendarDays',17)}${week&&page===1?dm(monday())+' – '+dm(shift(monday(),6)):cn(day)+' '+wd(day)}<input type="date" id="date" aria-label="选择日期" value="${day}" max="${today}"></label>${btn('next',ic('ChevronRight',17),'','下一期')}</div>${day!==today?btn('today','今天','link'):''}`
}
const monday=()=>shift(day,-(weekday(day)+6)%7);
function render(){
 $('#side').innerHTML=`<div class="brand"><span>${ic('Soup',29)}</span>陶仙居</div>
 <div class="cap">小店账本</div><nav>${labels.map((x,i)=>btn('nav'+i,ic(iconNames[i])+x,i===page?'active':'')).join('')}</nav>
 <div class="foot">${btn('help',ic('CircleHelp',18)+'使用说明','help')}
 <div class="tip">${ic('ShieldCheck',17)} 本机离线识别</div>
 ${btn('account',`<span class="avatar">${ic(account?'LockKeyhole':'Store')}</span><span>${account?esc(account.name):'演示店铺'}<small>${account?'锁账或切换账户':'进入店主账户'}</small></span>${ic('ChevronRight',16)}`,'profile')}</div>`;
 let list=rows.filter(r=>r.date===day);
 $('#main').innerHTML=`<header><div><h1>${labels[page]}</h1>${account?btn('account',ic('LockKeyhole',14)+' 店主账本','tag'):btn('account','演示账本 · 30 天模拟','tag')}</div><div>${page===2?`<span class="muted">${cn(shift(today,1))} ${wd(shift(today,1))}</span>`:dates()}${btn('account',ic('UserRound'),'circle mobile','店主账户')}${btn('help',ic('CircleHelp'),'circle mobile','使用说明')}</div></header>`+
 (page===0?dashboard(list):page===1?report():prepare());
 if($('#date')){
  $('#date').onchange=e=>{if(e.target.value&&e.target.value<=today&&e.target.value>='2000-01-01')day=e.target.value;render()};
  $('[data-act=next]').disabled=day===today||(week&&page===1&&shift(monday(),6)>=today)
 }
}
function metrics(list){
 let t=totals(list);
 return `<section class="metrics panel">${[['销售收入','HandCoins',t.sale],['进货支出','ShoppingBasket',t.buy],['收支差额','Wallet',t.net],['售出面食','Soup',t.bowls]].map(([s,i,n],k)=>`<div><div class="sub">${ic(i,18)}${s}</div><strong>${k===3?Number(n.toFixed(2))+'<small> 碗</small>':'<em>¥</em>'+cash(n)}</strong></div>`).join('')}</section>`
}
function dashboard(list){
 const p=prep(rows,today,sky);
 return `<section class="pair"><div class="hero"><div class="copy"><div class="over">${ic('AudioLines',18)} 语音记账</div><h2>说一句，记一笔</h2><p>试试说“卖了三十碗炸酱面”</p>
 <div class="actions">${btn('mic',ic('Mic')+'开始说话','primary')}${btn('type',ic('PencilLine',17)+'文字录入','ghost')}</div></div></div>
 <div class="preview panel"><div class="head"><h3>明日备料</h3><span class="weather">${ic(weather[sky][1],17)} ${sky} · ${account?'手选':'模拟'}</span></div>
 ${p.days?`<div class="big">${p.count}<small> 碗</small></div><p>日均 ${p.base.toFixed(1)} 碗，${effect(p.factor)} </p>`:'<p>录入面食销量后生成备料建议</p>'}
 ${btn('nav2','查看备料清单'+ic('ArrowRight',17),'link')}</div></section>
 ${metrics(list)}
 <section class="panel ledger"><div class="head"><h3>${day===today?'今日':cn(day)}流水 <small>${list.length} 笔</small></h3>
 <div class="switch">${[['all','全部'],['sale','销售'],['buy','进货']].map(([k,v])=>btn('filter'+k,v,filter===k?'on':'')).join('')}</div></div>
 <div class="row th"><span>时间</span><span>品名</span><span>类型</span><span>数量</span><span>金额（元）</span><span></span></div>
 ${list.filter(r=>filter==='all'||r.kind===filter).map(r=>`<button class="row" data-act="edit:${r.id}"><span>${r.time}</span><b>${esc(r.name)}</b><span><i class="${r.kind}">${r.kind==='sale'?'销售':'进货'}</i></span><span>${r.qty} ${esc(r.unit)}</span><strong class="${r.kind}">${r.kind==='sale'?'+':'−'}${cash(r.cents)}</strong>${ic('ChevronRight',16)}</button>`).join('')||'<p class="empty">暂无相应流水</p>'}</section>`
}
function report(){
 let start=week?monday():day,dates=Array.from({length:week?7:1},(_,i)=>shift(start,i));
 let a=rows.filter(r=>dates.includes(r.date)),t=totals(a),days=dates.map(d=>({...totals(a.filter(r=>r.date===d)),d}));
 let max=Math.max(1,...days.flatMap(o=>[o.sale,o.buy]));
 let group=new Map();
 for(const r of a){let k=[r.kind,r.name,r.unit].join('/');if(!group.has(k))group.set(k,{...r,qty:0,cents:0});let g=group.get(k);g.qty+=r.qty;g.cents+=r.cents}
 return `<div class="head tools"><div class="switch">${btn('daily','日报',!week?'on':'')}${btn('weekly','周报',week?'on':'')}</div><span class="muted">${week?'周一至周日':'当日汇总'} · ${a.length} 笔</span></div>
 ${metrics(a)}
 <section class="panel block"><div class="head"><h3>${week?'每日收支':'收支构成'}</h3><div class="legend"><i></i> 销售 <i></i> 进货</div></div>
 ${week?`<div class="chart">${days.map(o=>`<div><small>${o.d>today?'待营业':o.sale?'¥'+cash(o.sale).replace('.00',''):'—'}</small><div class="bars"><b style="height:${o.sale/max*100}%"></b><b style="height:${o.buy/max*100}%"></b></div>${wd(o.d)}<small>${dm(o.d)}</small></div>`).join('')}</div>`:
 `<div class="track"><b style="width:${100*t.sale/(t.sale+t.buy||1)}%"></b></div><div class="head"><b>销售 ¥${cash(t.sale)}</b><b>进货 ¥${cash(t.buy)}</b></div>`}
 <p class="note">收支差额 = 销售收入 − 进货支出。未扣除人工、租金等费用，不能视为净利润。</p></section>
 <section class="panel block"><h3>${week?'按日核对':'按品名核对'}</h3>
 <div class="tablewrap"><table><thead><tr>${(week?['日期','销售（元）','进货（元）','差额（元）','面食（碗）']:['品名','类型','数量','金额（元）']).map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>
 ${week?days.map(o=>`<tr><td>${o.d>today?dm(o.d):btn('goto'+o.d,dm(o.d),'link')}</td>${o.d>today?'<td colspan="4">待营业</td>':`<td>${cash(o.sale)}</td><td>${cash(o.buy)}</td><td>${cash(o.net)}</td><td>${+o.bowls.toFixed(2)}</td>`}</tr>`).join(''):[...group.values()].map(r=>`<tr><td>${esc(r.name)}</td><td><i class="${r.kind}">${r.kind==='sale'?'销售':'进货'}</i></td><td>${+r.qty.toFixed(2)} ${esc(r.unit)}</td><td>${cash(r.cents)}</td></tr>`).join('')||'<tr><td>暂无流水</td></tr>'}
 </tbody></table></div></section>`
}
function effect(f){return f===1?'按日均备料':`天气${f>1?'上调':'下调'} ${Math.round(Math.abs(f-1)*100)}%`}
function prepare(){
 let p=prep(rows,today,sky);
 return `<section class="panel block"><div class="head"><h3>明天天气</h3><span class="muted">${account?'参考当地预报手动选择':'模拟天气 · 可手动调整'}</span></div>
 <div class="skies">${Object.entries(weather).map(([k,[f,i]])=>btn('sky'+k,ic(i,19)+k,k===sky?'selected':'')).join('')}</div></section>
 ${p.days?`<section class="forecast"><div><span>建议准备</span><div class="big">${p.count}<small> 碗面</small></div></div><div><h3>${weatherReason[sky]}，${effect(p.factor)}</h3><p>${dm(shift(today,-6))} – ${dm(today)} 有 ${p.days} 天卖面，共 ${+p.sum.toFixed(2)} 碗，日均 ${p.base.toFixed(1)} 碗。</p><p>${+p.sum.toFixed(2)} ÷ ${p.days} × ${p.factor.toFixed(2)}，向上取整得 ${p.count} 碗。</p></div></section>
 <section class="twocol"><div class="panel block"><h3>食材用量</h3>${p.materials.map(([name,n,detail,i])=>`<div class="ingredient"><span>${ic(i)}</span><div>${name}<small>${detail}</small></div><b>${n.toFixed(1)} 公斤</b></div>`).join('')}<p class="note">按 0.1 公斤向上取整。请先扣除可用库存，再决定采购量。</p></div>
 <div class="panel block"><h3>面食分配</h3>${p.plan.map(o=>`<div class="head dist"><span>${esc(o.name)}</span><b>${o.qty} 碗</b></div><div class="track thin"><b style="width:${100*o.n/p.sum}%"></b></div><small>近 7 天售出 ${+o.n.toFixed(2)} 碗，占 ${(o.n/p.sum*100).toFixed(1)}%</small>`).join('')}
 <p class="note">按销量占比分配整碗，余数大的优先补齐。天气系数与配方为经验假设，未计入节假日或预订。</p></div></section>`:'<section class="panel empty">近 7 天没有面食销售记录，暂时无法估算。<br>请先在记账台记录销量。</section>'}`
}

const enc=new TextEncoder(),random=n=>crypto.getRandomValues(new Uint8Array(n));
const b64=x=>{let text='',bytes=new Uint8Array(x);for(let i=0;i<bytes.length;i+=8192)text+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(text)};
const un64=x=>Uint8Array.from(atob(x),c=>c.charCodeAt(0));
async function derive(password,salt){
 const master=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},master,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
async function persist(a,data,w){
 if(!a){sample=data;return}
 const iv=random(12);
 const bytes=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(a.id)},a.key,enc.encode(JSON.stringify({rows:data,sky:w})));
 const blob=JSON.stringify({salt:b64(a.salt),iv:b64(iv),data:b64(bytes)});
 await navigator.locks.request(a.id,()=>{
   if(localStorage.getItem(a.id)!==a.last)throw Error('另一个页面已更改此账户，请重新解锁。');
   localStorage.setItem(a.id,blob);a.last=blob
 })
}
function switchBook(a,data,w){
 stopAudio();account=a;rows=data;sky=w;day=today=dateString();filter='all';page=0;week=false;dialog.close();dialog.innerHTML='';render();window.scrollTo(0,0)
}
function auth(create=false){
 if(account){
  modal('店主账户',`<p>${esc(account.name)} 的账本已在当前浏览器加密保存。关闭页面或手动锁账后，须用口令重新打开。</p>${btn('lock',ic('LockKeyhole')+'锁账并回到演示','primary full')}`);return
 }
 modal(create?'创建店主账户':'打开店主账本',`<p>演示账本仅有模拟数据，刷新即重置。真实流水请记在自己的账户。</p>
 <label>店主账户名<input id="username" maxlength="32" placeholder="输入本机账户名" autocomplete="off"></label>
 <label>账本口令<input type="password" id="password" placeholder="至少 8 位" maxlength="128" autocomplete="off"></label>
 ${create?'<label>再次输入口令<input id="again" type="password" autocomplete="off"></label>':''}
 <p class="note">仅保存在本机此浏览器，清除网站数据或忘记口令将无法恢复。请勿使用无痕模式。</p>
 ${btn(create?'create':'login',create?'创建空白账本':'解锁账本','primary full')}
 ${btn(create?'account':'register',create?'已有账户，返回解锁':'首次使用，创建店主账户','link full')}`)
}
async function login(create){
 let name=$('#username').value.trim(),password=$('#password').value;
 if(!name||password.trim().length<8)return error('请填写账户名和至少 8 位口令');
 if(create&&$('#again').value!==password)return error('两次口令不一致');
 let id='tao18.'+b64(await crypto.subtle.digest('SHA-256',enc.encode(name)));
 const last=localStorage.getItem(id);
 if(create&&last)return error('账户名已存在');
 if(!create&&!last)return error('当前浏览器中找不到此账户');
 const obj=last?JSON.parse(last):null,salt=obj?un64(obj.salt):random(16);
 const a={id,name,salt,key:await derive(password,salt),last};
 let book={rows:[],sky:'多云'};
 if(create)await persist(a,[],'多云');
 else try{
  book=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:un64(obj.iv),additionalData:enc.encode(id)},a.key,un64(obj.data))))
 }catch{return error('口令不正确或本地账本已损坏')}
 switchBook(a,book.rows,book.sky)
}
let editing=null;
function entry(text='',parsed=null,old=null){
 editing=old;
 const data=parsed||parseSpeech(text);
 const draft=data.length?data:[{kind:'sale',name:'',qty:'',unit:'碗',cents:0}];
 modal(old?'修改流水':data.length?'核对入账':'记一笔',`
 <div class="head muted"><span>${day} · ${account?'店主账本':'演示账本（刷新重置）'}</span>${!old?btn('mic',ic('Mic',16)+'语音','link'):''}</div>
 ${old?'':`<div class="inputline"><input id="words" aria-label="记账内容" placeholder="卖了 8 碗热干面，进了 5 斤黄瓜花了 12 元" value="${esc(text)}">${btn('parse','识别','soft')}</div>
 <div class="head"><label class="upload">${ic('FileAudio',16)} 导入录音<input type="file" id="audiofile" accept="audio/*"></label><small>本机处理 · 最长 30 秒</small></div>`}
 ${text&&!data.length?'<p class="warning">没有识别完整，请修改上方文字或手动填写。</p>':''}
 <div class="drafts">${draft.map(r=>`<div class="draft"><label>类型<select class="kind"><option value="sale">销售</option><option value="buy" ${r.kind==='buy'?'selected':''}>进货</option></select></label><label>品名<input maxlength="30" class="name" value="${esc(r.name)}" placeholder="必填"></label><label>数量<input class="qty" type="number" step="0.01" min="0.01" value="${r.qty}"></label><label>单位<input class="unit" maxlength="5" value="${esc(r.unit)}"></label><label>总额（元）<input class="money" type="number" step="0.01" min="0.01" placeholder="必填" value="${r.cents?(r.cents/100).toFixed(2):''}"></label></div>`).join('')}</div>
 <p class="note">${old?'修改品名或数量时，请同步核对总额。':'未报数量的总额按一笔记，不计销量。未报价格时按示例菜单估算销售额。请核对金额。'}</p>
 <div class="head">${old?btn('delete',ic('Trash2',16)+'删除','danger'):btn('close','取消','soft')}${btn('save',ic('Check',18)+(old?'保存修改':'确认入账'),'primary')}</div>`);
 if(!old){
  $('#words').oninput=()=>{const changed=$('#words').value!==text;document.querySelector('[data-act="save"]').disabled=changed;error(changed?'文字有变，请点「识别」更新下方明细。':'')};
  $('#words').onkeydown=e=>{if(e.key==='Enter')entry(e.target.value)};
  $('#audiofile').onchange=e=>readAudio(e.target.files[0]).catch(()=>error('录音无法读取，请使用 WAV 等常见格式'));
  if(!text)$('#words').focus()
 }
 for(let d of $$('.draft')){
   const f=k=>d.querySelector('.'+k);
   for(let k of ['qty','kind','name'])f(k).oninput=()=>{
     let name=f('name').value.trim();
     if(!old&&Object.hasOwn(menu,name)&&f('kind').value==='sale'&&+f('qty').value)f('money').value=(menu[name]*Number(f('qty').value)).toFixed(2);
     else if(!old)f('money').value=''
   }
 }
}
async function save(remove=false){
 let next;
 if(remove)next=rows.filter(r=>r.id!==editing.id);
 else {
   const batch=$$('.draft').map(d=>{
     const v=k=>d.querySelector('.'+k).value.trim();
     if(!v('name')||!v('unit')||![v('qty'),v('money')].every(n=>/^\d{1,7}(\.\d{1,2})?$/.test(n)&&+n>0))throw Error('请填写品名、单位、正数数量和总额，最多两位小数');
     return {id:editing?.id||crypto.randomUUID(),date:day,time:editing?.time||new Date().toTimeString().slice(0,5),kind:v('kind'),name:v('name'),unit:v('unit'),qty:+v('qty'),cents:Math.round(+v('money')*100)}
   });
   next=editing?rows.map(r=>r.id===editing.id?batch[0]:r):batch.concat(rows)
 }
 await persist(account,next,sky);rows=next;filter='all';dialog.close();render();notice(remove?'流水已删除':account?'已加密保存':'已记入演示账本')
}
let audio=null,token=0;
function stopAudio(){
 token++;
 if(!audio)return;
 const a=audio;audio=null;
 clearInterval(a.timer);a.stream.getTracks().forEach(t=>t.stop());a.proc.disconnect();a.node.disconnect();a.ctx.close()
}
async function listen(){
 stopAudio();
 const session=token;
 modal('语音记账',`<p>请允许浏览器使用麦克风。录音只在本机识别。</p>${btn('type','切换文字录入','link')}`);
 let stream,ctx;
 try{
  ctx=new AudioContext();
  await ctx.resume();
  const proc=ctx.createScriptProcessor(2048,1,1);
  stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
  if(session!==token||!dialog.open){stream.getTracks().forEach(t=>t.stop());ctx.close();return}
  const node=ctx.createMediaStreamSource(stream);
  const a=audio={stream,ctx,node,proc,frames:[],start:Date.now()};
  modal('正在听…',`<div class="record"><span>${ic('Mic',34)}</span><h2 id="elapsed">00:00</h2><p>说出品名、数量和金额，最多 30 秒</p>${btn('finish',ic('Square',16)+'结束并识别','primary')}</div>`);
  proc.onaudioprocess=e=>{let f=e.inputBuffer.getChannelData(0).slice();a.frames.push(f);
   if($('.record span'))$('.record span').style.transform='scale('+(1+Math.min(.32,Math.max(...f)))+')'};
  node.connect(proc);proc.connect(ctx.destination);
  a.timer=setInterval(()=>{const s=Math.floor((Date.now()-a.start)/1000);if(s>=30)finish();else if($('#elapsed'))$('#elapsed').textContent='00:'+String(s).padStart(2,'0')},250);
 }catch{
  if(ctx&&ctx.state!=='closed')ctx.close();
  stream?.getTracks().forEach(t=>t.stop());stopAudio();
  if(dialog.open){entry();error('麦克风不可用，请检查权限。也可导入录音或打字。')}
 }
}
async function finish(){
 if(!audio)return;
 let a=audio;stopAudio();
 let data=new Float32Array(a.frames.length*a.proc.bufferSize);a.frames.forEach((v,i)=>data.set(v,i*a.proc.bufferSize));
 await recognize(data,a.ctx.sampleRate)
}
async function readAudio(file){
 if(!file)return;if(file.size>12000000)return error('录音文件过大，请控制在 12 MB 内');
 const session=token,ctx=new AudioContext();
 try{const buf=await ctx.decodeAudioData(await file.arrayBuffer());
 if(session!==token||!dialog.open)return;
 if(buf.duration>30)return error('请使用 30 秒以内的录音');
 await recognize(buf.getChannelData(0),buf.sampleRate)
 }finally{ctx.close()}
}
async function recognize(data,rate){
 const session=++token;
 modal('正在本机识别','<p>正在把语音转成流水，请稍候…</p>');
 try{
  let size=Math.min(480000,Math.floor(data.length*16000/rate)),pcm=new Int16Array(size);
  for(let i=0;i<size;i++){
    let sum=0,j=Math.floor(i*rate/16000),end=Math.max(j+1,Math.floor((i+1)*rate/16000)),n=end-j;
    for(;j<end;j++)sum+=data[j];pcm[i]=Math.max(-32768,Math.min(32767,Math.round(sum/n*32767)))
  }
  if(size<6400||!pcm.some(v=>Math.abs(v)>130))throw Error('没听清，请靠近麦克风重试');
  let res=await fetch('/listen',{method:'POST',body:pcm,headers:{'Content-Type':'application/octet-stream'},signal:AbortSignal.timeout(30000)});
  if(!res.ok)throw Error('本机识别服务未就绪，请检查模型文件');
  let {text}=await res.json();
  if(!text)throw Error('未识别到语音，请重试');
  if(token===session&&dialog.open)entry(text)
 }catch(e){if(token===session&&dialog.open){entry();error(e.message)}}
}
dialog.onclose=()=>{if(!dialog.open){stopAudio();dialog.innerHTML='';editing=null}};
window.addEventListener('pagehide',()=>{stopAudio();if(account)switchBook(null,sample,'小雨')});
function help(){
 modal('使用说明',`<h3>01　说完核对再入账</h3><p>点击开始说话，结束后检查品名、数量和总额。可以说“卖了十二碗热干面，每碗六元”或“买了五斤猪肉，花了七十五块”。每种商品分别说清金额。可点流水修改、删除。</p>
 <h3>02　核对日报和周报</h3><p>点日期可查历史或补录。周报从周一开始，点行内日期看日报。售出面食统计按碗销售和按份销售的面。</p>
 <h3>03　备料看天气</h3><p>手选明天天气，用近七天有面食销量的日均值调整。按销量占比分配，配方为演示假设。</p>
 <h3>04　使用自己的账本</h3><p>演示账本刷新重置。点账户创建空白账本，口令加密保存在当前浏览器。请用完锁账。录音只发往本机识别服务，处理后不保存。</p>
 <p class="note">示例单价（元）　${Object.entries(menu).map(([n,v])=>n+' '+v).join('，')}。炸酱面简称归入鱼籽炸酱面。实际单价请口述或改总额。</p>${btn('account','店主账户','primary full')}`)
}
async function act(k){
 if(k==='close'){stopAudio();dialog.close();return}
 if(k==='help')return help();
 if(k==='account'||k==='register')return auth(k==='register');
 if(k==='create'||k==='login')return login(k==='create');
 if(k==='lock')return switchBook(null,sample,'小雨');
 if(k==='mic')return listen();
 if(k==='finish')return finish();
 if(k==='type')return entry();
 if(k==='parse')return entry($('#words').value);
 if(k.startsWith('edit:')){let r=rows.find(x=>x.id===k.slice(5));return entry('',[r],r)}
 if(k==='save'||k==='remove')return save(k==='remove');
 if(k==='delete')return modal('删除这笔流水？',`<p>${esc(editing.name)} · ¥${cash(editing.cents)}。删除后无法恢复。</p><div class="head">${btn('close','取消','soft')}${btn('remove','确认删除','danger')}</div>`);
 if(k.startsWith('sky')){let w=k.slice(3);await persist(account,rows,w);sky=w}
 if(k.startsWith('nav')){page=+k.slice(3);week=false;filter='all';window.scrollTo(0,0)}
 if(k==='daily'||k==='weekly')week=k==='weekly';
 if(k.startsWith('goto')){day=k.slice(4);week=false}
 if(k.startsWith('filter'))filter=k.slice(6);
 if(k==='today')day=today;
 if(k==='prev'||k==='next'){
   day=shift(day,(k==='prev'?-1:1)*(week&&page===1?7:1));if(day>today)day=today
 }
 render()
}
let busy=false;
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-act]');if(!b||busy&&b.dataset.act!=='close')return;
 busy=true;
 try{await act(b.dataset.act)}catch(err){error(err.message||'操作失败，请重试')}finally{busy=false}
});
setInterval(()=>{if(today!==dateString()&&!dialog.open){if(day===today)day=dateString();today=dateString();render()}},30000);
render();
