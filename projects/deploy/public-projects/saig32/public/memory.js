// Store only guest text and approved topic IDs in this tab. Never persist API payloads or model text.
const memoryKey='bagong:guest:v2'
const questionLimit=160
function sensitiveText(q){
 const s=q.normalize('NFKC')
 return /\d{6}|[a-z]{1,3}\d{5}|[0-9a-f]{20}|skcnact/i.test(s.replace(/[^\p{L}\p{N}]/gu,''))||
  /@|(?:护照|身份证|证件|passport|\bid\b).{0,24}(?:\d.*){2}|(?:我叫|我的名字是|我的房号是|我的手机号|my name is|my room number is|my phone number is)/i.test(s)
}
function guestTurns(turns){
 return turns.filter(x=>x.q&&x.data&&(x.profile||!['memory','privacy'].includes(x.data.engine)))
}
function saveChat(turns){
 const rows=guestTurns(turns).slice(-questionLimit).filter(t=>!t.profile).map(({q,data,lang,no})=>({
  q,no,ids:data.parts.map(p=>p.id),lang:lang||data.lang
 }))
 try{sessionStorage.setItem(memoryKey,JSON.stringify(rows))}catch{/* Tab storage may be disabled. */}
}
function loadChat(){
 try{
  const rows=JSON.parse(sessionStorage.getItem(memoryKey)||'[]')
  const restored=rows.slice(-questionLimit).filter(r=>typeof r.q==='string'&&r.q.length<=300&&!sensitiveText(r.q)
    &&Array.isArray(r.ids)&&r.ids.length>0&&r.ids.length<=4&&r.ids.every(k=>Object.hasOwn(facts,k)&&k!=='privacy'))
    .map((r,i)=>({q:r.q,no:Number.isSafeInteger(r.no)?r.no:i+1,anchor:'guest-'+(i+1),data:{lang:r.lang==='en'?'en':'zh',engine:'restored',parts:r.ids.map(id=>facts[id])}}))
  for(let i=0;i<restored.length;i++)withBreakfastTime(restored[i],restored[i-1])
  return restored
 }catch{return []}
}
function clearChat(){
 try{sessionStorage.removeItem(memoryKey)}catch{}
}
function quantity(s){
 const digits='零一二三四五六七八九'
 if(/^\d+$/.test(s))return Number(s)
 const n=s.replace('两','二')
 if(n.includes('十')){
  const [a,b]=n.split('十')
  return (a?digits.indexOf(a):1)*10+(b?digits.indexOf(b):0)
 }
 return digits.indexOf(n)
}
function recall(q,history,ui){
 const s=q.toLowerCase().replace(/[’]/g,"'").trim()
 const repeat=/你.{0,6}(说了?啥|说的什么|怎么回|怎么答|怎么说的|回答了什么)|再(说|讲|念|答|回答)一(次|遍|下)|重复.{0,6}(回答|答案)|没听清|没看清|repeat (that|your|the)|say that again|what did you (say|answer)|your (last|previous) (reply|answer)|answer (that|it) again/.test(s)
 const list=/哪些|些啥|些什么|那些|哪几|几[个条次句道]|多少|都问|都聊|都说|一共|汇总|总结|聊过|聊了|全部|所有|清单|历史|记录|列出|列一下|回顾|all my|my questions|questions (did|have)|how many|recap|summari[sz]e|history|so far|we (talk|discuss)|we've (talked|discussed)/.test(s)
 const seen=/我(有没(有)?|是不是|是否|曾经|刚才|之前|前面)?.{0,4}问过.{1,20}(吗|没|么)|did i (already |ever )?ask about|have i (already |ever )?asked (you )?about/.test(s)
 const intent=/我.{0,12}(问(过|了|的|你|啥|什么|些啥|哪|几)|提(了|过|的)|说(的|过|了|啥)|聊(过|了|的))|问(了|过)(啥|什么|哪些)|(?:刚才|刚刚|之前|先前|方才|前面|刚|上次).{0,9}(问题|聊了|聊过|问了|问的|问过|讲的|啥来着|那句)|(?:上上?|最初|第[零一二三四五六七八九十两\d]+|倒数第?[零一二三四五六七八九十两\d]+|最后|前[一二三四五六七八九十两\d]*|最近[一二三四五六七八九十两\d]*)(?:个|条|次|道|句|轮|几个)?(?:提问|问题|问的|说的|问了|问啥|问什么|我问)|(?:聊天|对话|提问|问答)(记录|历史|总结)|(?:我们|咱们|咱俩).{0,6}(聊|谈|说)(过|了|的|啥)|我.{0,7}(上一句|上句|刚才|第一个).{0,6}(内容|什么|啥)|之前的提问|what.{0,35}\b(i|we)\b.{0,25}\b(ask\w*|said|say|talk\w*|discuss\w*|type\w*)\b|what (?:have )?i've asked|my (?:\w+ ){0,4}(question|message|query|prompt)s?\b|(?:chat|conversation|question) history|(?:repeat|recap|summari[sz]e).{0,20}(chat|conversation|earlier|questions)|what were we talking|what was i asking|remind me what|what did i just ask|what have we covered|what were my queries|what was the (last|previous|first) question|remember (?:what|my) (?:i |we )?(asked|said|discussed)|how many.*(ask|questions)|^(?:recap|上一个|上上个|再上一个|上句|上上句)[?？。!！呢]*$/.test(s)
 if(!repeat&&!seen&&!intent)return null
 // “我想问一下早餐” is a new question, not a request to recall.
 if(!repeat&&!seen&&/我(想|要|可以|能|来|再|正想).{0,3}问|我问(一下|下|个|句|你个|你一下)|^我问你(?!的|过|啥|什么|哪些)|can i ask|what (can|should|could) i ask/.test(s))return null
 const lang=replyLanguage(q,ui)
 const make=(zh,en,refs=[['住客须知 · 对话记忆','Guest guide · Chat memory','./guide.html#privacy']])=>({id:'memory',zh,en,refs})
 const result=(...parts)=>({lang,engine:'memory',parts})
 if(!history.length)return result(make('这次对话里还没有更早的住客问题。我只能回顾当前标签页里保留的内容。','There are no earlier guest questions in this chat. I can only recall what’s kept in this tab.'))
 let rows=history
 const topics=matchGuest(s,[]).filter(k=>!['unknown','help','history'].includes(k))
 if(/楼史|楼的历史|building history|house history/.test(s))topics.push('history')
 if(topics.length&&(seen||/关于|问过.*(那|吗)|about|regarding/.test(s))){
  rows=rows.filter(x=>x.data.parts.some(p=>topics.includes(['weekday','weekend'].includes(p.id)?'breakfast':p.id)))
  if(!rows.length)return result(make('当前保留的对话里没有找到关于这件事的提问。','I couldn’t find a question about that in this chat.'))
 }
 const nth=s.match(/第([一二三四五六七八九十两\d]+)/)
 const rank=s.match(/\b(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|\d+(?:st|nd|rd|th))\b/)
 const count=s.match(/(?:最近|最后|前|上)([一二三四五六七八九十两\d]+)(?:个|句|道|条|次|轮)/)
 const amount=s.match(/(?:last|first|previous) (two|three|four|five|\d+) (?:questions|messages)/)
 let selected
 if(count||amount){
  const n=count?quantity(count[1]):Number(amount[1])||['zero','one','two','three','four','five'].indexOf(amount[1])
  selected=/^前|first /.test(s)?rows.slice(0,n):rows.slice(-n)
 }else if(nth||rank){
  const n=nth?quantity(nth[1]):parseInt(rank[1])||['zero','first','second','third','fourth','fifth','sixth','seventh','eighth','ninth','tenth'].indexOf(rank[1])
  selected=[/倒数|to last|from (the )?end/.test(s)?rows.at(-n):rows===history?rows.find((r,i)=>(r.no??i+1)===n):rows[n-1]]
 }else if(/上上|再上一个|前一个的前一个|before (that|last|the last)|two questions ago/.test(s))selected=[rows.at(-2)]
 else if(/最早|最开始|开头|起初|一开始|最初|first|at the beginning/.test(s))selected=[rows===history&&rows[0]?.no>1?null:rows[0]]
 else if(list&&!repeat)selected=rows
 else selected=[rows.at(-1)]
 if(!selected[0])return result(make('这次对话里只保留了 '+rows.length+' 条相关提问，没有找到你说的那一条。','I only have '+rows.length+' matching question(s) in this chat. That one is out of range.'))
 const quoted=selected.map(row=>{
  const i=row.no??history.indexOf(row)+1
  const ref=[['本次对话 · 第 '+i+' 问','This chat · Question '+i,'#'+row.anchor]]
  return make('第 '+i+' 问是“'+row.q+'”','Question '+i+' was “'+row.q+'”',ref)
 })
 if(repeat)return result(quoted[0],...selected[0].data.parts)
 if(selected.length>1||list&&!nth&&!rank)return result(make('找到了 '+selected.length+' 条提问，按先后顺序列在下面。','I found '+selected.length+' guest question(s), in order.',quoted[0].refs),...quoted)
 return result(...quoted)
}

