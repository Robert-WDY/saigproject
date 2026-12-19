// Cloud edition of SAIG1218/24/现场版. Keep its five views, Shanghai time and event-specific registration.
const $=s=>document.getElementById(s),v=s=>$(s).value.trim()
const e=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const box=(title,s)=>'<section><h2>'+e(title)+'</h2>'+s+'</section>'
const btn=(label,act,c='')=>'<button type="button" class="'+c+'" data-act="'+act+'">'+e(label)+'</button>'
const tabs=['工作台','策划案','海报分享','报名签到','复盘']
const when=['筹备时','提前 30 分钟','0–15 分钟','15–60 分钟','60–85 分钟','85–90 分钟']
const rand=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),x=>x.toString(16).padStart(2,'0')).join('')
const local=t=>new Date(t+28800000).toISOString().slice(0,16)
const fmt=t=>local(t).replace('T',' ').replaceAll('-','.')
const key='jiangAn-meet24-cloud-v1'
const guest=location.hash.startsWith('#join/')
const home=location.origin+location.pathname
const joinUrl=()=>home+'#join/'+a.id
const qr=()=> 'api/qr/'+a.id
const picture=()=> 'api/art/'+a.id
let a=null,page=1,hosts=[],ticket='',busy=false,offset=0,loading=false
const now=()=>Date.now()+offset
let noticeTimer
function say(msg,timeout=5200){
 clearTimeout(noticeTimer);$('notice').textContent=msg
 if(timeout)noticeTimer=setTimeout(()=>$('notice').textContent='',timeout)
}
function save(name,body,type='text/plain'){
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob([body],{type:type+';charset=utf-8'}));link.download=name;link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),3000)
}
async function api(action,data){
 const r=await fetch('api/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
 const j=await r.json().catch(()=>({}))
 if(!r.ok)throw Object.assign(new Error(j.error||'网络暂时不可用，请稍后重试'),{code:r.status})
 return j
}
function credentials(id=a.id){
 if(guest)return {id,ticket}
 const host=hosts.find(h=>h.id===id)
 if(!host)throw Error('请在创建活动的浏览器中管理')
 return {id,secret:host.secret}
}
function remember(){localStorage.setItem(key,JSON.stringify(hosts))}
// Align operational advice with nickname-only registration and host check-in.
function workflow(text){
 return text.replace(/扫码签到/g,'报代号，由主办方签到')
  .replace(/(?:短信|微信|电话)通知(?:预约者|参与者|报名者|来宾)?/g,'在原招募渠道发布公告')
  .replace(/日落时间[0-9]{1,2}[:：][0-9]{2}(左右)?/g,'日落时间')
}
function adopt(event){
 event.duration=event.duration||90
 if(event.plan){
  event.plan.rawTasks=event.plan.steps.map(step=>step[1])
  if(!event.plan.planRevision)event.plan.intro=event.plan.intro.replace(/\d+\s*(?:组家庭|户家庭|对亲子|个家庭)/g,event.limit+' 人')
 }
 if(event.plan){
  event.plan.steps=event.plan.steps.map(([role,task])=>[role,workflow(task)])
  if(!event.plan.planRevision)event.plan.backup=workflow(event.plan.backup)
 }
 a=event;offset=a.now-Date.now()
}
async function openHost(id,i=2){
 try{
  adopt(await api('read',credentials(id)))
  hosts=[hosts.find(h=>h.id===id),...hosts.filter(h=>h.id!==id)];remember()
  go(i)
 }catch(err){
  if([403,404].includes(err.code)){
   hosts=hosts.filter(h=>h.id!==id);remember()
   if(a?.id===id)a=null
   go(1)
  }
  throw err
 }
}
async function create(){
 const data={...extraData(),staffing:v('staffing'),name:v('n'),place:v('p'),time:Date.parse(v('t')+':00+08:00'),limit:Number(v('l'))}
 if(!data.name||!data.place||!(data.time>now())||!Number.isInteger(data.limit)||data.limit<1||data.limit>300)
  throw Error('请填写主题、地点、未来时间和 1 至 300 人的名额')
 const secret=rand(32)
 const b=$('create')
 b.disabled=true;b.textContent='正在生成策划案与邀请文案…';b.classList.add('spinner')
 $('menu').inert=$('screen').inert=true
 const start=Date.now()
 const interval=setInterval(()=>b.textContent='正在生成策划案与邀请文案 · '+Math.floor((Date.now()-start)/1000)+' 秒',1000)
 try{
  const {id}=await api('create',{...data,secret})
  hosts.unshift({id,secret,name:data.name,time:data.time});remember()
  try{sessionStorage.removeItem(draftKey)}catch{}
  await openHost(id);say('策划案已生成，现在就能分享报名海报。')
 }finally{
  clearInterval(interval);b.disabled=false;b.classList.remove('spinner')
  b.textContent='生成策划案与海报';$('menu').inert=$('screen').inert=false
 }
}
const presets=[['江岸街角 · 老建筑速写会','黎黄陂路街区集合点'],['汉剧水袖体验课','江岸区文化馆大厅'],['江滩落日读诗会','汉口江滩江汉门入口']]
function workspace(){
 const first=presets[0],dt=local(now()+86400000).slice(0,10)+'T14:30'
 const list=hosts.length?'<div class="library"><h2>我的活动</h2><small>仅此浏览器可管理，请保留浏览数据。</small><div id="history">'+hosts.map(h=>'<button data-act="open'+h.id+'"><span>'+e(h.name)+'<small>'+fmt(h.time)+'</small></span> ↗</button>').join('')+'</div></div>':''
 return '<div class="desk"><div class="welcome"><img src="cover.jpg" alt="黎黄陂路街角速写插画">'+
 (list||'<div class="welcomeText"><span class="eyebrow">江岸文化共创计划</span><h1>在江岸，办一场<br>自己的文化活动。</h1><p>输入活动主题，安排人员、核算费用，生成可扫码报名的海报。</p></div>')+
 '</div><section class="creator"><div class="row"><h2>新建活动</h2><span class="badge" id="durationBadge">免费预约 · 90 分钟</span></div>'+
 '<form id="new"><label>活动主题<input id="n" required maxlength="32" placeholder="写下你想办的活动" value="'+first[0]+'"></label>'+
 '<div class="chips">'+['老建筑速写','汉剧体验','江滩读诗'].map((s,i)=>btn(s,'preset'+i)).join('')+'</div>'+
 '<label>集合地点<input id="p" required maxlength="45" value="'+first[1]+'"></label><div class="split">'+
 '<label>开始时间 <small>北京时间</small><input id="t" required type="datetime-local" value="'+dt+'"></label>'+
 '<label>名额<input id="l" inputmode="numeric" required type="number" min="1" max="300" value="20"></label></div>'+
 '<label class="staffHint">人员安排与费用 <small>选填</small><input id="staffing" maxlength="150" placeholder="如讲师 1 人 300 元，志愿者 2 人"></label>'+
 extraFields()+'<button class="primary wide" id="create" type="submit">生成策划案与海报</button></form>'+
 '<small>先出方案和报名海报，AI 插画在后台绘制。</small></section></div>'
}
function markPreset(){
 document.querySelectorAll('.chips button').forEach((button,i)=>{
  button.setAttribute('aria-pressed',v('n')===presets[i][0]&&v('p')===presets[i][1])
 })
}
function copy(){
 return a.name+'\n'+a.copy+'\n\n'+fmt(a.time)+'（北京时间） · '+a.duration+' 分钟\n集合地点　'+a.place+(publicLines().length?'\n'+publicLines().join('\n'):'')+'\n免费预约 · 限 '+a.limit+' 人\n报名链接　'+joinUrl()
}
function heading(){
 return '<span class="eyebrow">江岸文化活动　 /　 '+a.limit+' 人 · '+a.duration+' 分钟</span><h1>'+e(a.name)+'</h1><p>'+fmt(a.time)+'　·　'+e(a.place)+'</p>'
}
function shareButtons(){
 return '<div class="actions">'+btn('复制报名链接','link','primary')+'<a class="button" href="'+joinUrl()+'" target="_blank" rel="noopener">预览报名页 ↗</a></div>'
}
function qrBox(){
 return '<div class="shareCode"><img class="qr" src="'+qr()+'" alt="本场选手报名码"><div><h2>扫码报名</h2><small>选手可查看海报和报名，不显示名单。</small>'+shareButtons()+'</div></div>'
}
function drawing(){return ['pending','refreshing'].includes(a.art)}
function hasArt(){return ['ready','refreshing','kept'].includes(a.art)}
function artStatus(){
 const elapsed=a.artStarted?Math.max(0,Math.floor(((a.artEnded||now())-a.artStarted)/1000)):0
 if(drawing())return (hasArt()?'原海报仍可用，新插画绘制中':'简版海报可直接报名，AI 插画绘制中')+(elapsed?' · 已等 '+elapsed+' 秒':'')
 if(a.art==='failed')return '插画未生成，简版海报仍可用。'
 if(a.art==='kept')return '新插画生成失败，已保留原图。'
 return 'AI 插画已生成'+(elapsed?' · 用时 '+elapsed+' 秒':'')+'，重新打开无需等待生成。'
}
function posterBlock(){
 return '<button type="button" id="zoomPoster" aria-label="放大查看完整活动海报" disabled><span class="spinner">正在加载海报</span><img id="poster" hidden alt="'+e(a.name)+' · 活动海报"></button>'
}
function artBlock(){
 return posterBlock()+'<p class="artState muted" id="artState">'+e(artStatus())+'</p><div class="actions posterActions"><a id="download" hidden class="primary button" download="沿江会客厅-活动海报.png">'+(hasArt()?'下载高清海报':'下载简版海报')+'</a>'+
 (drawing()?'':hasArt()?btn('重绘插画','redraw'):btn('重试插画','retry'))+'</div>'
}
function posterPage(){
 return '<div class="cols sharePage"><div id="art">'+artBlock()+'</div><div><section>'+qrBox()+'</section>'+
 box('邀请文案','<p>'+e(a.copy)+'</p><small>复制时自动附上时间、地点和报名链接。</small><div class="actions">'+btn('复制完整文案','copy')+btn('保存文案','text')+'</div>')+'</div></div>'
}
let rendered=null
function revealPoster(target,src){
 if(!target.isConnected)return
 target.src=src
 target.hidden=false
 const zoom=$('zoomPoster')
 zoom.disabled=false
 zoom.querySelector('span').remove()
 zoom.onclick=()=>{
  $('largePoster').src=src
  $('lightbox').showModal()
 }
 const link=$('download')
 if(link){link.href=src;link.hidden=false}
}
function showPoster(){
 poster().catch(()=>{
  const trigger=$('zoomPoster')
  if(!trigger||!trigger.disabled)return
  trigger.disabled=false
  const label=trigger.querySelector('span')
  label.className='';label.textContent=a.name+'\n'+fmt(a.time)+'\n'+a.place+'\n\n海报暂未加载，点此重试'
  trigger.onclick=()=>{trigger.disabled=true;label.className='spinner';label.textContent='重新加载中';showPoster()}
 })
}
function loadImage(url){
 return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(Error('海报图片加载失败，请刷新重试'));im.src=url})
}
async function poster(){
 const target=$('poster')
 if(!target)return
 const version=a.id+'-'+(hasArt()?a.artVersion||'original':'basic')
 if(rendered?.version===version)return revealPoster(target,rendered.src)
 const [art,code]=await Promise.all([hasArt()?loadImage(picture()):null,loadImage(qr())]).catch(err=>{
  if(target.isConnected)throw err
  return []
 })
 if(!target.isConnected)return
 const c=document.createElement('canvas');c.width=1080;c.height=1440
 const g=c.getContext('2d'),ink='#173b36',red='#a53923'
 g.fillStyle='#fff8e7';g.fillRect(0,0,1080,1440)
 function draw(s,x,y,size,color=ink,width=958,strong=false){
  g.fillStyle=color;g.font=(strong?'700 ':'')+size+'px "Songti SC","Microsoft YaHei",sans-serif'
  g.fillText(s,x,y,width)
 }
 function lines(s,n){let ar=Array.from(s);return [ar.slice(0,n).join(''),ar.slice(n).join('')]}
 draw(a.organizer||'沿江会客厅   /   JIANG’AN',58,76,34,red,750,true)
 draw('免费预约',850,76,36,red,192,true)
 const length=Array.from(a.name).length
 const boundary=Array.from(a.name).findIndex((s,i)=>i>=4 && i<=14 && length-i<=14 && '（(·｜—'.includes(s))
 const title=lines(a.name,length<=12?12:boundary>0?boundary:Math.ceil(length/2))
 title.forEach((s,i)=>draw(s,54,length<=12?215:172+i*86,length>24?64:84,ink,970,true))
 const top=length<=12?270:310,h=960-top
 if(art){
 const scale=Math.max(1080/art.width,h/art.height)
 g.save();g.beginPath();g.rect(0,top,1080,h);g.clip()
 g.drawImage(art,(1080-art.width*scale)/2,top+(h-art.height*scale)/2,art.width*scale,art.height*scale);g.restore()
 }else riverPrint(g,top,h)
 draw(a.slogan,55,1044,44,red,680,true)
 draw(fmt(a.time)+'  ·  '+a.duration+' 分钟',55,1131,41,ink,680,true)
 const loc=lines(a.place,Math.max(15,Math.ceil(Array.from(a.place).length/2)))
 loc.forEach((s,i)=>draw(s,56,1205+i*53,37,ink,680))
 draw('限 '+a.limit+' 人   /   北京时间   /   AI 辅助设计',55,1361,31,red,698)
 g.imageSmoothingEnabled=false;g.drawImage(code,768,997,280,280)
 draw('扫码报名',824,1336,40,ink,200,true)
 rendered={version,src:c.toDataURL('image/png')}
 revealPoster(target,rendered.src)
}

