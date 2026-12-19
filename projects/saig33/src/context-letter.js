// Short responses inherit meaning only from the question actually displayed.
// Keep uncertainties and negations intact; never use an example from a hint as an answer.
function contextualPart(t,prior,after){
  const raw=t.text.trim(),s=cleanReply(raw),p=t.prompt||{},id=p.intent;
  const prev=prior?cleanReply(prior.text):'',next=after?cleanReply(after.text):'';
  const part=(type,text,extra={})=>({type,text,...extra});
  const target=/[吗呢]$|[?？]/.test(s);
  if(!s||target||s.length>42||/[\n。！？!?]/.test(s))return;
  const action=s.replace(/^(?:我)?(?:希望|想要|想|打算|准备|要|会|愿意)(?:自己)?/,'');
  const short=s.length<=16&&!/[，,；;]/.test(s);
  const negative=/不想|不要|没有|没想|没打算|不打算|不能|并不|不愿|不再|没法|不确定/.test(s);
  if(encouragement.test(s)||['remember','lastLine','pause','memoryDetail','sharedMoment','smallJoy','hesitation'].includes(id))
    return part('words',raw,{closing:id==='lastLine'||encouragement.test(s)});
  if(id==='company'&&personOnly.test(s))return part('scene',s==='自己'?'今天就我自己':'今天我和'+s+'在一起');
  if(id==='unsure'&&short&&!negative&&!/^我|犹豫|纠结|没想|拿不/.test(s))return part('worry','最近在纠结'+s+'的事');
  if(id==='spend'&&short&&!negative&&!/^我|想/.test(s))return part('plan','手头宽裕了，我想先'+s);
  if(/[！!～~]$|哈哈|嘿嘿|唉|真的|有点儿|还没想好|算了|可能|也许|没准|说不准|别扭/.test(raw))return;
  if((id==='sendoff'||id==='askFuture')&&/^(?:你|希望你|愿你|别|请|不要|照顾|记得|一定|要|好好|慢慢|未来的)/.test(s))return part('close',raw,{closing:true});
  if(id==='now'&&/^(?:我)?(?:现在|此刻)?(?:刚下班|刚放学|刚起床|刚吃完饭)$/.test(s))return part('scene','写这封信时，我'+s.replace(/^(?:我)?(?:现在|此刻)?/,''));
  if(id==='now'&&recentPlace(s)){
    const where=s.replace(/^(?:我)?(?:现在|此刻|正在|刚刚|正)?(?:在)?/,'');
    return part('scene','写这封信的时候，我'+(/^(?:坐在|躺在|站在)/.test(where)?'':'在')+where)
  }
  const age=s.match(ageReply);
  if(age&&['now','ageIssue',undefined].includes(id)&&!/(?:几岁|多大|希望|哪一年)/.test(t.question))return part('scene','写下这些话的时候，我'+age[1]+'岁');
  if(personOnly.test(s)&&after?.prompt?.intent==='talkWhat'){
    if(next&&next.length<18&&!/[我你，。？！,!?\n]|不想|不愿|不是|没想|没什么/.test(next)){
      const topic=next.replace(/^(?:想聊聊|聊聊|想聊|聊)/,'').replace(/的事(情)?$/,'');
      if(topic&&!encouragement.test(topic))return part('scene','最近，我很想和'+s+'坐下来，聊聊'+topic+'的事',{skip:1})
    }
    return part('scene','最近，我很想找'+s+'好好聊一聊')
  }
  if(negative||!short||/^(?:我|其实|今天|刚才|最近|好像|还是|有点|感觉|终于|刚刚)/.test(s))return;
  if(/^(?:有点|特别|很|太|好|不太|一直)?(?:累|焦虑|孤单|迷茫|开心|难过|紧张|不开心|害怕|委屈|孤独|疲惫)$/.test(s))return part('feeling','这会儿，我觉得'+s);
  if(id==='talkWho'&&personOnly.test(s))return part('scene','最近，我很想找'+s+'好好聊一聊');
  if(years.test(s)){
    if(/^(年龄|年纪|岁数)$/.test(s))return part('worry',id==='earningBlock'?'眼下让我犯难的是'+s:'我也在意自己的'+s);
    return part('worry',/^(?:我|因为)/.test(s)?s:'说到这里，我想到了'+s)
  }
  if(timid.test(s))return part('worry',/^我/.test(s)?s:'我'+(prior?.prompt?.intent==='earningBlock'?'也':'')+'觉得'+(/^自己/.test(s)?'':'自己')+s);
  if(id==='jobConcern'){
    if(/^(?:我)?(?:怕|担心|害怕|舍不得)/.test(s))return part('worry','真要迈出这一步，我又'+s.replace(/^我/,''));
    if(!/^我/.test(s))return part('worry','真要换工作，我最拿不准的是'+s)
  }
  if(id==='earningBlock'&&!/^我/.test(s))return part('worry','眼下，赚钱这件事最难的地方是'+s);
  if(id==='workChange'&&!/^我/.test(s)&&!newJob.test(s)){
    if(/^(?:加班|总加班|经常加班|天天加班)$/.test(s))return part('work','说到工作，我希望以后能少加点班');
    if(/低|多|长|远|少|短|晚|差|慢|不足|不够/.test(s))return part('work','现在的工作让我有点犯难，'+s);
    return part('work','工作上，我最想改变的是'+action)
  }
  if(id==='moneyUse'&&!/^我/.test(s)){
    const amount=next.match(/^(?:大概|至少|差不多|先)?[零一二三四五六七八九十百千万两亿点\d.]+(?:块钱?|元|左右|美元)?$/);
    if(after?.prompt?.intent==='saveTarget'&&amount)return part('plan','我想一点点攒下'+next+'，用来'+action.replace(/^先/,''),{skip:1});
    if(p.instant){
      if(/^(?:有|让|能|不用|可以|过上|不再|拥有|自由|健康|安全感)/.test(action))return part('plan','我希望十年后'+action);
      return part('plan','我希望这十年里能有余钱'+action)
    }
    return part('plan','要是每个月能多攒下一笔钱，我想先用来'+action.replace(/^先/,''))
  }
  if(id==='saveTarget'&&/^(?:大概|至少|差不多|先)?[零一二三四五六七八九十百千万两亿点\d.]+(?:块钱?|元|左右|美元)?$/.test(action))return part('plan','我想攒下'+action);
  if(id==='habit'&&!/^我/.test(s)){
    const clock=/^(?:每天|每晚|晚上|早上|上午|下午|早晨|中午|夜里)?[一二三四五六七八九十零两0-9]{1,3}(?:点(?:半|钟|前|左右)?|[:：]\d{2})$/;
    if(after?.prompt?.intent==='habitDetail'&&(timeReply.test(next)||clock.test(next))){
      const act=({早睡:'睡觉',早起:'起床',锻炼:'锻炼身体',跑步:'跑步'})[action];
      if(act)return part('plan','我想从这个星期开始，试着'+next+act,{skip:1});
      return part('plan','这周我想试试'+action+'，时间就定在'+next,{skip:1})
    }
    return part('plan','这个星期，我想先从'+action+'开始')
  }
  if(id==='habitDetail'&&!/^我/.test(s))return part('plan',timeReply.test(s)?'我想把时间定在'+s:'我打算'+action);
  if(id==='courage'&&!/^我/.test(s)&&!encouragement.test(s))return part('worry','我一直想'+action+'，却还没鼓起勇气');
  if(id==='timeBack'&&!/^我/.test(s))return part('plan','如果工作日能多出一小时，我想用它来'+action);
  if(id==='study'&&!/^我/.test(s))return part('work','备考时最花时间的是'+s);
  if(id==='homeWant'&&!/^我/.test(s))return part('plan','等到十年后，我希望住的地方能让我少为'+s+'操心');
  if(id==='words')return part('words','我想对'+p.subject+'说「'+s+'」。');
  if(id==='firstMove'&&timeReply.test(s)&&after?.prompt?.intent==='scheduled'&&next&&next.length<20&&!/^(?:我|不|没)|[?？]/.test(next)&&!encouragement.test(next))
    return part('plan','我想先在'+s+next.replace(/^先/,'')+'，从这一步开始',{skip:1});
  if((id==='firstMove'||id==='scheduled'||p.area==='step')&&!/^我/.test(s)&&!timeReply.test(s)){
    if(/^(?:怕|担心|害怕|还没|没|不|可能|也许)/.test(s))return part('worry','说到下一步，我'+s);
    if(/^(每月|每周|每天|每年|每个月|每个星期)/.test(action))return part('plan','我打算'+action);
    const when=action.match(/^(这周[一二三四五六日天末]?|下周[一二三四五六日天]?|周[一二三四五六日天末]|明天|今晚|这个月|下班后|明早|今天)(.+)$/);
    if(when)return part('plan',when[1]+'，我想先'+when[2].replace(/^先/,''));
    return part('plan','我想先'+action.replace(/^先/,''))
  }
  if(newJob.test(s))return part('plan','我想'+action);
  if(earnings.test(s))return part('plan','我想'+action);
  if(personOnly.test(s)){
    if(/和谁|陪谁|谁一起|坐着谁|谁在|谁就在|谁陪/.test(t.question))return part('memory','想象十年后的那一天，我希望'+s+'也在身边');
    if(/谢谢|感谢|道谢/.test(t.question))return part('memory','我最想说声谢谢的人是'+s);
    if(/请谁|邀请谁/.test(t.question))return part('memory','那时，我最想邀请的人是'+s);
    if(/告诉谁|分享给谁/.test(t.question))return part('memory','第一个想告诉的人是'+s);
    return part('memory','写到这里，我想到了'+s)
  }
  if(id==='homeWant'&&/看到什么/.test(t.question)&&!/^我/.test(s))return part('memory','我希望十年后推开家门，就能看到'+s);
  if(p.key?.startsWith('store:')&&!/^我/.test(s))return part('memory','我想象着推开店门，一眼就看见'+s);
  if(p.key==='window'&&!/^我/.test(s))return part('memory','我希望那时候推开窗，就能看见'+s);
  if(id==='residence'&&!/^我/.test(s))return part('plan','我希望十年后能住在'+s.replace(/^在/,''));
  if(id==='todayDetail'&&!/^我/.test(s))return part('scene','我想让你记得今天的'+s);
  if(id==='purchase'&&!/^我/.test(s))return part('scene','最近有一笔钱，我想花在'+s+'上');
  if(id==='skill'&&!/^我/.test(s))return part('plan','接下来，我想学会'+action.replace(/^学(?:会)?/,''));
  if(id==='weekend'&&!/^我/.test(s))return part('plan','如果能空出一个周末，我想'+action);
  if(id==='keep'&&!/^我/.test(s))return part('plan','希望十年后的你还保留着'+s+'的习惯');
  if(id==='now'&&/^(?:学生|大学生|研究生|高中生|程序员|设计师|教师|老师|医生|工程师|护士|销售|自由职业者|创业者)$/.test(s))return part('scene','写这封信的时候，我是'+s);
  if(id==='now'&&/^(?:上班|工作|学习|等车|吃饭|看书|加班|备考|找工作|写作业|写代码|坐地铁|坐公交|打工|休息)$/.test(s))return part('scene','写下这些话的时候，我正在'+s);
  if(id==='now'&&/^(?:在家|在公司|在学校|在外地|在路上|在宿舍)$/.test(s))return part('scene','写这封信时，我'+s);
  if(/^在?[^，。！？]{0,5}(?:城市|海边|小镇|山里|老家|大理|成都|北京|上海|杭州|武汉)$/.test(s)&&id==='now')return part('scene','写信的时候，我在'+s.replace(/^在/,''));
  if(!/^我/.test(s)&&/^(?:买房|买车|创业|结婚|升职|涨薪|辞职|考研|考公|读研|出国|旅行|回家|学车|学英语|开店|减肥|早睡|跑步|看海|换城市)$/.test(s))return part('plan','我想'+s);
}
function questionAwareLetter(history){
  const paragraphs=[];
  for(let i=0;i<history.length;i++){
    const t=history[i];
    const fragment=contextualPart(t,history[i-1],history[i+1]);
    if(!fragment){paragraphs.push(t);continue}
    paragraphs.push({...t,text:fragment.text,fragment});
    i+=fragment.skip||0
  }
  return paragraphs
}
