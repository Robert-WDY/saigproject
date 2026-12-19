// Keep the intent with the question. An answer to "who?" is not a standalone assertion.
const topics=[
  ['workChange','工作','现在的工作里，你最想改变哪一点？','可以说说工时、通勤、收入，或想换的岗位。'],
  ['moneyUse','收入','如果每个月能多攒下一笔钱，你最想先用它做什么？','想一想最近舍不得花、又很想花的一笔钱。'],
  ['talkWho','关系','最近，你最想找谁好好聊一聊？','用称呼就好，不用写真实姓名。'],
  ['habit','生活','你最想从这个星期开始，改变哪个生活习惯？','可以是早点睡、自己做饭，或多出门走走。'],
  ['courage','成长','最近有哪件事你想做，却一直没敢试？','比如开口争取一次机会，或者报名学一门手艺。']
];
function practical(intent,text,hint,subject=''){
  return {key:'daily:'+intent,area:'daily',title:'聊聊近况',intent,text,hint,subject}
}
function chooseTopic(i){
  const [key,,text,hint]=topics[i];
  return practical(key,text,hint)
}
const here=/^(?:我)?(?:现在|此刻|正在|刚刚|正)?(?:坐在|躺在|站在|在)?(?:[^，。！？、]{0,10}(?:舞台上|床上|地铁上|公交车上|火车上|回家路上|路上|家里|宿舍|办公室|书桌前|教室里|工位上|沙发上|图书馆|出租屋|阳台上|咖啡馆里|客厅里)|家|学校|公司)$/;
const personOnly=/^(?:我的|我)?(?:爱人|伴侣|对象|老婆|老公|男朋友|女朋友|父母|家人|爸妈|爸爸|妈妈|爸|妈|爷爷|奶奶|外公|外婆|姥姥|哥哥|姐姐|弟弟|妹妹|女儿|儿子|孩子|老师|同事|朋友|最好的朋友|好朋友|闺蜜|自己)$/;
const earnings=/^(?:我)?(?:想要|想|希望|要|能)?(?:努力|好好|多)?(?:赚|挣|攒|存)(?:到|点|多点|更多的?|一些|大)?钱(?:啊|呀|吧)?$/;
const years=/^(?:我的|我|担心|因为|因为我的|怕)?(?:年龄|年纪|岁数)(?:问题|大了?|太大了?|小了?|太小了?|限制|不够)?$/;
const timid=/^(?:我|自己|我觉得自己)?(?:胆量(?:太|很)?小|胆子(?:太|很)?小|胆小|没(?:有)?勇气|不够勇敢|不敢|缺乏勇气|不够自信|没信心)(?:了)?$/;
const newJob=/^(?:我)?(?:想要|想|打算|希望|考虑|准备)?(?:换(?:个|一份|份)?工作|跳槽|转行|找(?:一份|份|个)?新工作)$/;
const encouragement=/^(?:加油(?:啊|呀|吧)?|要加油|别怕|别放弃|不要放弃|坚持下去|好好的|慢慢来|照顾好自己|相信自己|你可以的|辛苦了|你辛苦了)$/;
const cleanReply=s=>s.trim().replace(/[！!。.，,～~]+$/,'');
const timeReply=/^(?:这|下|本)?(?:周末|周[一二三四五六日天]|星期[一二三四五六日天]|今天|明天|后天|今晚|明早|下个月|明年|这个月|每天|每晚|每周|下周|月底|早上|晚上|下班后|毕业后|今年)(?:上午|下午|晚上|早上|开始)?$/;
const ageReply=/^(?:我)?(?:现在|今年)?(\d{1,3}|[一二三四五六七八九十两]{1,4})岁(?:了)?$/;
const recentPlace=s=>here.test(s)&&!/(?:想|要去|希望|打算|梦想|不在|离开|正在去)/.test(s);
function nextPractical(history,f){
  if(f.reject||f.grief||f.skip)return;
  const {text,prompt}=history.at(-1),s=cleanReply(text),intent=prompt.intent;
  const next=(id,question,hint,subject)=>practical(id,question,hint,subject);
  const notAsked=id=>!history.some(t=>t.prompt.intent===id);
  const writing=()=>next('sendoff','如果十年后只能读到你今天的一句话，你想留哪句？','可以给自己打气，也可以问一句你真想知道答案的话。');
  const hobby=s.match(/^(?:我)?(?:想|喜欢|想去|去|爱|最喜欢)?(钓鱼|跑步|看书|旅行|旅游|爬山|骑车|画画|唱歌|跳舞|打球|打篮球|游泳|摄影|拍照|露营|打游戏|弹琴|写作|养花|做饭|看电影)$/)?.[1];
  if(hobby){
    const variants=['十年后，你还想常常'+hobby+'吗？','你最喜欢'+hobby+'时的什么感觉？','十年后，你想和谁一起'+hobby+'？'].filter(q=>!history.some(t=>t.question===q));
    if(variants.length)return {...next('pastime',variants[0],'想说多少都可以。',hobby),variants,instant:true}
  }
  if(earnings.test(s)){
    const saving=/攒|存/.test(s);
    const options=saving?
      ['十年后，你最想用攒下的钱做什么？','未来十年，有哪件事值得你从今天开始存钱？','再过十年，你最想把积蓄花在哪件事上？']:
      ['十年后，你最想用赚来的钱做什么？','十年后，你希望自己花哪笔钱时能毫不犹豫？','接下来这十年，你最想靠自己的收入办成哪件事？'];
    const remaining=options.filter(q=>!history.some(t=>t.question===q));
    if(remaining.length)return {...next('moneyUse',remaining[0],'想想一直想做、手头宽裕些就能去做的一件事。'),variants:remaining,instant:true}
  }
  if(newJob.test(s)&&notAsked('jobFuture'))return {...next('jobFuture','如果换了工作，十年后你希望每天怎么过？','可以从一个普通的工作日说起。'),instant:true,
    variants:['十年后再看今天，你最希望工作上有什么变化？','如果换了工作，十年后的你最希望多出时间做什么？','这十年里，你最想尝试什么样的工作？']};
  if(f.who&&!f.grief&&/给|帮|让|带|和/.test(s)&&/换.{0,10}房|买.{0,10}房|住进|搬家|搬到/.test(s)&&!/不想|拒绝|不愿|不要/.test(s)){
    const what=s.includes('电梯')?'十年后，有了电梯，你希望'+f.who+'的生活有什么变化？':'十年后，你最希望新家能给'+f.who+'的生活带来什么变化？';
    return {...next('familyHome',what,'可以说说希望家里人过上怎样的一天。'),variants:[
      '如果能换个住处，十年后你希望和'+f.who+'怎么过周末？','再过十年，你希望'+f.who+'住的地方有哪些便利？']}
  }
  if(/换工作|跳槽|转行/.test(s)&&/收入|薪水|工资|待遇/.test(s)&&/怕|担心|纠结|犹豫|顾虑/.test(s)){
    return {...next('jobTradeoff','十年后再看这次选择，除了收入，你还会在意什么？','想想你愿意把每天的时间花在哪儿。'),variants:[
      '十年后，你希望自己的工作和收入有什么变化？','等十年后回想这次选择，你希望自己最看重什么？']}
  }
  if(encouragement.test(s))return next('wrap','把「'+s+'」留在信末吧。还有哪件具体的小事想让未来的你记住？','想写的都说完了，就点「写成信」。');
  if((intent==='sendoff'||intent==='askFuture')&&!f.goal&&!f.low&&!f.who&&!f.work)return next('wrap','这句话很适合放在信末。还有什么要补充的吗？','可以直接点「写成信」。');
  if(f.future&&/[?？]/.test(text))return;
  if(intent==='now'&&recentPlace(s)&&/站在|舞台上|路上|教室里|图书馆/.test(s))return next('sceneThought','就在这一刻，你最想对十年后的自己说什么？','可以说说此刻心里惦记的事。');
  if(intent==='now'&&(recentPlace(s)||/^(?:我)?(?:现在|此刻)?(?:刚下班|刚放学|刚起床|刚吃完饭)$/.test(s)))return chooseTopic(2);
  if(personOnly.test(s)&&(intent==='talkWho'||['now','workChange','moneyUse'].includes(intent))){
    return next('talkWhat','你最想和'+s+'聊哪件事？','可以是一件近况、一个打算，或一句还没说出口的话。',s)
  }
  if(years.test(s)&&notAsked('ageIssue'))return next('ageIssue',intent==='earningBlock'?'说到赚钱，年龄让你顾虑的是什么？':'提到年龄，你最在意的是哪件事？','可以举一个最近发生的例子，不需要说具体岁数。');
  if(ageReply.test(s)&&!['deadline','ageTarget'].includes(intent))return next('ageTarget','从现在到十年后，你最想在哪个年纪前做成哪件事？','不必给自己定期限，只写想做的事也可以。');
  if(timid.test(s)&&notAsked('courage'))return next('courage','最近一次明明想试，却没敢迈出那一步，是什么事？','不用评价自己，说说当时想做的那件小事就好。');
  if(intent==='jobConcern')return next('firstMove','你打算先做点什么，再决定要不要换工作？','可以先看看招聘信息，或问问做过这份工作的人。');
  if(intent==='moneyUse'&&/^(?:我)?(?:想|想要|打算)?买(?:一套|个|套)?房子?$/.test(s)&&prompt.instant)
    return next('homeWant','十年后，走进自己想要的家，你最希望看到什么？','可以说一件家具、一个人，或一个喜欢的角落。');
  if(intent==='moneyUse'&&!f.low&&!f.grief&&!f.money&&!f.who&&!/没想好|不确定|不想|不打算/.test(s))return next('saveTarget','想把这件事办成，你希望自己能攒下多少钱？','大概的数就行。也可以直接说你准备怎样开始。');
  if(intent==='saveTarget'&&/\d|[千百万元亿]/.test(s))return next('firstMove','为了攒下这笔钱，这个月你想先做什么？','说一件你自己能决定的小事。');
  if(intent==='habit'&&!/不想|不打算/.test(s))return next('habitDetail','如果明天就开始，你想把这件事安排在什么时候？','可以具体到下班后、睡前，或每天的某个时间。',s);
  if(intent==='firstMove'&&timeReply.test(s))return next('scheduled','那就从'+s+'说起。你打算先做什么？','从一件半小时内能做的事说起。',s);
  if(['firstMove','scheduled','habitDetail','ageTarget'].includes(intent))return next('askFuture','留一句话问问十年后的自己吧，你最想知道什么？','可以直接用「后来，你……了吗？」开头。');
  if(intent==='wrap'&&!f.goal&&!f.low&&!f.who&&!f.work)return writing();
  if(intent==='courage')return next('firstMove','如果不用一次就做好，你想先试哪一步？','说一个你愿意试试的动作。');
  if(intent==='timeBack'&&f.who&&/陪|一起/.test(s))return next('firstMove','为了多陪陪'+f.who+'，这周你最想空出哪段时间？','可以说一个愿意留给对方的晚上或周末。');
  if(intent==='talkWhat'&&!f.goal&&!f.low&&!f.who&&!f.memory)return next('words','关于这件事，最想让'+prompt.subject+'听到的那句话是什么？','像发一条消息那样，写下你想说的话。',prompt.subject);
  if(intent==='words')return writing();
  if((intent==='workChange'||intent==='now')&&/加班|上班太久|下班太晚|通勤|没时间/.test(s)&&!f.low)return next('timeBack','如果工作日能多出一小时，你最想拿它做什么？','比如回家吃顿饭、运动，或好好休息。');
  if(intent==='timeBack'||intent==='workChange'||intent==='earningBlock'||intent==='ageIssue'){
    if(!f.goal&&!f.low&&!f.who&&!f.value)return next('firstMove','这件事上，你希望自己这周能试着做点什么？','不需要想好十年，只说接下来的第一步。')
  }
  if(intent==='now'&&/^(?:我在)?(?:上班|工作|打工|实习|公司上班|找工作)$/.test(s))return chooseTopic(0);
  if(intent==='now'&&/考试|考研|高考|读研|上岸|备考/.test(s)&&!f.low)return next('study','准备这场考试时，哪一部分最花你的时间？','可以是某一科，或每天挤时间复习。');
  if(intent==='study')return next('firstMove','下一次复习，你希望先解决哪个具体问题？','想想最需要弄懂的一道题或一章内容。');
  if(intent==='now'&&/买房|房贷|房租|租房/.test(s)&&!f.low&&!f.who&&!f.money)return next('homeWant','十年后，你希望住的地方能解决今天的哪个不方便？','通勤、房租、和家人的距离，哪一点对你最重要？');
  if(history.length>=5&&notAsked('sendoff')&&!f.goal&&!f.low&&!f.who&&!f.future&&!f.value&&!f.memory)return writing()
}
function turnKey(){return JSON.stringify(turns.map(t=>[t.question,t.text]))}
function contextualSource(){
  return turns.map(t=>'【问】'+t.question+'\n【答】'+t.text).join('\n\n')
}

