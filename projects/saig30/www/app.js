const $=sel=>document.querySelector(sel)
const main=$('#main'), modal=$('#modal'), dialog=$('dialog')
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const marks={arrow:'M4 12h16m-7-7 7 7-7 7',pin:'M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0m-5 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0',clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2',qr:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h2v2h-2zM20 14v4h-3v3M21 21h-1M14 20v1',swap:'M3 8h16l-4-4m6 12H5l4 4',chat:'M4 4h16v13H9l-5 4zM8 9h8m-8 4h5',send:'M12 20V4m-7 7 7-7 7 7',pen:'M4 20l4-1L21 6l-3-3L5 16zM14 7l3 3',bag:'M4 7h16v14H4zM9 9V6a3 3 0 1 1 6 0v3'}
marks.phone='M5 3h4l2 5-3 2a16 16 0 0 0 6 6l2-3 5 2v4c0 1-1 2-2 2C11 21 3 13 3 5c0-1 1-2 2-2Z'
marks.map='M3 10 21 3l-7 18-3-8-8-3Z'
const DEMO_PHONE='027-XXXX-XXXX'
const icon=k=>`<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="${marks[k]}"/></svg>`
let tip
function toast(s){clearTimeout(tip);$('#toast').hidden=false;$('#toast').textContent=s;tip=setTimeout(()=>$('#toast').hidden=true,3600)}
async function api(op,body={},retry=true){
 let res
 try{res=await fetch('api/'+op,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(op==='chat'?56000:22000)})}
 catch{if(retry&&!['chat','publish','update','remove'].includes(op))return api(op,body,false);throw Error('网络有点慢，请再试一次')}
 const data=await res.json().catch(()=>({error:'服务暂时不可用'}))
 if(!res.ok||data.error)throw Error(data.error||'请稍后再试')
 return data
}
function read(k){try{return JSON.parse(localStorage.getItem('lane30:'+k))||{}}catch{return {}}}
function save(k,data){try{localStorage.setItem('lane30:'+k,JSON.stringify(data));return true}catch{toast('浏览器未允许保存，无法在刷新后保留记录');return false}}
function drop(k){try{localStorage.removeItem('lane30:'+k)}catch{}}
function visits(){return read('visits').list||[]}
function removeVisit(id){save('visits',{list:visits().filter(v=>v.id!==id)})}
function rememberVisit(id,name){
 if(!sampleIds.includes(id)&&!read('owners')[id])
  save('visits',{list:[{id,name},...visits().filter(v=>v.id!==id)].slice(0,8)})
}
function shortcuts(){
 const el=$('#shortcuts')
 if(!el)return
 const own=Object.entries(read('owners')).reverse()
 const recent=visits()
 const draft=read('draft')
 el.innerHTML=(draft.shop?`<div class="saved"><span>未发布 · ${esc(draft.shop.name||'开店草稿')}</span><button id="resume">继续编辑 →</button></div>`:'')+
 (own.length?`<div class="saved"><a href="?s=${encodeURIComponent(own[0][0])}">我的小摊 · ${esc(own[0][1].name)} →</a><button data-code="${esc(own[0][0])}">${icon('qr')} 店铺码</button></div>`:'')+
 (recent.length?`<div class="saved"><span>最近逛过</span><button id="clearVisits">清除足迹</button></div><div class="past">${recent.map(v=>`<a href="?s=${encodeURIComponent(v.id)}">${esc(v.name)} →</a>`).join('')}</div>`:'')
 if($('#resume'))$('#resume').onclick=()=>{input=draft.text;edit(draft.shop,'saved')}
 if($('#clearVisits'))$('#clearVisits').onclick=()=>{drop('visits');shortcuts()}
}
document.addEventListener('click',e=>{
 const btn=e.target.closest('[data-code]')
 if(btn)share(read('owners')[btn.dataset.code],btn.dataset.code)
})
addEventListener('pageshow',shortcuts)
function show(s){modal.innerHTML=s;if(!dialog.open)dialog.showModal()}
$('#close').onclick=()=>dialog.close()
dialog.onclick=e=>{if(e.target===dialog&&e.clientX<dialog.getBoundingClientRect().left)dialog.close()}
$('#policy').onclick=()=>show(`<h2>使用与隐私</h2><p>适合市集展示与问价，不接受付款、预订或实时查库存。样店为虚构。没有实拍时按商品名生成并复用 AI 示意图，只向图片模型提供商品名。草稿、足迹和管理凭证保存在本浏览器，发布后的图片可由持链接者查看。</p><p>发布后，持链接者能看到电话、地址及商品信息。请只在联系电话栏填写获授权公开的业务号码，该栏号码不会发送给问答模型。店铺保存在云端，可从本浏览器的「我的小摊」下架。清除浏览器数据会丢失管理凭证。</p><p>每家店的提问原文、最近 50 轮聊天和滚动摘要保存在当前浏览器，可随时清空。生成时原话、问答时店铺资料、最近 6 轮、滚动摘要以及同一版本最多 12 条较早提问（合计不超过 1200 字）可能送至比赛模型处理。请勿输入隐私信息。</p>`)
$('#mine').onclick=()=>{
 const own=read('owners')
 show(`<h2>我的小摊</h2><p>点「管理」修改店铺。删除整店后链接和二维码将失效。</p>${Object.keys(own).reverse().map(k=>`<div class="owned"><a href="?s=${encodeURIComponent(k)}">${esc(own[k].name)} ${icon('arrow')}</a><a class="manageLink" href="?s=${encodeURIComponent(k)}&amp;manage=1">管理</a><button data-code="${esc(k)}">店铺码</button><button data-key="${esc(k)}">删除</button></div>`).join('')||'<p>还没有发布小摊。</p>'}<a class="primary" href="./">去开店</a>`)
 modal.querySelectorAll('[data-key]').forEach(el=>el.onclick=async()=>{
  let id=el.dataset.key
  if(!confirm('确定删除整家店「'+own[id].name+'」？此操作无法撤回。'))return
  try{await api('remove',{id,token:own[id].token});delete own[id];save('owners',own);drop(id);drop('edit:'+id);removeVisit(id);shortcuts();if(id===sid)location.replace('./');else $('#mine').click()}catch(e){toast(e.message)}
 })
}
const sid=new URLSearchParams(location.search).get('s')
const example='我的小摊叫巷口印记。\n卖江景明信片8元，老街书签12元，汉口手账本28元。\n在黎黄陂路红砖墙旁，周六下午两点到晚上八点。'
const sampleIds=['paper','flower','coffee','clay','bag']
const requestedTemplate=new URLSearchParams(location.search).get('template')
const template=!sid&&sampleIds.includes(requestedTemplate)?requestedTemplate:null
const artByName=new Map()
function applyArt(s,refs){
 s.items.forEach((item,index)=>{
  const ref=refs?.[index]
  if(ref && ref.kind!=='photo')artByName.set(item.name,ref)
 })
}
function artStatus(ref){
 if(ref.kind==='fallback')return '暂用插画'
 if(ref.phase==='queued')return ref.ahead?'前面还有 '+ref.ahead+' 张':'准备中'
 if(ref.phase==='processing')return '正在处理'
 return '生成中'
}
function watchArt(s,refs){
 const panel=$('#artProgress')
 if(!panel||!refs)return
 const broken=new Set()
 const pending=()=>panel.isConnected&&refs.some(r=>r.kind==='pending')
 let received=Date.now(),failed=0,timer,ticker,busy=false
 const updateTime=()=>{
  if(!panel.isConnected){stop();return}
  for(const el of document.querySelectorAll('[data-generating]')){
   const ref=refs[Number(el.dataset.generating)]
   if(!ref||ref.kind!=='pending')continue
   const seconds=Math.max(0,(ref.elapsed||0)+Math.floor((Date.now()-received)/1000))
   const label=artStatus(ref)+(ref.phase==='generating'?' '+seconds+'秒':'')
   const badge=el.querySelector('small')
   if(badge.textContent!==label)badge.textContent=label
   el.dataset.phase=ref.phase||'generating'
  }
 }
 function summary(){
  const all=refs.filter(r=>r.kind!=='photo')
  const ready=all.filter(r=>r.kind==='ready'||r.kind==='sheet').length
  const waiting=all.filter(r=>r.phase==='queued').length
  const fallback=all.filter(r=>r.kind==='fallback').length
  const active=all.length-ready-fallback-waiting
  const detail=[active?'正在生成':'',waiting?waiting+' 张排队':'',fallback?fallback+' 张暂用插画':''].filter(Boolean).join(' · ')
  panel.hidden=false
  panel.querySelector('strong').textContent='示意图就绪 '+ready+' / '+all.length
  panel.querySelector('small').textContent=failed?'连接中断，正在重试':detail||'全部完成'
  const progress=panel.querySelector('progress')
  progress.max=all.length
  progress.value=ready
  progress.hidden=!pending()&&!!fallback
 }
 function stop(){
  clearTimeout(timer)
  clearInterval(ticker)
  document.removeEventListener('visibilitychange',resume)
 }
 function resume(){
  if(!document.hidden&&!busy){clearTimeout(timer);check()}
 }
 async function check(){
  if(!pending()){stop();return}
  if(document.hidden)return
  busy=true
  try{
   const {art}=await api('art',{id:sid,revision:s.revision||null},false)
   if(!panel.isConnected){stop();return}
   if(!Array.isArray(art)||art.length!==s.items.length)throw Error()
   for(const i of broken)if(art[i]?.kind==='ready')art[i]={kind:'fallback'}
   applyArt(s,art)
   refs=art
   received=Date.now()
   failed=0
   for(const el of document.querySelectorAll('.live [data-art-index]')){
    const i=Number(el.dataset.artIndex)
    if(el.dataset.kind!==refs[i].kind)el.outerHTML=visual(s.items[i],sid,i)
   }
  }catch{
   if(!panel.isConnected){stop();return}
   failed++
  }finally{busy=false}
  updateTime()
  summary()
  if(!pending()){stop();return}
  if(failed>=4){
   stop()
   for(const el of document.querySelectorAll('[data-generating]')){
    el.removeAttribute('data-generating')
    el.querySelector('small').textContent='进度未知'
   }
   panel.querySelector('small').textContent='进度暂不可用'
   panel.querySelector('button').hidden=false
   panel.querySelector('button').onclick=()=>location.reload()
   return
  }
  timer=setTimeout(check,failed?8000:4000)
 }
 panel.parentElement.addEventListener('error',event=>{
  const image=event.target
  if(!image.classList?.contains('generated'))return
  const i=Number(image.dataset.artIndex)
  broken.add(i)
  refs[i]={kind:'fallback'}
  artByName.set(s.items[i].name,refs[i])
  image.outerHTML=visual(s.items[i],sid,i)
  summary()
 },true)
 if(!refs.some(r=>r.kind==='pending'||r.kind==='fallback'))return
 summary()
 if(!pending())return
 updateTime()
 ticker=setInterval(updateTime,1000)
 document.addEventListener('visibilitychange',resume)
 timer=setTimeout(check,1500)
}
async function catalog(){
 const key='lane30:samples:r30c2'
 try{
  const cached=JSON.parse(sessionStorage.getItem(key))
  if(cached?.until>Date.now() && sampleIds.every(id=>cached.list[id]?.items?.length))return cached.list
 }catch{}
 const list=await api('list')
 try{sessionStorage.setItem(key,JSON.stringify({until:Date.now()+300000,list}))}catch{}
 return list
}
let input=read('draft').text??example,samples={},index=0
let lastDraft
async function extract(text){
 if(lastDraft?.text===text && lastDraft.until>Date.now())return lastDraft.result
 const result=await api('draft',{text})
 // Allow another attempt if network fallback left required fields blank.
 const s=result.shop
 if(s.name && s.place && s.hours && s.items.length && s.items.every(x=>x.name && x.price)){
  lastDraft={text,result,until:Date.now()+180000}
 }
 return result
}
async function home(){
 document.title='巷口开张 · 三句话开个小摊'
 main.innerHTML=`<div id="shortcuts"></div><section class="hero">
 <div class="compose"><div class="eyebrow"><i></i> 黎黄陂路市集　/　摊主工作台</div>
 <h1>三句话，<em>开个小摊</em></h1>
 <p>说说店名、商品和出摊安排。下一步填写联系电话、详细位置和商品信息。</p>
 <div class="writer"><textarea id="story" maxlength="500" aria-label="摊主介绍" placeholder="我的小摊叫……&#10;卖什么，每件多少钱……&#10;在哪里，什么时候出摊……">${esc(input)}</textarea>
 <div class="row"><button id="another">${icon('swap')} 换个例子</button><button id="manual">直接填表</button><button id="clear">清空</button></div></div>
 <div class="start"><button class="primary" id="generate">生成我的小摊 ${icon('arrow')}</button><small id="savedText">核对后再发布</small></div>
 <div class="warn" role="alert" id="err"></div>
 </div><div class="scene">${scene()}</div></section>
 <section id="market"><div class="row"><h2>逛逛样店</h2><small>5 家虚构小摊 · AI 示意图</small></div><div class="gallery" id="gallery"></div><a class="tryAdmin" href="?template=paper">用样店试试管理后台 ${icon('arrow')}</a></section>`
 shortcuts()
 const field=$('#story')
 field.oninput=()=>{
  input=field.value
  const existing=read('draft')
  if(save('draft',{text:input,...(existing.text===input?existing:{})}))$('#savedText').textContent='已存本机'
  shortcuts()
 }
 if(read('draft').text)$('#savedText').textContent='已存本机'
 $('#manual').onclick=()=>{
  const draft=read('draft')
  if(draft.shop)return edit(draft.shop,'saved')
  input=field.value.trim()===example?'':field.value.trim()
  edit({items:[]},'manual')
 }
 $('#clear').onclick=()=>{lastDraft=null;drop('draft');field.value=input='';shortcuts();$('#savedText').textContent='核对后再发布';field.focus()}
 $('#another').onclick=()=>{
  const list=Object.values(samples)
  if(!list.length){field.value=example;field.oninput();return}
  index=(index+1)%list.length
  const s=list[index]
  field.value=`我的小摊叫${s.name}。\n卖${s.items.map(i=>i.name+i.price+'元').join('，')}。\n在${s.place}${s.stall||''}，${s.hours}，${s.note}`
  field.oninput()
 }
 $('#generate').onclick=async e=>{
  input=field.value.trim()
  const saved=read('draft')
  if(saved.shop&&saved.text===input)return edit(saved.shop,'saved')
  if(!input){field.focus();return toast('先说说你的小摊吧')}
  $('#err').textContent=''
  const btn=e.currentTarget
  btn.disabled=field.disabled=$('#another').disabled=$('#manual').disabled=$('#clear').disabled=true;btn.textContent='正在整理商品和摊位…'
  try{const data=await extract(input);edit(data.shop,data.mode)}
  catch(err){$('#err').textContent=err.message;btn.textContent='再试一次';btn.disabled=field.disabled=$('#another').disabled=$('#manual').disabled=$('#clear').disabled=false}
 }
 try{
  if(!Object.keys(samples).length)samples=await catalog()
  sampleIds.forEach((key,r)=>applyArt(samples[key],samples[key].items.map((item,c)=>({kind:'sheet',cell:[r,c]}))))
  $('#gallery').innerHTML=Object.entries(samples).map(([id,s])=>`<a class="tile" href="?s=${id}">${visual(s.items[0],id,0)}<div><strong>${esc(s.name)}</strong>${icon('arrow')}</div><small>${s.items.map(i=>esc(i.name)).slice(0,2).join(' · ')}</small></a>`).join('')
  if(location.hash==='#market')$('#market').scrollIntoView()
 }catch{if($('#gallery'))$('#gallery').textContent='网络繁忙，请刷新重试。'}
}
function edit(d,mode,updating=false){
 const draftKey=updating?'edit:'+sid:template?'template:'+template:'draft'
 const revision=d.revision
 let loading=true,processing=0
 const submitLabel=updating?'保存修改，沿用原二维码':'确认信息并发布' 
 scrollTo(0,0)
 const back=updating?'返回店铺':template?'返回样店':mode==='manual'?'返回首页':'返回修改原话'
 main.innerHTML=`<div class="step"><button id="back">← ${back}</button><small id="saveHint">${updating?'修改后请保存':mode==='saved'?'已恢复本机草稿':mode==='template'?'样店副本':mode==='manual'?'手动开店':mode==='ai'?'AI 已提取':'基础提取 · 请补全'}</small></div>
 ${updating||template?`<section class="dashboard">
 <div class="dashHead"><div><small>${updating?'店铺管理后台':'模拟管理后台 · 仅存本机'}</small><h1 id="dashName">${esc(d.name)}</h1></div>${updating?`<button type="button" class="primary" id="manageQR">${icon('qr')} 店铺码</button>`:'<a href="#preview" class="primary">预览店铺</a>'}</div>
 <div class="dashStats"><span id="operating"></span><span id="onShelf"></span><span id="offShelf"></span></div>
 <div class="manageNav"><a href="#shopInfo">店铺资料</a><a href="#goodsInfo">商品管理</a><a href="#preview">前台预览</a><button form="edit" type="submit" id="quickSave">${updating?'保存修改':'发布新店'}</button></div>
 </section>`:''}
 <div class="split editSplit"><section class="box"><h2>${updating?"编辑店铺":"核对开店信息"}</h2><p>${updating?"保存后更新顾客页面，原链接和二维码继续有效。":template?"这是样店的独立副本。可自由修改和预览，确认发布后才会创建自己的店铺。":"补全店铺资料，核对价格和规格。草稿仅存本机。"}</p>
 <form id="edit">
 <p id="shopInfo" class="sectionHint">店铺资料 <small>带 * 的项目为必填</small></p>
 <label>店名 *<input name="name" maxlength="24" required placeholder="例如，江岸纸间" value="${esc(d.name)}"></label>
 <div id="coverTools" class="photoTools"><label><span>＋ 上传店铺封面</span><input type="file" accept="image/jpeg,image/webp,image/png" aria-label="上传店铺封面"></label><button type="button">移除封面</button></div>
 <label>店铺简介<input name="intro" maxlength="90" placeholder="用一句话介绍特色" value="${esc(d.intro)}"></label>
 <label>营业状态<select name="status"><option value="normal">按营业时间接待</option><option value="paused" ${d.paused?'selected':''}>暂停营业</option></select></label>
 <label>营业时间 *<input name="hours" maxlength="54" required placeholder="周六、周日 14:00–20:00" value="${esc(d.hours)}"></label>
 <label>店铺地址 *<input name="place" maxlength="60" required placeholder="城市、区、街道及门牌号" value="${esc(d.place)}"></label>
 <label>摊位位置<input name="stall" maxlength="50" placeholder="如东门右侧，A03 号摊" value="${esc(d.stall)}"></label>
 <label>联系电话 *<input name="phone" type="tel" maxlength="24" required autocomplete="off" placeholder="手机号或带区号的座机" value="${esc(d.phone)}"></label>
 <div class="phoneTip"><small>随店铺公开，仅填获授权的业务电话。</small><button id="demoPhone" type="button">用演示号</button></div>
 <label class="noteField">店铺公告<textarea name="note" maxlength="500" placeholder="例如，支持现场自取，下雨时移到长廊。">${esc(d.note)}</textarea></label>
 <div id="unfiled"></div>
 <div id="goodsInfo" class="row"><b>商品信息</b><button type="button" id="add">＋ 添加商品</button></div><div id="rows"></div>
 <div class="warn" id="err" role="alert"></div><button class="primary full">${submitLabel} ${icon('arrow')}</button>
 <small>发布后文字和图片持链接可见。未上传照片的商品会按品名复用或生成 AI 示意图。电话仅用于顾客联系，请勿在其他字段或照片中填写私人信息。</small><button type="button" id="discard">丢弃本机草稿</button></form></section>
 <section class="previewPanel"><div id="preview"></div><details ${updating||template||!input?"hidden":"open"}><summary>对照开店原话</summary><p>${esc(input)}</p></details></section></div>`
 const form=$('#edit'),rows=$('#rows')
 const phone=form.elements.phone
 $('#demoPhone').onclick=()=>{
  phone.value=DEMO_PHONE
  phone.dispatchEvent(new Event('input',{bubbles:true}))
 }
 phone.oninput=()=>phone.setCustomValidity('')
 function readForm(){
  return {...Object.fromEntries(new FormData(form)),cover:$('#coverTools').dataset.photo||'',paused:form.elements.status.value==='paused',items:[...rows.children].map(row=>({hidden:row.dataset.hidden==="true",name:row.children[0].value,price:row.children[1].value,...Object.fromEntries([...row.querySelectorAll('[data-field]')].map(el=>[el.dataset.field,el.value.trim()])),photo:row.dataset.photo||""}))}
 }
 function render(){
  if(loading)return
  const s=readForm()
  if(updating||template){
   $('#dashName').textContent=s.name||'我的店铺'
   const off=s.items.filter(i=>i.hidden).length
   $('#operating').textContent=s.paused?'暂停营业':'按时营业'
   $('#onShelf').textContent=(s.items.length-off)+' 款上架'
   $('#offShelf').textContent=off+' 款下架'
  }
  for(const row of rows.children){
   row.querySelector('.up').disabled=row===rows.firstElementChild
   row.querySelector('.down').disabled=row===rows.lastElementChild
  }
  $('#preview').innerHTML=storeFront(s,'店铺预览',false)
  bindProducts($('#preview'),{...s,items:s.items.filter(item=>!item.hidden)},true)
  if(!updating)reviewExtras(input,s,form)
  const ok=save(draftKey,{text:updating?'':input,shop:{...s,revision}})
  $('#saveHint').textContent=ok?(updating?'本机草稿 · 尚未生效':'草稿已存本机 · 尚未发布'):'未能保存草稿'
 }
 function add(i={}){
  if(rows.children.length>=8)return toast('最多添加 8 件商品')
  const row=document.createElement('div');row.className='item'
  row.innerHTML=`<input required maxlength="26" placeholder="商品名 *" aria-label="商品名" value="${esc(i.name)}"><input required type="number" aria-label="单价（元）" min=".01" max="99999.99" step=".01" placeholder="单价 *" value="${esc(i.price)}">元<button type="button" class="removeProduct" aria-label="删除商品">×</button>
   <div class="productInfo"><label>单位 *<input data-field="unit" required maxlength="6" placeholder="件" value="${esc(i.unit||'件')}"></label><label>规格<input data-field="spec" maxlength="48" placeholder="如 300 ml、冰 / 热" value="${esc(i.spec)}"></label></div>
   <textarea data-field="description" maxlength="180" aria-label="商品介绍" placeholder="商品介绍，如材质、口味、用途或工艺">${esc(i.description)}</textarea>`
  row.querySelector('.removeProduct').onclick=()=>{
   if(updating&&!confirm('从表单删除这款商品？保存后生效。只想暂时隐藏可选择下架。'))return
   row.remove();render()
  }
  row.insertAdjacentHTML('beforeend','<div class="shelfTools"><button type="button" class="shelf"></button><button type="button" class="up" aria-label="上移商品">↑ 上移</button><button type="button" class="down" aria-label="下移商品">↓ 下移</button></div>')
  const shelf=row.querySelector('.shelf')
  function visibility(hidden){
   row.dataset.hidden=String(hidden)
   shelf.textContent=hidden?'已下架 · 上架':'已上架 · 下架'
  }
  visibility(!!i.hidden)
  shelf.onclick=()=>{visibility(row.dataset.hidden!=='true');render()}
  row.querySelector('.up').onclick=()=>{if(row.previousElementSibling)rows.insertBefore(row,row.previousElementSibling);render()}
  row.querySelector('.down').onclick=()=>{if(row.nextElementSibling)rows.insertBefore(row.nextElementSibling,row);render()}
  row.dataset.photo=i.photo||''
  row.insertAdjacentHTML('beforeend','<div class="photoTools"><label><span>＋ 添加实拍</span><input type="file" accept="image/jpeg,image/webp,image/png" aria-label="上传商品照片"></label><button type="button">移除图片</button></div>')
  bindPhoto(row,'实拍')
  rows.append(row);render()
 }
 function bindPhoto(row,title){
  const file=row.querySelector('[type=file]'),remove=row.querySelector('.photoTools button')
  const label=row.querySelector('.photoTools span')
  function refresh(){remove.hidden=!row.dataset.photo;label.textContent=row.dataset.photo?'更换'+title:'＋ 上传'+title}
  refresh()
  file.onchange=async()=>{
   const source=file.files[0]
   if(!source)return
   processing++;file.disabled=true;label.textContent='处理照片中…'
   try{row.dataset.photo=await compressPhoto(source);render()}
   catch{toast('照片读取失败，请选 15 MB 以内的 JPG、PNG 或 WebP')}
   finally{processing--;file.value='';file.disabled=false;refresh()}
  }
  remove.onclick=()=>{row.dataset.photo='';refresh();render()}
 }
 $('#coverTools').dataset.photo=d.cover||''
 bindPhoto($('#coverTools'),'店铺封面')
 if(updating)$('#manageQR').onclick=()=>share(read('owners')[sid])
 $('#back').onclick=()=>{if(updating||template)location.assign('?s='+encodeURIComponent(sid||template));else home()}
 $('#discard').onclick=()=>{
  if(!confirm('丢弃当前草稿？已发布的店铺不受影响。'))return
  drop(draftKey);location.reload()
 }
 $('#add').onclick=()=>add();form.oninput=render
 if(d.items.length)d.items.forEach(add);else add()
 loading=false;render()
 form.onsubmit=async e=>{
  e.preventDefault();const btn=form.querySelector('.primary'),s=readForm()
  s.phone=phone.value.normalize('NFKC').trim().toUpperCase()
  if(s.phone!==DEMO_PHONE&&!/^(?:\+86)?(?:1[3-9]\d{9}|0\d{9,11}|(?:400|800)\d{7})$/.test(s.phone.replace(/[\s()\-]/g,''))){
   phone.setCustomValidity('请填写手机号、带区号的座机或 400／800 电话，也可选择演示号')
   phone.reportValidity()
   return
  }
  if(processing)return toast('请等照片处理完再保存')
  if(!save('owners',read('owners')))return
  btn.disabled=true;if($('#quickSave'))$('#quickSave').disabled=true;btn.textContent=updating?'保存中…':'发布中…'
  try{
   const owner=read('owners')[sid]
   const {id,token}=updating?await api('update',{id:sid,token:owner.token,revision,shop:s,confirmed:true}):await api('publish',{shop:s,confirmed:true})
   lastDraft=null
   drop(draftKey)
   save('owners',{...read('owners'),[id]:{name:s.name,token:token||owner.token}})
   location.href='?s='+id
  }catch(err){btn.disabled=false;if($('#quickSave'))$('#quickSave').disabled=false;btn.textContent=submitLabel;$('#err').textContent=err.message;toast(err.message)}
 }
}
function priceTag(i){
 return `<span class="price"><b>${i.price?'¥'+esc(i.price):'待标价'}</b><small> / ${esc(i.unit||'件')}</small></span>`
}
function storeFront(s,label,interactive){
 const items=s.items.filter(i=>!i.hidden),k=category(items[0]?.name||'')
 const address=[s.place,s.stall].filter(Boolean).join(' · ')
 const phone=s.phone||'',demo=phone===DEMO_PHONE
 const map='https://uri.amap.com/search?keyword='+encodeURIComponent(s.place||'')
 return `<div class="banner shopCover" style="--tint:${palettes[k][0]}"><div><span class="badge">${label}</span>${s.paused?'<span class="badge paused">暂停营业</span>':''}
 <h1>${esc(s.name)||'我的店铺'}</h1>
 ${s.intro?`<p class="shopIntro">${esc(s.intro)}</p>`:''}
 <p class="hours">${icon('clock')} ${s.paused?'常规时间 · ':''}${esc(s.hours)||'待补充营业时间'}</p></div>
 ${s.cover?.startsWith('data:image/jpeg;base64,')?`<img class="coverImage" src="${esc(s.cover)}" alt="店铺封面">`:`<div class="mini">${scene(k)}</div>`}</div>
 <section class="storeInfo" aria-label="联系店铺">
 <div>${icon('pin')}<div><small>店铺地址</small><span>${esc(address)||'待补充地址'}</span></div>
 ${interactive&&s.place?`<a href="${map}" rel="noopener noreferrer" target="_blank" aria-label="在高德地图搜索店铺地址">地图 ${icon('map')}</a>`:''}</div>
 <div>${icon('phone')}<div><small>联系电话</small><span>${esc(phone)||(interactive?'暂未登记':'待补充电话')}</span></div>
 ${demo?'<small>演示号</small>':interactive&&phone?`<a href="tel:${phone.replace(/[^\d+]/g,'')}">拨打 ${icon('phone')}</a>`:''}</div>
 </section>
 ${s.note?`<p class="note">${icon('pen')}<span><b>店铺公告</b>　${esc(s.note)}</span></p>`:''}
 <div class="row goodsTitle" id="products"><h2>店内商品</h2><small>${items.length} 款${items.length?' · '+(items.every(i=>i.photo)?'摊主实拍':items.some(i=>i.photo)?'实拍 / 示意图':'商品示意图'):''}</small></div>
 ${interactive?'<div id="artProgress" hidden><div role="status"><strong></strong><small></small><button hidden>刷新店铺</button></div><progress aria-label="示意图就绪数量"></progress></div>':''}
 ${items.length?'':'<p class="emptyShelf">暂无上架商品</p>'}
 <div class="goods">${items.map((i,j)=>`<article>${visual(i,interactive?sid:null,j)}<div class="itemText">
 <strong><button type="button" class="productOpen" data-product="${j}" aria-label="查看${esc(i.name)}详情">${esc(i.name)||'待填商品名'} ${icon('arrow')}</button></strong>
 ${i.spec?`<small class="spec">${esc(i.spec)}</small>`:''}
 ${i.description?`<p class="itemSummary">${esc(i.description)}</p>`:''}
 <div class="row">${priceTag(i)}${interactive?`<button type="button" class="askItem" data-i="${j}">问问 ${icon('chat')}</button>`:''}</div></div></article>`).join('')}</div>`
}
function bindProducts(root,s,preview=false){
 root.querySelectorAll('[data-product]').forEach(btn=>{
  btn.closest('article').onclick=e=>{if(!e.target.closest('[data-i]'))productDetails(s,btn,preview)}
 })
}
function productDetails(s,button,preview){
 const i=Number(button.dataset.product),item=s.items[i]
 const picture=button.closest('article').firstElementChild.cloneNode(true)
 picture.removeAttribute('data-generating')
 picture.removeAttribute('data-art-index')
 picture.querySelector('small')?.remove()
 show(`<div class="productSheet"><small>${esc(s.name)}　/　${item.photo?'摊主实拍':'商品示意图'}</small>
 <div class="sheetPhoto"></div><div class="row"><h2>${esc(item.name)}</h2>${priceTag(item)}</div>
 ${item.spec?`<p class="spec">规格　${esc(item.spec)}</p>`:''}
 ${item.description?`<p>${esc(item.description)}</p>`:''}
 <div class="pickup">${icon('pin')} ${esc([s.place,s.stall].filter(Boolean).join(' · '))}<br>${icon('clock')} ${s.paused?'暂停营业':esc(s.hours)}</div>
 <button class="primary full" id="inquire">${preview?'返回编辑':icon('chat')+' 咨询这件商品'}</button></div>`)
 $('.sheetPhoto').append(picture)
 $('#inquire').onclick=()=>{
  dialog.close()
  if(preview)return
  $('#chat').scrollIntoView({block:'nearest',behavior:'smooth'})
  const field=$('#send input')
  if(!field.value)field.value=$('#language').value==='en'?'Tell me about '+item.name+'.':'想了解一下「'+item.name+'」'
  field.focus()
 }
}
async function templateShop(){
 const s=(await catalog())[template]
 applyArt(s,s.items.map((item,i)=>({kind:'sheet',cell:[sampleIds.indexOf(template),i]})))
 document.title=s.name+' · 模拟管理后台'
 edit(read('template:'+template).shop||s,'template')
}
async function manageShop(){
 const owner=read('owners')[sid]
 if(!owner?.token)throw Error('请在发布店铺的浏览器中进入管理后台')
 const {shop,art}=await api('manage',{id:sid,token:owner.token})
 applyArt(shop,art)
 document.title=shop.name+' · 店铺管理'
 const draft=read('edit:'+sid).shop
 edit(draft&&draft.revision===shop.revision?draft:shop,'saved',true)
}
async function openShop(){
 const sample=sampleIds.includes(sid)
 if(!sample) addEventListener('pageshow',event=>{if(event.persisted)location.reload()})
 const response=sample?{shop:(await catalog())[sid]}:await api('get',{id:sid})
 const s=response.shop
 applyArt(s,response.art)
 document.title=s.name+' · 巷口开张'
 const owner=read('owners')[sid]
 rememberVisit(sid,s.name)
 main.innerHTML=`<div class="step"><a href="./">← 回首页</a>${owner?'<button id="updateShop">管理后台</button>':sample?`<a class="templateLink" href="?template=${sid}">试用后台</a>`:''}<button class="primary" id="share">${icon('qr')} 分享店铺</button></div>
 <div class="split live"><section>${storeFront(s,sample?'虚构样店':owner?'已发布 · 我的小摊':'市集小摊',true)}</section>
 <section class="box assistant" id="chat"><div class="row"><h2><img src="mark.svg?r30c2" alt="">问问店员</h2><div class="chat-tools"><select id="language" aria-label="店员回复语言"><option value="auto">自动</option><option value="zh">中文</option><option value="en">English</option></select><button id="forget">清空对话</button></div></div>
 <div class="history" aria-live="polite"></div><div id="questions"></div>
 <form id="send"><input autocomplete="off" maxlength="220" placeholder="比如，二十块能买点啥？" required aria-label="问店员"><button class="primary" aria-label="发送">${icon('send')}</button></form>
 <small id="memory"></small></section></div>`
 watchArt(s,response.art)
 $('#share').onclick=()=>share(s)
 if(owner)$('#updateShop').onclick=()=>location.assign('?s='+encodeURIComponent(sid)+'&manage=1')
 bindProducts($('.live'),s)
 const storeNav=document.querySelectorAll('header nav a')
 if(storeNav.length>=2){
  storeNav[0].textContent='店内商品';storeNav[0].href='#products'
  storeNav[1].textContent='问店员';storeNav[1].href='#chat';storeNav[1].removeAttribute('target')
 }
 if(location.hash==='#chat')$('#chat').scrollIntoView({block:'start'})
 let state=read(sid),busy=false
 let turns=state.turns||[],memory=state.memory||{}
 if(s.revision!==state.revision)memory={shop:sid,lang:memory.lang,budget:memory.budget,original:memory.original,facts:memory.facts}
 const field=$('#send input'),box=$('.history')
 let questions=state.questions||turns.map(t=>t.q)
 let missing=state.missing??(state.dropped||0)
 function questionList(end){
  return questions.slice(0,end).map((q,i)=>(missing+i+1)+'. '+q).join('\n')
 }
 for(const t of turns)if(t.listEnd)t.a=t.brief+'\n'+questionList(t.listEnd)
 async function answerQuestion(q){
  const sameVersion=turns.filter(t=>t.revision===s.revision)
  const recent=sameVersion.slice(-6).map(({q,a,brief})=>({q,a:(brief||a).slice(0,600)}))
  // Keep the beginning and the most recent material outside the summary window.
  const older=sameVersion.slice(0,-6)
  const earlier=[]
  let room=1200
  for(const t of [...older.slice(0,2),...older.slice(2).reverse()]){
   if(earlier.length===12||t.q.length>room)break
   earlier.push(t)
   room-=t.q.length
  }
  const context={id:sid,revision:s.revision||null,q,memory,language:language.value,recent,questionCount:missing+questions.length,
   earlier:older.filter(t=>earlier.includes(t)).map(t=>t.q)}
  const bytes=new TextEncoder()
  while(context.earlier.length && bytes.encode(JSON.stringify(context)).length>24576)context.earlier.pop()
  const result=await api('chat',context)
  if(result.history)appendHistory(result)
  return result
 }
 const language=$('#language')
 language.value=state.language||'auto'
 const persist=()=>save(sid,{revision:s.revision,turns:turns.map(t=>t.brief?{...t,a:t.brief}:t),questions,missing,memory,dropped:state.dropped,firstQuestion:state.firstQuestion,language:language.value})
 function english(){return language.value==='en'||(language.value==='auto'&&memory.lang==='en')}
 function localize(){
  const en=english()
  language.options[0].textContent=en?'Auto':'自动'
  const chips=en?['What do you sell?', 'What can I get for ¥20?', 'Where and when?']:['卖什么？','20 元能买啥？','在哪摆到几点？']
  $('#questions').innerHTML=chips.map(q=>`<button>${esc(q)}</button>`).join('')
  $('#questions').querySelectorAll('button').forEach(btn=>btn.onclick=()=>ask(btn.textContent))
  field.placeholder=en?'Ask about this stall…':'比如，二十块能买点啥？'
  $('#forget').textContent=en?'Clear chat':'清空对话'
  $('#send button').ariaLabel=en?'Send':'发送'
  $('#chat h2').lastChild.textContent=en?'Ask us':'问问店员'
 }
 language.onchange=()=>{persist();render()}
 function sources(t){
  if(!t.sources?.length)return ''
  return '<details style="font-size:.86em;margin-top:.4em"><summary style="cursor:pointer">'+(t.lang==='en'?'Sources':'查看依据')+' · '+t.sources.length+'</summary>'+t.sources.map(r=>'<p>['+esc(r.id)+'] '+esc(r.title)+'<br>'+esc(r.text)+'</p>').join('')+'</details>'
 }
 function render(pending){
  localize()
  const en=english()
  box.innerHTML=`<div class="bubble">${en?"Hi! What catches your eye? Tell me your budget and I’ll help you pick something out.":'你好呀，我是「'+esc(s.name)+'」的 AI 店员。想挑点什么？也可以告诉我预算。'}</div>`+
   turns.map(t=>`<div class="bubble me">${esc(t.q)}</div><div class="bubble">${esc(t.a)}${sources(t)}</div>`).join('')+
   (pending?`<div class="bubble me">${esc(pending)}</div><div class="bubble waiting">${en?'Let me check…':'让我想想…'}</div>`:'')
  box.scrollTop=box.scrollHeight
  $('#memory').textContent=(memory.budget!=null?(en?'Budget ¥':'预算 ¥')+memory.budget/100+' · ':'')+(en?'Saved on this device. Keep personal details private.':'本机按店记忆，可清空 · 请勿输入隐私')
  $('#forget').disabled=busy||!turns.length
  $('#send button').disabled=language.disabled=busy
  document.querySelectorAll('#questions button,[data-i]').forEach(btn=>btn.disabled=busy)
 }
 render()
 $('#forget').onclick=()=>{if(!busy){turns=[];memory={};questions=[];missing=0;state.firstQuestion=null;state.dropped=0;persist();render();toast(english()?'Chat and preferences cleared.':'本店的对话和偏好已清空')}}
 // Only the model picks what to retrieve. Old messages stay on this device.
 function appendHistory(result){
  const {source,index}=result.history,en=result.memory.lang==='en'
  const count=questions.length+missing
  if(!count){
   result.a=en?'This is your first message here.':'这是你在这家店发的第一条消息。'
   return
  }
  if(index==='all'){
   const gap=missing?(en?'\nSome older messages are unavailable.':'\n本机有部分早期记录缺失。'):''
   result.listEnd=questions.length
   result.brief=result.a+gap
   result.a=result.brief+'\n'+questionList(result.listEnd)
   return
  }
  const position=index<0?count+index:index-1
  const turn=turns[position-(count-turns.length)]
  const text=source==='a'?turn?.a:(position===0?state.firstQuestion:undefined)??questions[position-missing]
  if(text)result.a+='\n'+text
  else result.a=en?'I can’t find that message on this device.':'这台设备上找不到那条消息了。'
 }
 async function ask(q){
  if(busy||!q.trim())return
  busy=true;field.value='';render(q)
  try{
   const res=await answerQuestion(q)
   if(turns.length===50)state.dropped=(state.dropped||0)+1
   state.firstQuestion??=turns[0]?.q||q
   questions.push(q)
   memory=res.memory;turns=[...turns,{q,a:res.a,sources:res.sources,brief:res.brief,listEnd:res.listEnd,mode:res.mode,lang:memory.lang,revision:s.revision}].slice(-50)
   persist()
  }catch(e){toast(e.message);field.value=q}
  busy=false;render()
  if(turns.at(-1)?.mode==='history')box.scrollTop+=box.lastElementChild.getBoundingClientRect().top-box.getBoundingClientRect().top-10
 }
 $('#send').onsubmit=e=>{e.preventDefault();ask(field.value)}

 document.querySelectorAll('[data-i]').forEach(btn=>btn.onclick=()=>{$('#chat').scrollIntoView({block:'nearest',behavior:'smooth'});ask(english()?'How much is '+s.items[btn.dataset.i].name+'?':s.items[btn.dataset.i].name+'怎么卖？')})
}
async function share(s,key=sid){
 const url=location.origin+location.pathname+'?s='+encodeURIComponent(key)
 show(`<div class="poster"><small>巷口开张　/　扫码逛摊</small><h2>${esc(s.name)}</h2><canvas width="620" height="620"></canvas><p>手机扫码，看商品、联系店铺<br><small>再次扫码进入同一家店，聊天只留在本机</small></p><input readonly value="${esc(url)}" aria-label="店铺链接"><div class="row"><button class="primary" id="copy">复制链接</button><a id="download" download="小摊二维码.png">保存二维码 ↓</a></div></div>`)
 $('#copy').onclick=async()=>{try{await navigator.clipboard.writeText(url);$('#copy').textContent='已复制'}catch{$('.poster input').select();$('#copy').textContent='请手动复制'}}
 try{
  const {matrix:m}=await api('qr',{id:key})
  const canvas=$('canvas'),unit=14
  canvas.width=canvas.height=m.length*unit
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.fillStyle='#000'
  m.forEach((r,y)=>r.forEach((v,x)=>{if(v)ctx.fillRect(x*unit,y*unit,unit,unit)}))
  $('#download').href=canvas.toDataURL()
 }catch{if($('canvas'))$('canvas').replaceWith('暂时无法加载二维码，请复制链接')}
}
if(template)templateShop().catch(e=>{main.innerHTML=`<p class="status">${esc(e.message)}　<a href="./">回到首页</a></p>`})
else if(sid)(new URLSearchParams(location.search).get('manage')==='1'?manageShop():openShop()).catch(e=>{main.innerHTML=`<p class="status">${esc(e.message)}　<a href="./">回到首页</a></p>`})
else home()

