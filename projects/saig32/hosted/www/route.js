const routeEndpoint = './api/route'
facts.availability={id:'availability',pattern:'(?!)',
 zh:'这里查不到实时剩余房间、房型和当晚价格，请致电前台确认。',
 en:'I cannot check live room availability or rates. Please call reception.',
 refs:facts.unknown.refs}
const patterns = Object.values(facts).map(f=>[f.id,new RegExp(f.pattern,'i')])

function replyLanguage(q,ui){
 if(/in english|用英[语文]|英文回答|英文说|^英[文语][呢？?]?$/i.test(q))return 'en'
 if(/cabb?ie|taxi|driver/i.test(q)&&!/[一-鿿]/.test(q))return 'en'
 if(/in chinese|用中文|中文回答|中文说|[一-鿿]/i.test(q))return 'zh'
 if(/^wi[ -]?fi[ ?!！。？]*$/i.test(q))return ui
 return /[a-z]/i.test(q)?'en':ui
}

function matchGuest(q,prev){
 if(/转人工|找真人|human please|real person|转前台/i.test(q))return ['desk']
 const ids=new Set(patterns.filter(([k,re])=>re.test(q)).map(([k])=>k))
 if(ids.size>1){
  ids.delete('help')
  if(ids.size>1)ids.delete('desk')
 }
 if(ids.has('checkout')&&/交钥匙|还钥匙|keys? back|return.*keys?/i.test(q))ids.delete('checkin')
 if(ids.has('gym'))ids.delete('late_arrival')
 if(ids.has('pets'))ids.delete('children')
 if(['late_arrival','international','pets'].some(k=>ids.has(k))||ids.has('request')&&/key|房卡/i.test(q))ids.delete('checkin')
 if(ids.has('airport_hankou'))ids.delete('metro')
 if(ids.has('breakfast_location')){
  if(!/when|time|how much|cost|free|included|weekend|weekday|几点|时间|周末|收费|含早/i.test(q))ids.delete('breakfast')
  if(!/taxi|hotel|酒店地址/i.test(q))ids.delete('address')
 }
 if((ids.has('breakfast')||ids.has('breakfast_location'))&&!/local|snack|street food|兰陵路/i.test(q))ids.delete('food')
 if(ids.has('request'))ids.delete('amenities')
 if(ids.size)return [...ids].slice(0,4)
 if(prev.length&&/呢|工作日|平常|平时|那天|周末|周[一二三四五六日]|几点|免费|多钱|英文|中文|what about|how about|weekend|weekday|sunday|saturday|monday|tuesday|wednesday|thursday|friday|free|how much|english|chinese/i.test(q))return [...prev]
 return ['unknown']
}

async function answerPublic(q,topics,ui,signal,offline=false){
 q=q.normalize('NFKC').trim()
 const lang=replyLanguage(q,ui)
 const fromCore=id=>({lang,engine:'Agent Core',parts:[facts[id]]})
 if(/^(?:嗨|你好[呀啊]?|您好|在吗|你是谁|你(?:有|会|能做|能帮我做|可以做)(?:什么|啥|哪些)(?:功能|事情|服务)?|你能干嘛|help|hi|hello|what can you do)[呀啊呢嘛吗？?！!。]*$/i.test(q))return fromCore('help')
 if(/(?:现在|今晚|今天|明天|目前|周末|当下).{0,10}(?:有房|空房|剩|房价|房态|几间|多少间|能订)|还剩.{0,5}间|还有.{0,5}房|房态|空房|余房|客房余量|rooms?.*(?:left|available|tonight)|availability|vacanc/i.test(q))return fromCore('availability')
 if(topics.length&&/^(?:请|再|改|换成|能不能|帮我|用)*(?:英文|英语|english)(?:呢|再?[说讲来]一[遍次]|怎么说| please)?[？?。!]*$/i.test(q)){
  return {lang:'en',engine:'Agent Core',parts:topics.map(id=>facts[id])}
 }
 if(/工作日|平日|weekday/i.test(q)&&/双休|周末|weekend/i.test(q)&&(/早|breakfast/i.test(q)||topics.some(k=>['weekday','weekend','breakfast'].includes(k))))return fromCore('breakfast')
 const prev=topics.filter(k=>k!=='privacy').map(k=>['weekday','weekend'].includes(k)?'breakfast':k)
 if(/房价|实时价格|room rates?/i.test(q))return fromCore('availability')
 let localIds=matchGuest(q.replace(/礼拜/g,'星期').replace(/撸(?:个|一下|会儿?)铁/g,'健身'),prev)
 if(/(?:包|行李|箱子).{0,4}(?:放|搁|存|寄).{0,6}(?:前台|这儿|你们|一会|一阵)/.test(q))localIds=['bags']
 if(prev.includes('breakfast')&&/^(?:那|换成)?(?:礼拜|星期|周)[一二三四五六日天][呢啊吗呀?？。! ]*$/.test(q))localIds=['breakfast']
 let ids=localIds,engine='local'
 const personal=/[\p{N}@]|证件|身份证|护照|passport|\bid\b|sk-cnact|https?:/iu.test(q)
 if(!offline&&!personal&&!/转人工|找真人|human please|real person|转前台/i.test(q)){
  const timer=new AbortController()
  const cancel=()=>timer.abort()
  signal.addEventListener('abort',cancel,{once:true})
  const timeout=setTimeout(cancel,8500)
  try{
   const res=await fetch(routeEndpoint,{method:'POST',headers:{'Content-Type':'application/json'},credentials:'omit',referrerPolicy:'no-referrer',body:JSON.stringify({q,prev}),signal:timer.signal})
   if(res.ok){
    const data=await res.json()
    const clean=data.ids.filter(k=>Object.hasOwn(facts,k)&&k!=='privacy').slice(0,4)
    if(clean.length&&!clean.includes('unknown')){
     ids=[...clean]
     for(const pair of [['bags','checkout'],['bags','checkin'],['breakfast_location','breakfast'],['checkin','checkout']]){
      if(pair.every(k=>localIds.includes(k)) && pair.some(k=>clean.includes(k)||k==='breakfast'&&clean.some(x=>['weekday','weekend'].includes(x)))){
       for(const k of pair)if(!ids.includes(k)&&!(k==='breakfast'&&ids.some(x=>['weekday','weekend'].includes(x))))ids.push(k)
      }
     }
     engine=data.core==='saig_core'?'Agent Core':'qwen3.8-flash'
     if(ids.includes('airport_hankou'))ids=ids.filter(k=>k!=='metro')
     if(ids.includes('request'))ids=ids.filter(k=>k!=='amenities')
    }
   }
  }catch{/* Keep the browser answer on timeout, loss of connectivity or quota errors. */}
  finally{clearTimeout(timeout);signal.removeEventListener('abort',cancel)}
 }
 const weekend=/周末|[期周拜][六日天]|weekend|saturday|sunday/i.test(q)
 const weekday=/工作日|[期周拜][一二三四五]|weekday|monday|tuesday|wednesday|thursday|friday/i.test(q)
 if(weekday!==weekend)ids=ids.map(k=>k==='breakfast'?(weekend?'weekend':'weekday'):k)
 return {lang,engine,parts:[...new Set(ids)].map(id=>facts[id])}
}
