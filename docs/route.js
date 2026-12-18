const routeEndpoint = 'https://bagong-guest-saig32.fapcgtywfsmnl.chatgpt.site/api/route'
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
 const prev=topics.filter(k=>k!=='privacy').map(k=>['weekday','weekend'].includes(k)?'breakfast':k)
 const localIds=matchGuest(q,prev)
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
     ids=clean
     engine='qwen3.8-flash'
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
 return {lang,engine,parts:ids.map(id=>facts[id])}
}