async function compressPhoto(file){
 if(file.size>15*1024*1024||!['image/jpeg','image/webp','image/png'].includes(file.type))throw Error()
 const image=await createImageBitmap(file,{imageOrientation:'from-image'})
 try{
  const canvas=document.createElement('canvas')
  for(const width of [640,480,360,260]){
   const ratio=Math.min(1,width/Math.max(image.width,image.height))
   canvas.width=Math.max(1,Math.round(image.width*ratio))
   canvas.height=Math.max(1,Math.round(image.height*ratio))
   const ctx=canvas.getContext('2d')
   ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height)
   ctx.drawImage(image,0,0,canvas.width,canvas.height)
   const encoded=canvas.toDataURL('image/jpeg',.78)
   if(encoded.length<52000)return encoded
  }
  throw Error()
 }finally{image.close()}
}
function visual(item,key,index){
 if(item.photo?.startsWith('data:image/jpeg;base64,'))return `<img class="real" alt="${esc(item.name)} · 摊主上传" src="${esc(item.photo)}">`
 const ref=artByName.get(item.name)
 const cell=sampleIds.includes(key)?[sampleIds.indexOf(key),index]:ref?.cell
 if(cell)return `<span class="demoPic" role="img" aria-label="${esc(item.name)} · AI 示意图" style="--x:${cell[1]*50}%;--y:${cell[0]*25}%"></span>`
 if(ref?.kind==='ready')return `<img class="real generated" data-kind="ready" data-art-index="${index}" alt="${esc(item.name)} · AI 示意图" src="${esc(ref.path)}">`
 if(key&&(ref?.kind==='pending'||ref?.kind==='fallback')){
  const busy=ref.kind==='pending'?' data-generating="'+index+'"':''
  return `<span class="drawing" data-art-index="${index}" data-kind="${ref.kind}"${busy}>${art(item.name)}<small>${artStatus(ref)}</small></span>`
 }
 return art(item.name)
}
document.addEventListener('error',e=>{
 const el=e.target
 if(el.classList?.contains('generated')&&!el.closest('.live'))el.outerHTML=art(el.alt.split(' · ')[0])
},true)
function reviewExtras(text,s,form){
 const known=[s.name,s.place,s.stall,s.hours,s.intro,...s.note.split(/[，,;；。！？!?\n]/),...s.items.flatMap(i=>[i.name,i.price+'元',i.price+'块',i.spec,i.description])].filter(Boolean)
 const flat=v=>v.normalize('NFKC').replace(/\n/g,'|').trim()
 let extra=flat(text)
 for(const value of known.sort((a,b)=>b.length-a.length))extra=extra.replaceAll(flat(value),'|')
 const rest=extra.split(/[|,;。!?\n]/).map(v=>v.trim()).filter(v=>v&&!/^(?:卖|我叫|我在|在|还有|元|块钱?|我的小摊叫|我家小摊叫|主打|、|[零一二三四五六七八九十百千万两\d.]+元)$/.test(v))
 const panel=$('#unfiled')
 panel.innerHTML=rest.length?'<small>这些原话可能还没填进表单。核对后点选加入补充，未选的内容不会发布。</small>':''
 for(const value of [...new Set(rest)]){
  const button=document.createElement('button')
  button.type='button';button.textContent='＋ '+value
  button.onclick=()=>{
   const note=form.elements.note
   const next=[note.value,value].filter(Boolean).join('。')
   if(next.length>500)return toast('补充最多 500 字，请精简后再试')
   note.value=next;note.dispatchEvent(new Event('input',{bubbles:true}))
  }
  panel.append(button)
 }
}