// Give a memory room for one detail, then leave the ending to its author.
function listenToday(history,f){
  const {prompt:p,text}=history.at(-1),s=cleanReply(text);
  if(f.grief||f.reject||f.skip)return;
  const ask=(intent,title,...variants)=>({...practical(intent,variants[0],''),title,variants,instant:true});
  const finish=()=>({...ask('pause','写到这里','这些话就能写成信了。想再说点什么，接着写就好。',
    '还有哪句话想单独留给十年后的自己？','十年后再读到这里，你想问自己什么？'),pause:true});
  if(p.intent==='lastLine'||(p.intent==='pause'&&!f.goal&&!f.work)||(/十年后/.test(p.text)&&/[?？]$/.test(text)&&!f.low)||(f.future&&/[?？]|别忘|记得要/.test(text))||encouragement.test(s))return finish();
  if(/^(?:我)?(?:希望|想要|想)?(?:暴富|发财|有钱)(?:和|、|又|，)?(?:健康|身体健康)?$/.test(s))
    return ask('spend','想到以后','手头宽裕了，你想先把钱花在哪件事上？','十年后，哪笔开销你希望不用再犹豫？','最近有什么一直舍不得买的东西？');
  if(f.money||earnings.test(s)||newJob.test(s)||f.goal||f.work||f.value||/换工作|跳槽|买房|开店|开一家/.test(s))return;
  if(['memoryDetail','hesitation','smallJoy','sharedMoment','remember'].includes(p.intent)||
      ((f.who||f.memory)&&s.length>=16&&/[，,。！!]/.test(s)&&!f.low)){
    return ask('lastLine','留给十年后',f.who?'说到'+f.who+'，还有哪句话想留给十年后的自己？':'关于这件事，你想跟十年后的自己说什么？',
      '十年后，你想问自己一句什么？','要是十年后还能重来一次，你想留下哪一刻？')
  }
  if(p.intent==='company'||p.intent==='now'&&/^(?:今天)?(?:我)?(?:跟|和|陪|跟着).{1,8}(?:一起|一块儿?|来的|过的)$/.test(s)){
    if(/独自|自己|一个人/.test(s))return ask('sharedMoment','今天的片段','今天一个人的时候，有哪一刻想留着？','今天做了什么平时很少做的事？','今天有什么是你想再来一次的？');
    const who=f.who||(personOnly.test(s)?s:'');
    return ask('sharedMoment','今天的片段',who?'今天和'+who+'一起，哪一刻你还记得很清楚？':'今天有什么小插曲想记下来？',
      '今天有哪句话，你现在还能想起来？','十年后，你还想记得今天的哪个细节？')
  }
  if(p.intent==='unsure'||/纠结|拿不准|拿不定|犹豫|不知道该不该/.test(s))
    return ask('hesitation','还没想好的事','这件事里，哪一点让你拿不准？','你最想问十年后的自己什么？','你想让以后的自己记得现在的哪点顾虑？');
  if(!f.low&&(p.intent==='now'||!f.goal&&f.who&&f.memory)&&(/今天|刚才|刚刚|昨天|周末|刚跟|刚和|刚吃|刚看/.test(s)&&s.length>=7&&!/开心|高兴|快乐|没有不/.test(s)||f.who&&f.memory)){
    const start=f.who?'和'+f.who+'在一起时，':'那会儿，';
    return ask('memoryDetail','记下这一刻',start+'你最想记住什么？',
      '当时有哪句话让你印象很深？','十年后说起这件事，你会先讲哪一段？')
  }
}
