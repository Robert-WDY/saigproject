let now=()=>Date.now(),fmt=t=>new Date(t).toLocaleString('zh-CN',{hour12:false}),local=t=>new Date(t-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,16)
let demoAt=0;let a={name:'江岸街角 · 老建筑速写会',place:'黎黄陂路街区集合点',time:now()+86400000,limit:20},members=[{name:'小陶',in:true},{name:'舟舟',in:false}],alarm=0,notice='',review=''
function create(){let name=v('n'),place=v('p'),time=new Date(v('t')).getTime(),limit=+v('l')
if(!name||name.length>20||!place||place.length>25||!(time>now())||!Number.isInteger(limit)||limit<1||limit>300)return say('请填未来时间、20字以内主题、25字以内地点和1至300人名额')
if(members.length&&!confirm('新活动将清除当前活动的报名数据，确认？'))return
a={name,place,time,limit};members=[];notice=review='';demoAt=alarm=0;go(2,'新活动已创建')}
const copy=()=>a.name+'｜'+fmt(a.time)+'，相约'+a.place+'。'+theme()[0]+'，共90分钟。限'+a.limit+'人，免费预约，雨天请关注现场通知。'
const plan=()=>[['前一天','统筹','确认场地许可、天气与室内备选，分成 '+Math.ceil(a.limit/5)+' 个小组'],['提前30分钟','志愿者','摆放签到桌与指引牌，检查急救包，发放 '+a.limit+' 份观察卡'],['0–15分钟','主持人','签到、安全说明，介绍「'+a.name+'」创作方向'],['15–60分钟','小组长',''+theme()[1]+''],['60–85分钟','主持人',''+theme()[2]+''],['85–90分钟','后勤','清点人数、回收材料、离场复盘']]
function join(n,ok){
 if(!ok||!n||n.length>15||members.length>=a.limit||members.some(x=>x.name===n)||now()>=a.time)return false
 members.push({name:n,in:false});if(!alarm&&!notice)alarm=Math.max(now()+1000,a.time-1800000);return true
}
function register(){go(4,join(v('nick'),$('grant').checked)?'已报名 · 页面保留时自动提醒':'请核对授权、昵称、剩余名额和时间')}
function check(){if(demoAt&&now()>=demoAt){demoAt=0;say('演练 · 请到'+a.place+'集合。正式提醒仍有效')}if(alarm&&now()>=alarm){notice='活动即将开始 · '+a.name+' · 请到'+a.place+'集合';alarm=0;persist();say(notice);if($('due'))$('due').textContent=notice}}
alarm=a.time-1800000;setInterval(check,350)
function poster(){let c=$('art');if(!c)return;let g=c.getContext('2d')
g.fillStyle='#f8e9ca';g.fillRect(0,0,1080,1440);g.fillStyle='#a33f27';g.beginPath();g.arc(780,590,204,0,7);g.fill()
for(let i=0;i<10;i++){let h=182+(i*57)%275;g.fillStyle=['#924328','#392f2d','#b97739'][i%3];g.fillRect(i*112,1060-h,111,h);g.fillStyle='#f7e4a7';for(let j=0;j<3;j++)g.fillRect(i*112+j*33+12,1080-h,15,46)}
g.fillStyle='#392f2d';g.font='bold 54px system-ui';g.fillText('JIANG’AN   /   江岸会客厅',64,108);g.font='bold 86px system-ui';[[...a.name].slice(0,10).join(""),[...a.name].slice(10).join("")].forEach((l,i)=>g.fillText(l,64,260+i*108,945));g.font='44px system-ui';[fmt(a.time),a.place,'免费预约    /    限 '+a.limit+' 人    /    AI 辅助设计'].forEach((l,i)=>g.fillText(l,64,1160+94*i,945))}
function dl(){poster();let link=document.createElement('a');link.href=$('art').toDataURL();link.download='江岸活动.png';link.click()}
function summary(){let n=members.filter(x=>x.in).length;return a.name+' · '+fmt(a.time)+' · '+a.place+'\n报名 '+members.length+' 人，实到 '+n+' 人，到场率 '+(members.length?(100*n/members.length).toFixed(1)+'%':'暂无')+'。\n'+review}
function view(i){
 if(i===1)return '<div class="cols">'+box('策划一场活动',field('主题','n',a.name)+field('场地','p',a.place)+field('开始时间','t',local(a.time),'datetime-local')+field('名额','l',a.limit,'number')+btn('生成新活动','create()','primary'))+box('正在筹备',e(copy())+'<hr>已报名 '+members.length+' 人。当前名单只服务本场，生成新活动前请先导出复盘。')+'</div>'
 if(i===2)return box(e(a.name),plan().map(x=>line('<mark>'+x[0]+'</mark>　<b>'+x[1]+'</b>　'+e(x[2]))).join(''))+box('预算估算','场地按公益借用，纸笔每人 6 元，指引与应急物料 80 元。合计 ¥'+(6*a.limit+80))
 if(i===3){setTimeout(poster);return '<div class="cols">'+box('活动海报','<canvas width="1080" height="1440" style="width:100%;max-width:350px" id="art"></canvas>')+box('邀请文案',e(copy())+'<p>'+btn('下载海报','dl()','primary')+btn('保存文案',"save('邀请.txt',copy())")+'</p>')+'</div>'}
 if(i===4)return box('报名 · '+e(a.name),field('昵称或代号','nick')+'<label><input id="grant" type="checkbox" style="width:auto"> 同意仅用于本场签到与页面提醒</label>'+btn('报名','register()','primary')+btn('10 秒提醒演练',"demoAt=now()+10000;say('演练将在10秒后触发')")+btn('保存日程与提醒','calendar()')+'<p id="due">'+(alarm?'下次提醒 '+fmt(alarm):e(notice))+'</p>')+box('到场确认',members.map((x,j)=>line(e(x.name)+'　'+btn(x.in?'已到 · 撤销':'签到','members['+j+'].in=!members['+j+'].in;go(4)'))).join('')||'等第一位来宾')
 return box('活动小结','<p style="white-space:pre-line;overflow-wrap:anywhere" id="sum">'+e(summary())+'</p><label>观察记录和改进<textarea maxlength="350" oninput="review=this.value;persist();document.getElementById(&quot;sum&quot;).textContent=summary()">'+e(review)+'</textarea></label>'+btn('下载小结',"save('小结.txt',summary())",'primary')+btn('清空名单',"if(confirm('确认清空本场名单？')){members=[];demoAt=alarm=0;notice=review='';go(5,'名单与记录已清空')}"))
}
function theme(){
 if(/讲座|讲堂|论坛|分享|沙龙/.test(a.name))return ['来听江岸主题分享，带一个问题参加交流','主讲人结合「'+a.name+'」分三段讲解，志愿者收集问题卡','主持人抽题答疑，参与者写下一个新发现']
 if(/阅读|读书|朗诵|诗/.test(a.name))return ['请带一本书，分享一段喜欢的文字','领读人示范朗读，分组轮流读选段并讨论','每组推荐一段文字，整理共读书单']
 if(/手工|剪纸|非遗|制作/.test(a.name))return ['跟随示范动手制作，现场提供基础纸笔','老师展示工序，分组使用纸笔练习，专人看管工具','分享作品与制作心得，回收工具']
 if(/速写|写生|摄影|漫步|街拍/.test(a.name))return ['带上你的画本或相机，记录江岸街角','小组长带队观察街角，速写或拍摄，避开未授权人像','分组展出作品，记录每组一条发现']
 return ['带着你的江岸故事来交流','小组围绕「'+a.name+'」分享亲身经历，整理三条关键词','各组汇报并投票选出下次讨论主题']
}
function calendar(){
 const date=t=>new Date(t).toISOString().replace(/[-:]/g,'').slice(0,15)+'Z'
 const escapeCal=s=>s.replace(/([\\,;])/g,'\\$1').replace(/[\r\n]/g,' ')
 save('活动提醒.ics',['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//JiangAn//Meet//CN','BEGIN:VEVENT','UID:'+a.time+'@jiang-an.local','DTSTAMP:'+date(now()),'DTSTART:'+date(a.time),'DTEND:'+date(a.time+5400000),'SUMMARY:'+escapeCal(a.name),'LOCATION:'+escapeCal(a.place),'BEGIN:VALARM','TRIGGER:-PT30M','ACTION:DISPLAY','DESCRIPTION:活动即将开始','END:VALARM','END:VEVENT','END:VCALENDAR',''].join('\r\n'),'text/calendar')
}
const key='jiangAn-meet24-v1'
function persist(){try{sessionStorage.setItem(key,JSON.stringify({a,members,alarm,review,notice}))}catch{say('浏览器禁止暂存，刷新将清空。')}}
try{let data=JSON.parse(sessionStorage.getItem(key));if(data)({a,members,alarm,review,notice}=data)}catch{}
const showPage=go
go=(i,msg='')=>{showPage(i,msg);persist()}