// Immediate printable alternate while the commissioned illustration is in flight.
function riverPrint(g,top,h){
 g.save();g.translate(0,top);g.scale(1,h/650)
 g.fillStyle='#f0c78d';g.fillRect(0,0,1080,650)
 g.fillStyle='#bd4125';g.beginPath();g.arc(737,235,169,0,Math.PI*2);g.fill()
 g.fillStyle='#224a44'
 for(let i=0;i<22;i++){
  const x=i*54,y=350-Math.round(42+30*Math.cos(i*1.3)+100*Math.cos(i*.15)**4)
  g.fillRect(x,y,53,365-y)
  if(i%3===0){g.beginPath();g.moveTo(x,y);g.lineTo(x+26,y-22);g.lineTo(x+53,y);g.fill()}
  g.fillStyle='#efc984'
  for(let j=0;j<3;j++)g.fillRect(x+9+13*j,y+15,6,13)
  g.fillStyle='#224a44'
 }
 g.fillRect(250,121,62,242);g.fillRect(257,86,48,39)
 g.beginPath();g.moveTo(252,86);g.lineTo(281,30);g.lineTo(310,86);g.fill()
 g.fillStyle='#ffebbb';g.beginPath();g.arc(281,152,18,0,Math.PI*2);g.fill()
 g.fillStyle='#173b36';g.fillRect(0,360,1080,290)
 for(let j=0;j<20;j++){
  const y=370+j*14
  g.fillStyle=j%3?'#47756a':'#c1a167'
  for(let i=0;i<7;i++)g.fillRect((i*191+j*53)%1100,y,30+(j+i)%7*16,3)
  g.fillStyle='#f6b75f';g.fillRect(620+42*Math.cos(j*5),y,160+64*Math.sin(j),5)
 }
 g.fillStyle='#ffedbc';g.beginPath();g.moveTo(165,493);g.lineTo(500,493);g.lineTo(443,532);g.lineTo(196,532);g.fill()
 g.fillRect(222,451,211,36);g.fillRect(256,422,133,25)
 g.fillStyle='#b74026';g.fillRect(288,390,27,32)
 g.fillStyle='#193d39'
 for(let i=0;i<11;i++)g.fillRect(231+i*18,460,10,14)
 g.restore()
}
