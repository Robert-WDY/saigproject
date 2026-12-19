// Client-only branch of the guest assistant. Profile text never goes to a model or to the server.
const guestCore=(()=>{
 const numbers='零一二三四五六七八九'
 function amount(s){
  if(/^\d+$/.test(s))return +s
  let total=0,v=0
  for(const c of s.replaceAll('两','二')){
   if(numbers.includes(c))v=numbers.indexOf(c)
   else{total+=(v||1)*({'十':10,'百':100,'千':1000}[c]||0);v=0}
  }
  return total+v
 }
 function profile(q){
  if(/证件|身份证|护照|电话|号码|手机|房号|密码|预订号|地址|邮箱|联系|@|\d{5}|[a-z]\d{4}|https?:|skcnact/i.test(q.replace(/[^\p{L}\p{N}@]/gu,'')))return null
  const saved={},fields=[]
  const parts=q.split(/[,，。!！；;]+/).map(s=>s.trim())
  const hypothetical=/假如|要是|如果|假设|举例|比如/.test(q)
  let foreign=false
  for(const s of parts){
   if(/(?:朋友|同事|同学|她|他|闺蜜)(?:的|叫|有|喜欢|预算|说)/.test(s)){foreign=true;continue}
   if(hypothetical||/[?？]|叫什么|叫啥|叫谁|怎么叫|别叫|不要叫|不用叫|喜.*(?:啥|什么)|多少|能买|多少钱/.test(s))continue
   const m=s.match(/^(?:大家都|以后|请|你就|改|往后|今后|就|以后请)?(?:我叫|叫我|喊我|大家都管我叫|管我叫|称呼我为|我的名字是)([\p{Script=Han}A-Za-z·]{1,14})$/u)
   if(m&&!/什么|啥|吗|怎么|几|不要|起床|帮忙/.test(m[1]))saved['称呼']=m[1].replace(/就好啦?$|就行了?$|吧$|呀$/,'')
   const budget=s.match(/^(?:记住|记下)?(?:我的?|这次)?预算(?:是|为|改成)?\s*([零一二三四五六七八九十百千两\d]+)\s*(?:元|块钱?|圆)$/)
   if(budget)saved['预算']=amount(budget[1])+' 元'
   const like=s.match(/^(?:记住)?我(?:比较|很|更)?(?:喜欢|偏爱)(.{1,32})$/)
   if(like)saved['偏好']=like[1]
   const withMe=s.match(/(?:我|这回我|我们这次)(?:带着|跟着|和|陪着|带了)我?(外婆|外公|爷爷|奶奶|爸妈|朋友|妈妈|爸爸|妹妹|姐姐)/)
   if(withMe)saved['同行人']=withMe[1]
   const memo=s.match(/^记住(备忘\d{1,3})=(.{1,32})$/)
   if(memo)saved[memo[1]]=memo[2]
  }
  if(Object.keys(saved).length)return {saved}
  if(foreign||hypothetical&&/叫我|我叫|预算/.test(q))return {saved:{}}
  if(/怎么称呼我|咋称呼我|我叫[啥什]|我名字|我的名字|我的称呼|怎么叫我|我是谁|我姓什么|称呼还记得/.test(q))fields.push('称呼')
  if(/我的?预算|预算还记得|多少预算/.test(q))fields.push('预算')
  if(/我.{0,8}喜欢(?:啥|什么)|我的偏好|我偏好什么/.test(q))fields.push('偏好')
  if(/我.{0,5}(?:和谁|跟谁|带谁)|谁和我/.test(q))fields.push('同行人')
  if(/^备忘\d{1,3}/.test(q))fields.push(q.match(/^备忘\d+/)[0])
  if(fields.length)return {fields}
  return null
 }
 function reply(action,history,anchor,lang){
  const saved=action.saved
  const fields=saved?Object.keys(saved):action.fields
  const found=fields.map(k=>[k,saved?{anchor,profile:saved}:history.findLast(t=>t.profile?.[k])]).filter(([,t])=>t)
  const zh=found.map(([k,t])=>k+'是'+t.profile[k]).join('，')
  const en=found.map(([k,t])=>({称呼:'Nickname',预算:'Budget',偏好:'Preference',同行人:'Companion'}[k]||k)+' · '+t.profile[k]).join(', ')
  const refs=found.map(([,t])=>['本次对话 · 原话','This chat · Your message','#'+t.anchor])
  if(!refs.length)refs.push(['隐私与记忆','Privacy & memory','./guide.html#privacy'])
  return {engine:'memory',lang,parts:[{id:'memory',refs,
   zh:zh?(saved?'这次聊天记下了，':'')+zh+'。':saved?'明白，我不会把假设或别人的信息记成你的。':'本页还没有这条记录。',
   en:en||(saved?'I’ll keep your own details unchanged.':'No matching detail in this chat.')}]}
 }
 return {profile,reply}
})()
