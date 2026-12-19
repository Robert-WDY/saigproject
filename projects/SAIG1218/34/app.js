const $=id=>document.getElementById(id)
const commands=['查看排班','我的班次','学习培训','开始上岗','暂停工作','继续工作','结束上岗','查看结算','打开大字','关闭大字']
const days=Array.from('一二三四五六日'), shifts=['08–11','11–14','14–17','17–20'], names='青橙 栗子 松果 云朵 南风 星河 小麦 豆苗 橙花 晚晴 谷雨 晨光 闻溪 秋枫 新竹 海盐 叶舟 蓝莓 山茶 月白'.split(' ')
const workers=names.map((name,i)=>({name,days:days.map((_,d)=>(i+d)%7<5),times:shifts.map((_,s)=>[i%4,(i+1)%4].includes(s))}))
const week=new Date()
week.setHours(0,0,0,0); week.setDate(week.getDate()-(week.getDay()+6)%7)
function dayTime(d,t=0){let date=new Date(week);date.setDate(date.getDate()+d);date.setHours(t);return +date}
function date(d){const t=new Date(dayTime(d));return (t.getMonth()+1)+'/'+t.getDate()}
const key='yixi34.'+week.getTime()
let s=JSON.parse(localStorage.getItem(key))||{workers,trained:{},ledger:[],active:null,large:false}
let u=0,page=0
const person=()=>s.workers[u]
function plan(list){
 let load=list.map(()=>0),out=[]
 days.forEach((_,d)=>{
   const seat=Array(8).fill(-1)
   const sorted=list.map((_,i)=>i).filter(i=>list[i].days[d]).sort((i,j)=>load[i]-load[j]||((i+20-d*3%20)%20)-((j+20-d*3%20)%20))
   function assign(i,seen){
     for(let k=0;k<8;k++){
       if(seen.has(k)||!list[i].times[k>>1])continue
       seen.add(k)
       if(seat[k]===-1||assign(seat[k],seen)){seat[k]=i;return true}
     }
     return false
   }
   for(const i of sorted)assign(i,new Set())
   seat.forEach((id,k)=>{if(id>=0)load[id]++;out.push({d,t:k>>1,id,bot:1+k%2})})
 })
 return out
}
if(!s.roster)s.roster=plan(s.workers)
const label=r=>'周'+days[r.d]+' · '+date(r.d)+'　'+shifts[r.t]+' 时　'+r.bot+' 号机'
const own=()=>s.roster.filter(r=>r.id===u)
function save(){localStorage.setItem(key,JSON.stringify(s))}
function msg(t){$('msg').textContent=t}
function btn(a,text,main=false){return '<button data-a="'+a+'" class="'+(main?'primary':'')+'">'+text+'</button>'}
function metrics(list){return '<div class="metrics">'+list.map(([k,v])=>'<div class="metric">'+k+'<b>'+v+'</b></div>').join('')+'</div>'}
function overview(){
 const used=s.roster.filter(r=>r.id>=0).length
 return '<div class="row"><h1>'+date(0)+' – '+date(6)+' 一周排班</h1>'+btn('plan','按可用时段自动排班',true)+'</div>'+
 metrics([['已排班次',used+' / 56'],['待补岗位',56-used+' 个'],['我的班次',own().length+' 班']])+
 '<section><div class="row"><h2>双机值班表</h2><span class="tag">杏色标出 '+person().name+' 的班次</span></div><p>每天每人至多一班，每格依次为 1 号、2 号机。优先安排本周班次少的同事。</p><div class="scroll" tabindex="0" role="region" aria-label="横向滚动查看排班"><table aria-label="全周机器人排班"><thead><tr><th scope="col">日期</th>'+shifts.map(t=>'<th scope="col">'+t+' 时</th>').join('')+'</tr></thead><tbody>'+days.map((d,i)=>'<tr><th scope="row">周'+d+'　'+date(i)+'</th>'+shifts.map((_,j)=>'<td>'+s.roster.filter(r=>r.d===i&&r.t===j).map(r=>'<span class="'+(r.id===u?'mine':r.id<0?'vacant':'')+'"><span class="sr">'+r.bot+' 号机 </span>'+(r.id<0?'待补':names[r.id])+'</span>').join('')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div></section>'
}
function checkboxes(title,values,field){
 return '<fieldset><legend>'+title+'</legend>'+values.map((v,i)=>'<label><input type="checkbox" name="'+field+'" value="'+i+'" '+(person()[field][i]?'checked':'')+'> '+v+'</label>').join('')+'</fieldset>'
}
function mine(){
 return '<h1>'+person().name+' 的工作台</h1><div class="pair"><section><h2>我可以工作的时间</h2><p>每个勾选的工作日都适用以下时段。全部取消可申请本周不排班。</p>'+checkboxes('工作日',days.map(d=>'周'+d),'days')+checkboxes('可工作时段',shifts.map(t=>t+' 时'),'times')+btn('save','保存并重新排班',true)+'</section><section><h2>我的班次 · '+own().length+'</h2>'+(own().map(r=>'<div class="item">'+label(r)+'</div>').join('')||'<p>本周暂无排班，可调整可用时间。</p>')+'<p>培训状态　'+(s.trained[u]?'已完成':'尚未完成')+'</p>'+btn(s.trained[u]?'clock':'learn',s.trained[u]?'去上岗':'去培训',true)+'</section></div>'
}
function learn(){
 return '<h1>在线培训 · 远程值班</h1><div class="pair"><section><h2>上岗前的三次确认</h2><p>01　核对班次与机器人编号，确认画面、网络与控制响应正常。</p><p>02　移动前查看操作区域，如有人靠近或图像中断，立即停止操作并联系现场同事。</p><p>03　交班前确认设备已停稳，记录异常，结束计时并核对结算。</p></section><section><h2>'+person().name+' · 培训打卡</h2>'+(s.trained[u]?'<p>已通过　'+s.trained[u]+'</p>'+btn('clock','前往计时',true):'<fieldset><legend>画面突然中断，应该怎么办？</legend><label><input type="radio" name="answer" value="go"> 继续原动作</label><label><input type="radio" name="answer" value="stop"> 停止操作并联系现场同事</label></fieldset>'+btn('pass','提交答案并打卡',true))+'</section></div>'
}
function elapsed(a,now=Date.now()){return Math.min(10800000,a.ms+(a.start===null?0:Math.max(0,Math.min(now,a.end)-a.start)))}
const cents=ms=>Math.round(ms*3600/3600000)
const money=c=>'¥'+(c/100).toFixed(2)
function duration(ms){return [ms/3600000,ms/60000%60,ms/1000%60].map(x=>String(Math.floor(x)).padStart(2,'0')).join(':')}
function clock(){
 const a=s.active,logs=s.ledger.filter(r=>r.id===u)
 const picker='<label>选择已排班次 <select id="slot">'+own().map((r,i)=>'<option value="'+i+'">'+label(r)+'</option>').join('')+'</select></label><fieldset><legend>计时方式</legend><label><input type="radio" name="mode" value="demo" checked> 演练 · 可随时开始</label><label><input type="radio" name="mode" value="live"> 实际 · 限班内</label></fieldset>'+btn('start','开始上岗',true)
 const controls=a?(a.id===u?'<div class="actions">'+(a.start===null?btn('resume','继续工作'):btn('pause','暂停工作'))+(a.demo?btn('advance','演练加 15 分钟'):'')+btn('finish','结束上岗',true)+'</div>':'<p>'+names[a.id]+' 正在值班，请先切回该员工。</p>'):!s.trained[u]?btn('learn','请先完成培训'):!own().length?'<p>未排班，暂不可上岗。</p>':picker
 return '<h1>'+person().name+' · 计时结算</h1><div class="pair"><section><h2>上岗登记</h2>'+controls+'<p>演练与实际分别汇总。每小时 36 元，每段班次汇总有效毫秒后四舍五入到分。暂停不计费，最长三小时。</p></section><section class="dark"><h2>'+(a&&a.id===u?((a.demo?'演练':'实际')+' · '+(a.start===null?'暂停中':'工作中')):'当前未上岗')+'</h2><div id="timer" class="timer" role="timer">00:00:00</div><div id="fee"></div><small>'+(a&&a.id===u?label(a):'开始上岗后显示本班计时')+'</small></section></div><section><h2>本周结算明细</h2><p>'+[true,false].map(d=>(d?'演练':'实际')+'合计 '+money(logs.filter(r=>r.demo===d).reduce((v,r)=>v+r.fee,0))).join('　')+'</p>'+ (logs.map(r=>'<div class="item row"><span>'+(r.demo?'演练':'实际')+'　'+label(r)+'</span><b>'+duration(r.ms)+'　'+money(r.fee)+'</b></div>').join('')||'<small>本周暂无结算记录</small>')+'</section>'
}
function draw(text=''){
 $('user').value=u
 document.documentElement.classList.toggle('large',s.large)
 $('zoom').setAttribute('aria-pressed',s.large)
 document.querySelectorAll('nav button').forEach((b,i)=>{if(i===page)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')})
 $('main').innerHTML=[overview,mine,learn,clock][page]()
 msg(text);tick();$('main').focus({preventScroll:true})
}
function finish(){
 const a=s.active
 if(!a)return
 const ms=elapsed(a)
 s.ledger.unshift({...a,ms,fee:cents(ms),closed:Date.now()})
 s.active=null;save();draw('已结算 '+duration(ms)+'，'+money(cents(ms)))
}
function tick(){
 const a=s.active
 if(!a)return
 if(Date.now()>=a.end||elapsed(a)>=10800000)return finish()
 if(a.id===u&&$('timer')){$('timer').textContent=duration(elapsed(a));$('fee').textContent='预计 '+money(cents(elapsed(a)))}
}
function act(action){
 const a=s.active,now=Date.now()
 let note=''
 if(['save','plan'].includes(action)){
  if(a)return msg('请先结束当前班次，再调整排班。')
  if(action==='save')for(let k of ['times','days'])person()[k]=[...document.getElementsByName(k)].map(x=>x.checked)
  s.roster=plan(s.workers);note='排班已更新，空缺 '+s.roster.filter(r=>r.id===-1).length+' 个。'
 }else if(action==='clock')page=3
 else if(action==='learn')page=2
 else if(action==='pass'){
  if(document.querySelector('input[name=answer]:checked')?.value!=='stop')return msg('请再看第二项，选择正确操作。')
  s.trained[u]=new Date().toLocaleString('zh-CN');note='培训打卡成功'
 }else if(action==='start'){
  if(a||!s.trained[u]||!$('slot'))return msg('请先完成培训，在计时结算页选择已排班次。')
  const row=own()[+$('slot').value],demo=document.querySelector('input[name=mode]:checked').value==='demo'
  const begin=dayTime(row.d,8+3*row.t),end=begin+10800000
  if(!demo&&(now<begin||now>=end))return msg('当前不在该班次时段，请核对时间。')
  s.active={...row,demo,start:now,ms:0,end:demo?now+10800000:end};note='已开始上岗'
 }else{
  if(!a||a.id!==u)return msg('此员工当前未上岗。')
  if(action==='pause'&&a.start!==null){a.ms=elapsed(a,now);a.start=null;note='已暂停'}
  if(action==='resume'&&a.start===null){a.start=now;note='继续计时'}
  if(action==='advance'&&a.demo&&a.start!==null)a.ms+=900000
  if(action==='finish')return finish()
 }
 save();draw(note)
}
function voice(i){
 if(i<0||i>=commands.length)return msg(i===-2?'未检测到本机中文识别器或麦克风，请检查设备。':'未听清，请再试一次。')
 if([0,1,2,7].includes(i)){page=i===7?3:i;draw('已打开'+commands[i])}
 else if(i>=8){s.large=i===8;save();draw(commands[i])}
 else if(confirm('确定要'+commands[i]+'吗？'))act(['start','pause','resume','finish'][i-3])
}
$('commands').textContent=commands.join('　·　')
$('mic').onclick=async()=>{
 $('mic').disabled=true
 msg('本机听写中，请稍等两秒后说出一条指令。')
 try{
 const res=await fetch('/listen',{method:'POST',headers:{'X-Speech':'once'}})
 if(!res.ok)throw new Error()
 voice(await res.json())
 }catch{msg('请用 start.cmd 启动本机服务后使用语音。')}
 finally{$('mic').disabled=false}
}
$('zoom').onclick=()=>voice(s.large?9:8)
$('user').innerHTML=names.map((n,i)=>'<option value="'+i+'">'+String(i+1).padStart(2,'0')+'　'+n+'</option>').join('')
$('user').onchange=e=>{u=+e.target.value;draw('已切换至'+person().name)}
document.addEventListener('click',e=>{
 if(e.target.dataset.page!==undefined){page=+e.target.dataset.page;draw()}
 if(e.target.dataset.a)act(e.target.dataset.a)
})
window.addEventListener('storage',e=>{if(e.key===key&&e.newValue){s=JSON.parse(e.newValue);draw('已同步其他窗口的数据。')}})
save();draw();setInterval(tick,500)
