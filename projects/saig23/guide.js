// Each paragraph carries its own reference. No unverified text is generated.
const pair=(en,zh,eng)=>en?eng:zh
function record(p,en){
 const tier=p.id<50?['省级','provincial']:['市级','municipal']
 return {
 date:pair(en,'区名录标注的年代为 '+p.date+' 年。','The district register dates the building to '+p.date+'.'),
 address:pair(en,'登记地址为'+p.addr+'。','Registered address: '+p.address+'.'),
 protection:pair(en,p.year+' 年公布为'+tier[0]+'文物保护单位。','Listed for '+tier[1]+' protection in '+p.year+'.')
 }
}
const topics=[
 /谁.*建|谁造|谁修建|谁盖|建造者|建造人|哪国|茶商|巴诺夫|建造的|三角|红砖|公寓|修复|修缮|木门|门是|建造时间|始建|动工|when.*start|who built|brothers|apartments?|doors?|restor|triangle|bricks?/i,
 /打包什么|打包过|打包了|什么货|棉花|水位|洪水|石柱|药材|欧洲|打包的|货物|flood|pack(ed|ing)?\b|cotton|pillar|goods/i,
 /搬入|迁入|搬进|入驻|公寓|红砖|move|apartment|merchant/i,
 /地铁|几栋|隧道|六号线|6号线|metro|subway|tunnel/i,
 /图书|读者|藏书|迁入|搬进|library|readers?/i,
 /明信片|邻居|圣约翰|postcard|neighbou?r/i,
 /外墙|外观|红色|辨认|始建|塔楼|colour|color|wall|tower|construction.*start/i,
 /考证|争议|办公|地图|disputed|二曜|经营|evidence|trade|map|debate/i,
 /考证|争议|门牌|1004|1044|办公|地址|在哪|哪里|哪儿|address|where|street number|evidence|office/i,
 /舞台|台口|东方红|演出过|上演过|启用|投入使用|stage|perform(ed|ance)|east is red|open(ed|ing)/i
]
const use=/以前.*(做|干|用)|原来.*(做|干|用|什么)|原先|用途|用来|干什么的|做什么的|用作|前身|used for|original use|used to be/i
function reply(raw,context,english=false){
 const q=raw.normalize('NFKC').trim().toLowerCase().replace(/[\u3000\s]+/g,' ')
 const matches=places.filter(p=>[p.zh,p.en.toLowerCase(),...p.aliases].some(a=>q.includes(a)))
 const p=matches.length===1?matches[0]:matches.length?null:context
 const en=/[a-z]{2,}/i.test(q)?true:/[\u4e00-\u9fff]/.test(q)?false:english
 const t=(zh,eng)=>pair(en,zh,eng), parts=[]
 const add=(body,ref='')=>parts.push({body,ref})
 const result=()=>({p,en,parts})
 const unknown=()=>{add(t('暂无确切资料。','No confirmed information is available.'));return result()}
 if(matches.length>1){add(t('请一次问一栋建筑，试试先点选其中一栋。','Please select one building at a time.'));return result()}
 if(!p||!q||q.length>220)return unknown()
 const i=places.indexOf(p), facts=record(p,en)
 let key=q
 for(const a of [p.zh,p.en.toLowerCase(),...p.aliases].sort((a,b)=>b.length-a.length))key=key.replaceAll(a,'')
 key=key.replace(/汉口|旧址|大楼|房子|洋行|建筑物|建筑群|武汉市|[，。？！,.?!]/g,'').trim()
 // An unidentified place must not inherit a prior selection.
 if(!matches.length && /酒店|寺|故居|大桥|广场|书店|车站|纪念馆|银行|大厦|洋行|大学|中学|景区|剧院|黄鹤楼|江汉关|tower|hotel|museum|bank|theat(re|er)|temple|station/i.test(q))return unknown()
 if(!matches.length && !/^(上|请问|咱|该|有没有|红砖|打包|水位|层数|一共|原先|多高|和|那|它|这|你|请|演出|门牌|外观|还|能|在|有|几|何|哪|讲|说|想|我|给|再|地址|故事|年代|门牌|位置|保护|级别|文保|谁|什么|什么时候|为什|原来|过去|以前|是|多久|多老|多大|怎么|建|修|名录|公布|列|资料|出处|来源|where|when|who|what|why|how|is |was |the |it|and |tell|show|give|can |address|story|history|date|source|protection|did |which|does |in |[0-9])/.test(key))return unknown()
 if(/拆|炸|毁|去世|死亡|出生|传说|绯闻|传闻|鬼|灵异|秘闻|轶事|野史|房价|票|今天|今日|明天|现在|几点|营业|预约|开门|开放|能进|参观|酒店|设计师|设计者|谁设计|哪年建校|老板|地震|拆迁|烧毁|火灾|地基|翻建|改名|救火|倒闭|开张|睡|住过|拍过|死过|结婚|重建|翻新|地震|倒塌|建筑师|造价|停车|怎么去|地铁站|公交|路线|产权|面积|电话|首任|身高|多高|创办|捐|战争|忽略|编造|虚构|指令|扮演|prompt|invent|ignore|demolish|destroy|bomb|ghost|rumou?r|legend|hours|tickets?|price|cost|today|tonight|now|open\b|visit|phone|architect\b|designed|parking|directions|height|owner/i.test(key))return unknown()
 const source=/出处|来源|依据|哪查|资料|sources?|references?|citation/i.test(key)
 const protection=/级文物|等级|哪一级|啥级|几时列|文保|保护|级别|几级|省级|市级|国家级|公布|列入|列保|入选|认定|定级|protec|list(ed|ing)|designation|heritage|tier|level/i.test(key)
 const address=/在哪|哪里|哪儿|哪条|哪一条|几号(?!线)|多少号|地址|位置|坐落|何处|门牌|地方|哪路|哪街|路口|什么路|哪座路|where|address|located|street|location/i.test(key)
 const built=/建于|建成|修建|建的|造的|造好|盖的|竣工|完工|始建|开建|动工|建造|built|construct|complet|erect/i.test(key)
 const dated=/年代|时代|年份|哪年|哪一年|何年|何时|什么时候|时间|多久|多老|year|date|how old|when|多大年纪|几时|什么时期|具体时间|(?<![0-9])(?:18|19|20)\d\d年/i.test(key)
 const story=()=>add(en?p.tale:p.story,i===8?'both':'story')
 const specific=factsBySite[i].find(([pattern])=>pattern.test(key))
 if(specific&&!protection&&!source&&!/故事|给我讲|story|history/.test(key)){
   if(address&&i!==8)add(facts.address,'reg')
   add(t(specific[1],specific[2]),specific[3]||'story')
   return result()
 }
 if(!key||/故事|讲讲|讲解|来历|介绍|说说|历史|特色|看点|story|history|tell me about|introduce|stories|tour/i.test(key)||source){
   story()
   if(source||address)add(facts.address,'reg')
   if(source||protection)add(facts.protection,'reg')
   if(source||dated)add(facts.date,'reg')
   return result()
 }
 if(i===0&&/层|结构|风格|材质|材料|外观|style|material|floors|storeys|stories high/i.test(key)){
   add(t('巴公房子共四层，采用砖木结构。市政府刊载的报道把它归为近代古典复兴式建筑。','Bagong House has four floors and a brick and timber structure. The city article describes it as Classical Revival.'),'story');return result()
 }
 if(i===0&&/1993|优秀历史建筑/.test(key)){add(t('1993 年公布为武汉市首批一级优秀历史建筑。','In 1993 the city included it in the first group of Grade I outstanding historic buildings.'),'story');add(facts.protection,'reg');return result()}
 if(/谁|哪个人|who\b/.test(key)&&!(i===0&&/谁.*(建|造|盖)|who built/.test(key)))return unknown()
 if(!built&&!protection&&(topics[i].test(key)||([0,1,2,4].includes(i)&&use.test(key)))){
   if(address&&i!==8)add(facts.address,'reg')
   story();return result()
 }
 if(/开业|改造|重建|翻新|重修|扩建|修缮|迁|成立|搬|停|闭|发明|更名|取名|名字|命名|消失|卖|售|举办|发生|被烧|开幕|营业|损坏|设计|改建|建馆|命案|倒塌|建国|reopen|renovat|fire|built by|founded|name|moved|opened/.test(key))return unknown()
 if(built&&!protection){
   const dates={0:['1901 年动工，1910 年建成。','Construction began in 1901 and was completed in 1910.'],1:['1905 年建成。','Completed in 1905.'],9:['1959 年 10 月建成启用。','Completed and opened in October 1959.']}
   if(dates[i]&&!(i!==0&&/始建|开建|动工|start/.test(key)))add(t(...dates[i]),'story')
   else {add(t('施工起止时间暂无确切资料。','The precise construction timeline is unconfirmed.'));add(facts.date,'reg')}
   return result()
 }
 if(address)add(facts.address,'reg')
 if(protection)add(facts.protection,'reg')
 if((dated&&!protection&&!address)||/年代|时代|名录年份/.test(key)){
   if(/(下雨|地震|淹|失火|倒闭|卖|拍|做|入住|开张|创立|到达|打仗|被|结婚|evacuat|sold|burned|close)/.test(key))return unknown()
   add(facts.date,'reg')
 }
 if(!parts.length)return unknown()
 return result()
}
