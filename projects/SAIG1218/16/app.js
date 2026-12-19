const moods=['暖心派','行动派','元气派'],styles=[['想请你帮个忙，','辛苦你啦。'],['事项：','。完毕。'],['扑通！','，冲呀！']],answers=['按时可接','晚半小时','无法接单']
const diary=(a,b,task,time,mode)=>{
 const sound=(m,s)=>styles[m][0]+s+styles[m][1]
 const mins=Number(time.slice(0,2))*60+Number(time.slice(3))+30,later=(mins>=1440?'次日 ':'')+String(Math.floor(mins/60)%24).padStart(2,'0')+':'+String(mins%60).padStart(2,'0')
 let end=mode===0?time:mode===1?later:'未约定'
 const log=[sound(a,'能在 '+time+' 帮我'+task+'吗？'),sound(b,['时间合适，我能接','赶不上，改到 '+later+' 行吗','我这次没有空，不能接单'][mode]),sound(a,['好，就按原计划','好，我接受改约','收到，我另作安排'][mode]),sound(b,mode===2?'这次没有约成':'记下了，约在 '+end)]
 let story='我请伙伴在 '+time+' '+task+'。'+['它刚好有空，我们约好 '+end+' 办这件事。','它赶不及，提议 '+end+'。我答应了新时间。','它没空，我们没约成，我准备另想办法。'][mode]
 return {a,b,task,time,mode,end,log,story}
}
const samples=[diary(0,1,'把书带到图书馆','15:20',0),diary(1,2,'搬两张画板','16:00',1),diary(2,0,'给社团取海报','09:30',2)]
let d=samples[0]
function select(id,arr,k){return '<select id="'+id+'">'+arr.map((x,i)=>'<option value="'+i+'" '+(i===k?'selected':'')+'>'+x+'</option>').join('')+'</select>'}
function start(){if(!v('task')||v('task').length>24||!v('time'))return say('请填写 1 至 24 字的事项和时间');d=diary(+v('a'),+v('b'),v('task'),v('time'),+v('mode'));go(2)}
function pic(){
let c=$('pic');if(!c)return;let x=c.getContext('2d')
x.fillStyle=['#fff1dc','#e4f3fa','#ffeded'][d.a];x.fillRect(0,0,1080,1350)
for(let [i,color] of ['#167792','#fd8c60'].entries()){x.save();x.translate(330+i*415,365);x.scale(i?-1:1,1);x.fillStyle=color;x.beginPath();x.moveTo(-180,10);x.lineTo(-245,-64);x.lineTo(-225,32);x.lineTo(-250,105);x.lineTo(-150,52);x.bezierCurveTo(-85,168,170,152,180,32);x.lineTo(211,15);x.lineTo(181,1);x.bezierCurveTo(161,-132,20,-126,-55,-98);x.lineTo(-126,-156);x.lineTo(-110,-75);x.closePath();x.fill();x.fillStyle='#173044';x.beginPath();x.arc(99,-14,11,0,7);x.fill();x.restore()}
x.fillStyle='#163850';x.font='bold 40px system-ui';x.fillText('潮汐邮局    /    '+moods[d.a]+' × '+moods[d.b],82,106);x.font='bold 69px system-ui';x.fillText(['一拍即合','慢半拍也没关系','下回见'][d.mode],80,665);x.font='45px system-ui';let s='',y=795;for(let ch of d.story){if(x.measureText(s+ch).width>896){x.fillText(s,82,y);y+=76;s=''}s+=ch}x.fillText(s,82,y);x.font='32px system-ui';x.fillText('豚豚日记     /     协商记录  ·  尚未履约',82,1260)
}
async function share(){
 pic();const blob=await new Promise(r=>$('pic').toBlob(r))
 const files=[new File([blob],'日记.png',{type:'image/png'})]
 if(!navigator.canShare?.({files})){say('浏览器不支持系统分享，改为下载。');return download()}
 try{await navigator.share({files})}catch(err){say('已取消或未能分享')}}
function download(){pic();let a=document.createElement('a');a.download='豚豚日记.png';a.href=$('pic').toDataURL();a.click()}
function view(i){
if(i===1)return '<div class="cols">'+box('给豚豚一件事',field('需要伙伴做什么','task',d.task)+field('希望时间','time',d.time,'time')+'伙伴状态'+select('mode',answers,d.mode))+box('你们怎么说话？','我的性格'+select('a',moods,d.a)+'伙伴性格'+select('b',moods,d.b)+'<p>暖心派会道谢，行动派直奔主题，元气派热情回应。</p>'+btn('开始商量 →','start()','primary'))+'</div>'
if(i===2)return box('两只豚的对话',d.log.map((x,j)=>line('<mark>'+(j%2?'伙伴':'我')+' · '+moods[j%2?d.b:d.a]+'</mark>　'+e(x))).join('')+btn('整理日记','go(3)','primary'))
if(i===3)return stats({'原计划':d.time,'协商结果':d.end,'记录条数':4})+box('今天的互助小记','<p>'+e(d.story)+'</p>'+btn('看分享图','go(4)','primary'))
if(i===4){setTimeout(pic);return box('原创分享卡','<div class="cols"><canvas id="pic" style="width:100%;max-width:395px" width="1080" height="1350"></canvas><div>确认内容后可选择系统分享或下载。<p>'+btn('分享图片','share()')+btn('下载图片','download()','primary')+'</p></div></div>')}
return '<div class="cols">'+samples.map((x,j)=>box(moods[x.a],'<p>'+x.story+'</p>'+btn('回看协商','d=samples['+j+'];go(2)'))).join('')+'</div>'}
