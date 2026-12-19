const $=s=>document.querySelector(s)
const icons={
 bell:'M2 19h20M4 16a8 8 0 1 1 16 0H4ZM12 8V5M10 5h4M7 13q1-2 3-2',
 phone:'M5 3h4l2 5-3 2q2 5 6 6l2-3 5 2v4q0 3-5 2Q5 18 3 8Q2 3 5 3Z',
 pin:'M12 22Q4 14 4 9a8 8 0 1 1 16 0q0 5-8 13ZM15 9a3 3 0 1 1-6 0a3 3 0 1 1 6 0',
 globe:'M22 12a10 10 0 1 1-20 0a10 10 0 1 1 20 0ZM2 12h20M12 2q-8 10 0 20q8-10 0-20',
 clear:'M3 11a9 9 0 1 1 2 7M3 4v7h7',
 key:'M14 14a6 6 0 1 0-4-4l-8 8v4h4v-3h3v-3h3ZM17 7h.1',
 cup:'M3 9h14v5a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6ZM17 10h2a3 3 0 0 1 0 6h-2M6 3v2M10 2v3M14 3v2M2 22h17',
 wifi:'M2 8q10-9 20 0M5 12q7-7 14 0M8 16q4-4 8 0M12 20v.2',
 train:'M5 5q0-3 7-3t7 3v10q0 3-3 3H8q-3 0-3-3ZM5 11h14M12 3v8M9 15h.1M15 15h.1M9 18l-4 4M15 18l4 4',
 house:'M2 9l10-6 10 6H2ZM5 12v6M10 12v6M14 12v6M19 12v6M2 21h20',
 next:'M9 5l7 7-7 7', arrow:'M12 20V4M4 12l8-8 8 8',
 lock:'M6 9h12v12H6ZM8 9V6a4 4 0 1 1 8 0v3M12 14v2',
 book:'M12 6Q7 3 2 5v14q5-2 10 1q5-3 10-1V5q-5-2-10 1v14',
 qr:'M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h3v3h4v4M14 21h2M21 14v1'
}
const icon=id=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="'+icons[id]+'"/></svg>'
const choices=[
 ['key','入住退房','最早几点能入住？','Your stay','When can I check in?'],
 ['cup','早餐时间','周末早餐到几点？','Breakfast','When is breakfast served?'],
 ['wifi','酒店设施','有免费 Wi-Fi 吗？','Amenities','Is Wi-Fi free?'],
 ['train','出行交通','地铁怎么到酒店？','Getting here','Which metro stop is closest?'],
 ['pin','附近逛逛','周边哪里适合散步？','Explore Hankou','Where can I go for a stroll?'],
 ['house','百年往事','这栋楼是谁建的？','House history','Who built this place?']
]
let en=false,busy=false,turns=loadChat(),controller,serial=turns.length
const t=(a,b)=>en?b:a
function elem(tag,cls,content,parent){
 const el=document.createElement(tag);el.className=cls;el.textContent=content;parent.append(el);return el
}
function labels(){
 document.documentElement.lang=t('zh-CN','en')
 $('#title').innerHTML=t('你好，汉口。','Hello, Hankou.')
 $('#tagline').textContent=t('Welcome to Bagong House.','欢迎来到巴公房子。')
 $('.address').innerHTML=icon('pin')+t('武汉市江岸区洞庭街 73 号','73 Dongting St · Wuhan')
 $('#assistant').textContent=t('住客助手','Guest assistant')
 $('#clear').title=t('清空对话','Clear chat')
 $('#clear').innerHTML=icon('clear')+'<span>'+$('#clear').title+'</span>'
 $('#switch').innerHTML=icon('globe')+t('English','中文')
 $('#bell').innerHTML=icon('bell')
 $('h2').textContent=t('今天想了解什么？','How can I help?')
 $('#sub').textContent=t('试试问“周末早餐到几点？”或“发张地铁路线图”。','Try “What time is breakfast?” or “Show me a metro map.”')
 $('#tiles').replaceChildren()
 for(const [ic,z,q,e,r] of choices){
  let b=elem('button','topic','',$('#tiles'))
  b.innerHTML=icon(ic)+'<div><b>'+t(z,e)+'</b><small>'+t(q,r)+'</small></div>'+icon('next')
  b.onclick=()=>ask(t(q,r))
 }
 $('#contact .dial').innerHTML=icon('phone')+t('致电前台','Call reception')
 $('#number').innerHTML=icon('qr')+'+86 27 5932 5588'
 $('#number').title=t('扫码拨号与号码来源','Scan to call · Source')
 $('input').placeholder=t('问问早餐、寄存或巴公房子的故事…','Ask about breakfast, bags or the house…')
 $('input').setAttribute('aria-label',t('输入你的问题','Ask a question'))
 $('#send').innerHTML=icon('arrow')
 $('#send').setAttribute('aria-label',t('发送','Send'))
 $('#notice').innerHTML=icon('lock')+t('请勿输入个人信息 · 本页保留最近 160 问，昵称仅本页有效 · 可调用模型','No personal data. This tab keeps 160 questions. SAIG may process them.')+' <a target="_blank" href="./guide.html">'+t('住客须知','Guide')+'</a>'
 $('#desk').textContent=t('联系酒店前台','Contact reception')
 $('#scan').textContent=t('用手机相机扫码拨号','Scan with your phone camera to dial')
 $('#explain').textContent=t('酒店公开电话，请接通后要求转前台。','This is the hotel’s main number. Ask for reception.')
 $('#phoneSource').textContent=t('号码来源 · 高德地图 ↗','Phone source · Amap ↗')
 render()
}
function render(){
 const log=$('#history')
 log.replaceChildren()
 $('#home').hidden=!!turns.length
 $('#send').disabled=busy
 for(const turn of turns){
  const {q,data}=turn
  if(q)elem('div','user',q,log).id=turn.anchor
  const by=elem('div','by','',log)
  by.innerHTML='<span class="avatar">'+icon('bell')+'</span>'+t('住客助手','Guest assistant')
  if(!data){elem('small','','',by).textContent=t('正在查找资料…','Checking sources…');continue}
  const lang=turn.lang||data.lang
  const english=lang==='en'
  elem('small','',data.engine==='memory'?t('本次对话','This chat'):data.engine==='restored'?t('已恢复','Restored'):data.engine==='local'?t('本地资料匹配','Local lookup'):data.engine==='privacy'?t('隐私保护','Privacy'):data.engine,by)
  const body=elem('div','reply','',log)
  body.lang=lang
  for(const part of data.parts){
   renderFact(body,part,lang,turn)
   let refs=elem('div','sources','',body)
   const extra=['bags','checkin','checkout'].includes(part.id)?[...facts.bags.refs,...facts.checkin.refs]:[]
   for(const [z,e,url] of new Map([...extra,...part.refs].map(r=>[r[0],r])).values()){
    const a=elem('a','source',english?e:z,refs)
    a.href=url
    if(url.startsWith('#')){
     a.onclick=e=>{
      e.preventDefault()
      const target=document.getElementById(url.slice(1))
      if(target){
       target.scrollIntoView({block:'center'})
       target.animate([{outline:'3px solid #d2974e'},{outline:'3px solid transparent'}],1800)
      }
     }
    }else{a.target='_blank';a.rel='noreferrer noopener'}
    a.insertAdjacentHTML('afterbegin',icon('book'))
    a.append(' ↗')
   }
  }
  if(data.parts.some(p=>['desk','unknown','request','breakfast_location','availability'].includes(p.id))){
   const a=elem('a','dial',english?'Call reception':'致电前台',body)
   a.href='tel:+862759325588';a.insertAdjacentHTML('afterbegin',icon('phone'))
  }
  const tr=elem('button','translate',english?' 显示中文':' Read in English',body)
  tr.insertAdjacentHTML('afterbegin',icon('globe'))
  tr.onclick=()=>{turn.lang=english?'zh':'en';render()}
 }
}
function bottom(){$('#scroll').scrollTop=$('#scroll').scrollHeight}
const local=(privacy)=>({engine:privacy?'privacy':'local',lang:t('zh','en'),parts:[{
 id:privacy?'privacy':'unknown',
 zh:privacy?'请删除证件号码、联系方式等个人信息后再提问。本次内容没有发送。':'暂时无法连接助手，请重试或直接致电前台。',
 en:privacy?'Remove ID numbers and contact details, then try again. Nothing was sent.':'I couldn’t connect. Please try again or call reception.',
 refs:[['自拟住客须知 · 隐私与联系','Guest guide · Privacy & contact','./guide.html#privacy']]
}]})
async function ask(q){
 q=q.trim()
 if(!q||busy)return
 $('input').value=''
 const s=q.normalize('NFKC')
 const action=guestCore.profile(s)
 const block=!action&&sensitiveText(s)
 const history=guestTurns(turns)
 const last=history.findLast(t=>!t.profile)
 const anchor="guest-"+(++serial)
 const prev=last?.data.parts.map(p=>p.id)||[]
 const data=block?local(true):pictureReply(s,prev,t('zh','en'))||(action?guestCore.reply(action,history,anchor,t("zh","en")):recall(s,history,t('zh','en')))
 const turn={q:block?'':q,data,anchor,profile:action?.saved,no:(history.at(-1)?.no||0)+1}
 if(block)data.lang=replyLanguage(s,t('zh','en'))
 turns.push(turn);busy=!data
 if(turn.profile&&history.length>=questionLimit)turns=turns.slice(turns.indexOf(history[1]))
 render();bottom()
 if(data){
  if(!block&&data.engine==='local'){saveChat(turns);document.getElementById(turn.anchor)?.scrollIntoView({block:'start'})}
  if(data.engine==='memory'&&data.parts.length>2)document.getElementById(turn.anchor)?.scrollIntoView({block:'start'})
  return
 }
 const req=controller=new AbortController()
 try{
  turn.data=await answerPublic(s,prev,t('zh','en'),req.signal)
  withBreakfastTime(turn,last)
 }catch{turn.data=local(false)}
 finally{
  if(controller===req){
   busy=false
   const rows=guestTurns(turns)
   if(rows.length>questionLimit)turns=turns.slice(turns.indexOf(rows[rows.length-questionLimit]))
   saveChat(turns);render();bottom()
   if($('#history .reply:last-child')?.offsetHeight>$('#scroll').clientHeight-100)document.getElementById(turn.anchor)?.scrollIntoView({block:'start'})
  }
 }
}
$('form').onsubmit=e=>{e.preventDefault();ask($('input').value)}
$('#clear').onclick=()=>{controller?.abort();controller=null;busy=false;clearChat();turns=[];$('input').value='';render()}
$('#switch').onclick=()=>{en=!en;for(let turn of turns)turn.lang=t('zh','en');labels();bottom()}
$('#number').onclick=()=>$('dialog').showModal()
$('#close').onclick=()=>$('dialog').close()
document.addEventListener('click',e=>{if(e.target.closest('#contact .dial,.reply .dial'))$('dialog').showModal()})
labels()
bottom()