// A short follow-up such as "那周一呢" inherits the time from the preceding breakfast question.
function breakfastTime(q){
 const m=q.toLowerCase().replace(/(?:星期|周|礼拜)[一二三四五六日天]/g," ").match(/(\d{1,2}|[一二三四五六七八九十]{1,2})\s*(?::|点|點|时)\s*(一刻|三刻|半|[一二三四五六七八九十]{1,3}|\d{1,2})?/)
 if(!m||/下午|晚上|p\.?m\b|几点到|至|到几点/.test(q.toLowerCase()))return null
 const h=quantity(m[1])
 const min=({'一刻':15,'三刻':45,'半':30})[m[2]]??quantity(m[2]||'0')
 return h>=0&&h<12&&min>=0&&min<60?h*60+min:null
}
function withBreakfastTime(turn,last){
 const {q,data}=turn
 const p=data.parts.find(p=>['breakfast','weekday','weekend'].includes(p.id))
 if(!p)return turn
 const time=breakfastTime(q)??(q.length<=45&&!/早餐|早饭|breakfast/i.test(q)?last?.mealTime:null)
 if(time==null)return turn
 turn.mealTime=time
 const text=String(Math.floor(time/60)).padStart(2,'0')+':'+String(time%60).padStart(2,'0')
 let z,e
 if(p.id==='breakfast'&&time>=600&&time<630){
  z=text+' 只有周末还在早餐时段。';e='At '+text+' am, you can still get breakfast on weekends only. '
 }else{
  const open=time>=420&&time<(p.id==='weekend'?630:600)
  z=text+(open?' 还在早餐供应时段。':time<420?' 还没开餐。':' 早餐已经结束了。')
  e='At '+text+' am, '+(open?'breakfast is still being served. ':time<420?'breakfast hasn’t started yet. ':'breakfast is already over. ')
 }
 data.parts=data.parts.map(part=>part===p?{...part,zh:z+p.zh,en:e+p.en}:part)
 return turn
}
