// Each reply proposes directions. A choice carries the subject and the intent of
// the question, so a later reply such as “是为了自由” can continue the same idea.
const firstQuestion={key:'intro',area:'today',title:'从今天聊起',intent:'now',text:'今天的哪一幕，你想留到十年后？',hint:'比如「挤在回家的地铁上，刚下班」。也可以直接说一件你最近惦记的事。'};
const labels={mood:'此刻的感受',goal:'想要的生活',why:'背后的原因',person:'牵挂的人',moment:'想记住的事',step:'下一步',today:'向往的日常',future:'十年后的我',work:'工作与生活',close:'写给未来'};
const hints={mood:'可以从「我最在意的是……」说起，不想聊也可以换方向。',goal:'不用先想怎么实现。想象一个愿望实现后的普通早晨。',why:'钱、时间或陪伴，哪一样对你意味着更多选择？',person:'十年后，你们会一起做什么？可以只写一个小动作。',moment:'可以是一段声音、一个动作，或一句话。',step:'想象未来的自己向今天回望，哪一步值得开始？',today:'想想此刻你在哪里，身边有什么。',future:'可以试试「不知道你现在还会不会……」。',work:'十年后，想象一下你会在哪儿工作，身边又有谁。',close:'也可以直接点「写成信」，不需要凑满字数。'};
function extractSignals(input){
  const s=input.trim().replace(/\s+/g,'');
  const contrast=s.split(/不过|但(?:是)?|其实|而是|现在反而|后来/).at(-1);
  const current=contrast&&/开心|快乐|轻松|累|难过|压力|高兴|幸福|焦虑|失落|心情|迷茫/.test(contrast)?contrast:s;
  const affirmed=current.replace(/(?:不是|并不|没有|不再|没那么|不太|没法|谈不上|不怎么|不)(?:不开心|不快乐|想家|难过|焦虑|痛苦|伤心|生气|压力|累|孤独|快乐了才怪)/g,'');
  const low=affirmed.match(/开心不起来|高兴不起来|失恋|没钱|手头紧|负债|欠债|(?:不怎么|一点也不|不太|不再|没那么|不是很|谈不上|不够|不|没法)(?:开心|快乐|幸福|高兴|满意|舒服|顺利|轻松)|压力(?:好大|很大|太大|大)?|不顺心|难过|难受|烦躁|失落|沮丧|失望|焦虑|孤独|委屈|迷茫|心烦|低落|伤心|痛苦|不安|好累|很累|累了|疲惫|害怕|担心|失业|分手|想哭|失眠|崩溃|孤单|想家|心情(?:很|很不|不)?(?:好差|差|糟糕|不好)/)?.[0];
  const high=!low&&/开心|快乐|幸福|高兴|自豪|兴奋|很满足|真好/.test(affirmed.replace(/不是很|不再想/g,''));
  const clauses=s.split(/[，,。！!？?；;]|而是|但是|不过/);
  const active=clauses.filter(c=>!/(没意义|没必要|不重要|并非|不再想|不再是|根本不想)/.test(c)&&!/(?:不想(?:再)?(?:回答|讨论|聊|说|谈|提|赚|挣|要|去)|别(?:再)?(?:聊|提|说)|不是想|并不想|放弃了|不打算)/.test(c));
  const valid=active.join('，');
  const money=valid.match(/(?:赚|挣|存|攒|收入|年薪|月薪|年入|实现|拥有)(?:到|够|了|下|个|满|至少|人生第)?[零一二三四五六七八九十百千万两亿点\d.,，]+个?[万亿千百]?美?元?/);
  const goalClause=active.findLast(c=>/(?:想要|想成为|想去|想开|想做|想学|梦想|目标|希望|愿望|打算|计划|想让|想把|想换|想买|想带|想陪|想过上|想有|长大后要|我要|我想(?!起|念|家)|未来要)/.test(c));
  let goal=money?.[0]?.replace(/[，,.]+$/,'')||goalClause?.replace(/^.*?(?:想要|梦想是|目标是|希望|愿望是|打算|计划|我要|想)/,'').replace(/^(?:自己|能|可以|着|要)+/,'');
  if(goal&&(/^(?:聊|说|谈|问|写|不到|换个话题)|^起|^(?:你|他|她)$/.test(goal)||goal.length<2))goal='';
  const who=valid.match(/外婆|姥姥|奶奶|爷爷|外公|爸爸|妈妈|爸妈|父母|姐姐|哥哥|弟弟|妹妹|家人|女儿|儿子|朋友|同学|爱人|孩子|伴侣|恋人|小猫|小狗|猫咪|狗狗/);
  const value=valid.match(/财务自由|自由|安全感|底气|陪伴|尊重|认可|安心|选择权|不再为钱发愁|独立|家人健康|有时间|不用上班|不上班|不用工作|还清[房车]?贷|不缺钱|稳定|健康|平静/);
  const action=/已经开始|我会先|准备先|第一步|先去|先从|我先|每天|每周|明天开始|下周|这周|正在尝试/.test(valid);
  const meaning=/为了|因为|这样就|这样能|这样我|对我来说|意味着|原因是|最重要|我在乎/.test(valid);
  const memory=valid.match(/海边|骑车|跑步|旅行|散步|露营|爬山|徒步|饺子|吃饭|饭菜|面条|早餐|做饭|咖啡|日落|毕业|相遇|考试|读书|故乡|校园|学校|老家|夕阳|下雨|生日|音乐|运动|足球|篮球|婚礼|童年/);
  const end=/^(?:就这些|够了|没了|不聊了|写完了|结束|好了|到此为止|帮我整理|整理成信|生成信件|别问了|可以了)[吧啦啊了。！!]*$/.test(s);
  const refuse=/^(?:我|这个|这个问题|这件事)?(?:暂时|现在|先)?(?:不想|不愿意|不方便|不|别)(?:再)?(?:回答|讨论|继续|聊|说|谈|提|问)[^，。！？,!?]*(?:[。！？!?]*)$/.test(s);
  const skip=refuse||/^(?:我想|我要|我|请|能不能)?(?:换(?:一个|个|下)?(?:话题|方向|问题|一个)?|不想(?:再)?(?:说|聊|提|谈)(?:了|这个|这些|下去)?|跳过|下一个|不说了|别问这个了)[吧啦啊。！!]*$/.test(s);
  return {s,low,high,goal,money:!!money,who:who?.[0],value:value?.[0],action,meaning,memory:memory?.[0],end,skip,
    work:/工作|上班|下班|加班|通勤|公司|同事|创业|老板|辞职/.test(valid),
    grief:/离世|去世|过世|走了很多年|不在了|病逝/.test(valid),
    future:/十年后[的，,]?你|未来的我|未来的自己|别忘|记得要|希望你|还记得|愿你|不要忘/.test(valid),
    reject:/不想(?:再)?(?:谈|聊|说|提|讨论|回答)|别[提聊问]|换个方向|换个话题/.test(s)}
}
function directions(history){
  if(!history.length)return [firstQuestion];
  const prev=history.at(-1), f=extractSignals(prev.text), parent=prev.prompt;
  const real=listenToday(history,f)||nextPractical(history,f);
  const seen=new Set(history.map(t=>t.prompt.key)), list=real?[{...real,weight:160}]:[];
  const recent=history.slice(-3).map(t=>extractSignals(t.text));
  const lastGoal=recent.slice(0,-1).reverse().find(x=>x.goal)?.goal;
  const ask=(weight,area,key,text,alt,subject='')=>{
    if(!seen.has(key)&&!history.some(t=>t.question===text)){
      list.push({weight,area,key,text,alt,subject,title:labels[area],hint:hints[area]})
    }
  };
  const short=x=>Array.from(x).slice(0,18).join('')+(Array.from(x).length>18?'…':'');
  const g=f.goal&&short(f.goal), relation=f.who;
  const feeling=f.low==='压力'?'有压力':f.low;
  const need=/钱|穷|收入|负债|欠债|房贷|还贷|工资|经济/.test(f.s);
  if(need&&!f.goal&&!f.reject&&(/没钱|穷|不够|不高|太低|负债|欠债|房贷|还贷|手头紧/.test(f.s))){
    ask(118,'mood','moneyStress','十年后，如果不再手头紧，你想把省下的心力花在哪里？','你希望十年后的自己，能轻松应对今天的哪笔开销？')
  }
  const cause=f.meaning||f.value||['meaning','bridge','value','mood'].includes(parent.key.split(':')[0]);
  const goalRef=f.reject||/不是|不再|没意义|不重要/.test(f.s)?'':lastGoal&&short(lastGoal);
  if(f.low){
    ask(100,'mood','mood',`这份${feeling}，你想怎么说给十年后的自己听？`,'你希望十年后的自己，怎么安慰今天的你？',f.low)
    ask(87,'mood','support','再过十年，你希望自己学会怎样照顾这样的心情？','希望未来的哪件小事能让你松一口气？')
  }
  if(g&&f.low){
    ask(130,'goal','bridge',`你说现在${feeling}，也想${g}。假如十年后实现了，最希望生活里哪件事先改变？`,`如果十年后已经实现了「${g}」，那天你会先做什么？`,g)
  }
  const visual=visualPlan(prev.text);
  if(!f.grief&&!f.reject&&!f.low&&!f.future){
    const who=relation||visual.who;
    const job=prev.text.match(/老师|医生|作家|导演|摄影师|程序员|设计师|画家|歌手|建筑师|律师|工程师|科学家|运动员|厨师|飞行员|创业者/)?.[0];
    if(job)ask(118,'work','job:'+job,`十年后，作为一名${job}，你希望自己完成过哪件值得记住的事？`,`想象未来当${job}的某一天，哪一刻会让你觉得一切都值得？`,job);
    const store=prev.text.match(/花店|咖啡馆|咖啡店|面馆|书店|餐厅|小店|画室|工作室|民宿/)?.[0];
    const opening=parent.key==='intro';
    const placeReply=/海边|海景|临海|卧室|屋子|小院|房子|家里|城市|故乡|老家|山里|海岛|村里|公寓|别墅|小镇|乡下|窗|小屋|床上|武汉|上海|北京|广州|深圳|杭州|成都|长沙|东京|巴黎|伦敦|纽约/.test(f.s);
    if(parent.key==='store:'+parent.subject&&!who&&!f.low&&!f.reject&&!store){
      ask(112,'future','inside:'+parent.subject,`十年后，${parent.subject}里有了「${short(f.s.replace(/[。！]$/,''))}」。你最想请谁第一个进门？`,'未来你希望这家店给别人留下怎样的印象？',parent.subject)
    }
    if(opening&&!who&&!job&&placeReply&&!f.work&&!f.money&&!f.value&&f.s.length<28&&!/店|馆|工作室/.test(f.s)){
      const placeName=short(f.s.replace(/^(?:十年后[，,]?|我希望|希望|我想|想|能|在|我在|住在|醒在)+/,'').replace(/(?:里)?醒来[。！]?$/,'').replace(/[。！]$/,''));
      if(placeName)ask(112,'future','window',`想象十年后的清晨，在${placeName}醒来，推开窗你想看见什么？`,`十年后在${placeName}，你最想和谁分享这段清晨？`,placeName)
    }
    if(parent.key==='window'&&!who&&!f.work&&!f.goal)ask(108,'future','morning',`十年后的清晨有了「${short(f.s.replace(/[。！]$/,''))}」。你最想和谁一起看？`,'那时的你，最想把这一天留给谁？');
    if(parent.key==='morning'&&who)ask(132,'person','companion',`如果十年后的那天${who}就在你身边，你想邀请对方一起做什么？`,'你希望未来和对方保持什么样的联系？',who);
    if(visual.place==='海岸'&&who&&!/猫|狗/.test(who))ask(126,'person','sea:'+who,`想象十年后，你和${who}站在海边。你最想说的一句话是什么？`,`十年后，你想和${who}在海边做什么？`,who);
    const business=g?.includes(store)?g:store;
    if(store)ask(115,'goal','store:'+store,business===store?`想象十年后，你推开${store}的门，最希望看到怎样的场景？`:`你想${business}。如果十年后推开店门，你最想看到什么？`,`在未来的${store}里，你最想和谁一起度过一个下午？`,store);
    if((parent.key.startsWith('store:')||parent.key.startsWith('inside:'))&&who)ask(128,'person','visit:'+who,`十年后，如果${who}来到了这间${parent.subject}，你最想给对方看什么？`,`在未来的${parent.subject}里，想和${who}聊什么？`,who);
    if(f.work&&prev.text.includes('骑车'))ask(96,'work','cycle','十年后骑车去工作时，你希望这条路会经过哪些地方？','未来的通勤路上，你希望还能看到什么？');
    const memoryAction={饺子:'包饺子',早餐:'吃早餐',饭菜:'做饭',面条:'吃面',咖啡:'喝咖啡',日落:'看日落',生日:'过生日'}[f.memory]||f.memory;
    if(f.memory&&who&&visual.place!=='海岸'&&!store)ask(112,'person','memory:'+who,`十年后再想起和${who}一起${memoryAction}的那一幕，你最想留住哪个细节？`,`关于${who}和「${f.memory}」，你想告诉未来的自己什么？`,who)
  }
  if(f.grief){
    ask(127,'person','remember','如果你愿意聊，最想让十年后的自己记得对方哪一点？','十年以后，有没有一句话还想为自己留着？')
  }
  if(f.value){
    const v=f.value;
    const text=goalRef&&parent.area==='goal'
      ?`你提到了「${v}」。除了${goalRef}，十年后的哪件小事会让你觉得，自己真的有了这份${v}？`
      :`你说的「${v}」，放进十年后一个普通的周末，会是什么样子？`;
    ask(111,'why','value:'+v,text,`如果十年后有了「${v}」，你最想和谁分享？`,v)
  }
  if(f.action&&['goal','step','why'].includes(parent.area)){
    ask(121,'step','commit','想象十年后再看今天的这一步，你希望能对自己说什么？','你希望未来的自己，怎样看待今天迈出的这一步？')
  }
  if(relation&&!f.grief){
    if(f.goal?.includes(relation)&&/有空|陪|看望|见见|一起/.test(f.s)){
      ask(119,'person','time:'+relation,`十年后，如果能和${relation}留出一整天，你们会去哪里？`,`如果给${relation}留一句话，你会写什么？`,relation)
    }
    if(f.goal?.includes(relation)&&/让|希望|想给/.test(f.s)){
      ask(117,'person','care:'+relation,`十年后，你希望${relation}的生活里哪件事能更轻松一点？`,`十年后回看，你最想为${relation}做成哪件事？`,relation)
    }
    const text=cause||f.goal?.includes(relation)||parent.subject===relation
      ?`如果十年后能和${relation}共度一个周末，你最想一起做什么？`
      :`说起${relation}，十年后你还想记得对方的哪个动作或哪句话？`;
    ask(cause?109:94,'person','who:'+relation,text,`关于${relation}，想给未来的自己留一句什么话？`,relation)
  }
  if(g){
    ask(f.money?107:99,'goal','meaning:'+g,`你想${g}。十年后回头看，怎样才算真的实现了这个愿望？`,`想象「${g}」已经实现了，那天你最想做什么？`,g)
  }
  if(f.low&&f.work){
    ask(104,'mood','burden','十年后，你希望工作里最消耗你的那部分有怎样的变化？','未来的工作里，你最希望哪件事能变轻松？')
  }
  if(f.work)ask(80,'work','work','十年后，你希望一个普通的工作日从什么事开始？','在你向往的未来，下班后最想把时间留给什么？')
  if(f.meaning&&parent.area==='goal'&&!f.value&&!f.who&&!f.low){
    ask(102,'why','picture:'+parent.subject,`那如果「${parent.subject||'这个愿望'}」成真了，你想怎样度过一个普通的早晨？`,'想为这份期待先做什么？')
  }
  if(f.memory){
    const m=f.memory;
    ask(76,'moment','moment:'+m,`你提到了「${m}」。如果把这个画面寄到十年后，你最想让自己看见什么？`,`十年后再想起「${m}」，你希望还能记得哪种声音或气味？`,m)
  }
  if(f.high&&!f.grief)ask(88,'moment','joy','今天这份好心情，是从哪件小事开始的？','如果把这份开心寄到未来，你最想留下哪个细节？')
  if(f.future&&!f.low)ask(114,'close','ending','这句可以留给十年后的你了。想补充的话，接着写就好。','还有什么话，只想说给十年后的自己听？')
  if(!f.reject){
    if(parent.area==='goal'||parent.area==='why'||f.meaning){
      ask(73,'step','step','往后这十年，哪一步是你最想先迈出去的？','如果暂时不用考虑结果，你愿意从哪一步开始？')
    }else if(parent.area==='mood'){
      ask(74,'mood','care','如果未来的你坐在身边，最希望听到怎样的一句话？','有什么是你希望未来的自己别再独自扛着的？')
    }else if(parent.area==='person'||parent.area==='moment'){
      ask(69,'why','keep','如果十年后有一件事还和今天一样，你希望会是什么？','如果十年后只记得其中一件事，你希望是哪一件？')
    }
  }
  if(!list.length&&!f.reject&&!f.future&&!f.action&&!['close','step','future'].includes(parent.area)){
    const phrase=f.s.split(/[，。！？,!?；]/).filter(Boolean).at(-1);
    if(phrase&&phrase.length>1)ask(55,'why','meaning',`说到「${short(phrase)}」，还有哪一点想让十年后的你记得？`,'未来的你会怎样讲起这段经历？',short(phrase))
  }
  ask(41,'future','note','想到今天说的这些，你最想给十年后的自己留一句什么话？','十年后读这封信时，你希望自己还记得什么？')
  ask(35,'moment','little','十年以后，有什么小习惯是你希望自己还保留着的？','如果给十年后的生活拍张照片，你想拍下什么？')
  ask(32,'today','ordinary','未来的你想把最多的时间留给什么？','想象一个未来的清晨，醒来后你会做的第一件事是什么？')
  ask(24,'goal','wish','如果未来能有一个变化，你最希望是什么？','如果没有人催你，你最想慢慢做成哪件事？')
  ask(18,'person','thanks','有没有一个人，你希望十年后的自己还记得要谢谢对方？','十年以后你最想向谁道谢？')
  list.push({area:'close',title:labels.close,key:'wrap',weight:1,text:'这些话已经可以整理成信了。你可以继续补充，或点「写成信」。',hint:hints.close});
  return list.sort((a,b)=>b.weight-a.weight)
}
function moveAway(previous){
  const options=turns.length?directions(turns):[
    {key:'little',area:'moment',title:labels.moment,text:'十年后你会和谁一起过周末？',hint:hints.moment},
    firstQuestion
  ];
  const general=['note','little','ordinary','wish','thanks'].map(k=>options.find(x=>x.key===k)).filter(Boolean);
  const pool=general.length>=2?general:options;
  const start=pool.findIndex(o=>o.key===previous.key)+1;
  return [...pool.slice(start),...pool.slice(0,start)]
    .find(o=>o.area!==previous.area&&o.key!==previous.key&&o.text!==previous.text&&o.key!=='wrap')||firstQuestion
}
