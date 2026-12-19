const url='https://www.jiangan.gov.cn/jaxxw/zfxxgk/fdzdgk/shgysy_41394/ggwhtyly/ggwhtyfw/202312/t20231215_2320835.shtml',list=[
[42,'巴公房子','1910','鄱阳街、洞庭街、兰陵路三街围合处','省',2021,'巴公|巴宫|巴公房'],
[54,'平和打包厂旧址','1905','青岛路10—12号，近鄱阳街','市',2011,'平和打包厂|平和厂'],
[21,'汉口美国领事馆旧址','1905','车站路1号（沿江大道170号）','省',2008,'美国领事馆|美领馆'],
[29,'汉口盐业银行大楼','1926','中山大道988号','省',2008,'盐业银行|盐业大楼'],
[30,'汉口商业银行大楼','1931','南京路64号','省',2008,'汉口商业银行|商业银行大楼'],
[33,'汉口东正教堂','1892—1895','鄱阳街38号','省',2014,'东正教堂|东正教会'],
[36,'中国实业银行大楼旧址','1935','江汉路22号','省',2014,'实业银行'],
[52,'汉口美最时洋行大楼','1896','一元路2号','市',1998,'美最时'],
[53,'汉口西门子洋行旧址','1920','中山大道1044号','市',1998,'西门子'],
[61,'武汉剧院','1959','解放大道1102号','市',2011,'武汉剧院']]
const source=x=>'<a target="_blank" rel="noreferrer" href="'+url+'">区政府名录 · 第 '+x[0]+' 项 ↗</a>',card=x=>box(x[1],'<mark>'+x[2]+' 年</mark>　'+x[4]+'级 · '+x[5]+' 年公布<p>'+x[3]+'</p>'+source(x))
let last=null,historyRows=[]
function answer(q,context=null){
 let found=list.filter(x=>new RegExp(x[6]).test(q)||q.includes(x[1]));let x=found.length===1?found[0]:found.length===0&&/^(那|它|这里|这栋|这座|在哪|几级|什么年代)/.test(q)?context:null
 if(found.length>1)return ['请一次问一栋建筑。',null]
 if(x&&x[0]===42&&/故事|讲讲|介绍/.test(q)&&!/拆|传闻|谁|设计|传说/.test(q))return ['在鄱阳街、洞庭街与兰陵路围合的街角，巴公房子的名录年代是1910年。1993年，它成为武汉首批一级优秀历史建筑之一，2021年又列为省级文物保护单位。',x]
 if(!x||/拆|毁|炸|死亡|去世|出生|翻修|改造|房价|入住|建造者|建材|外墙|建成|开业|票|开放|建筑师|楼层|几层|设计|传说|主人|故事|造价|电话|酒店|风格|产权|营业|面积|高度|身高|几点|谁|创办|原因|多高|怎么去|公交|地铁|路线|用途|施工|竣工|传闻|命名|停车|哪国|最早|曾经|颜色/.test(q))return ['暂无确切资料。可问名录地址、年代、保护级别或公布年份。',x]
 let key=q.replace(new RegExp(x[6]),'')
 if(key.length>5&&!/介绍|什么|哪里|哪儿|哪年|哪条|何时|地方|位置|坐落|地址|年代|年|时间|路|保护|级|公布|说说|文保|何处|门牌|历史|在哪|多老|多久/.test(key))return ['暂无确切资料。',x]
 return [x[1]+'，名录年代为 '+x[2]+' 年。登记地址为'+x[3]+'。属于'+x[4]+'级文物保护单位，公布年份为 '+x[5]+' 年。',x]
}
function ask(q){if(!q)return say('请输入问题');let [a,x]=answer(q,last);last=x;historyRows.unshift({q,a,x});go(1)}
function speak(){if(!window.speechSynthesis)return say('当前浏览器不支持朗读');speechSynthesis.cancel();let u=new SpeechSynthesisUtterance(historyRows[0]?.a||answer('巴公房子')[0]);u.lang='zh-CN';speechSynthesis.speak(u)}
function listen(){let R=window.SpeechRecognition||window.webkitSpeechRecognition;if(!R)return say('请换用支持语音的 Chrome 或 Edge，也可直接打字');let r=new R();r.lang='zh-CN';r.onerror=()=>say('未识别，请检查权限和网络或打字');r.onresult=t=>ask(t.results[0][0].transcript);r.start();say('请说出建筑名和问题')}
function view(i){
if(i===1)return '<div class="cols">'+box('您想去哪里？','<form onsubmit="event.preventDefault();ask(v(\'q\'))">'+field('建筑与问题','q','巴公房子在哪条街？')+'<button class="primary">查询</button></form>'+btn('语音提问','listen()')+btn('朗读答案','speak()')+'<hr>'+list.map((x,j)=>btn(x[1].replace('汉口',''),"ask(list["+j+"][1])")).join(''))+box('街巷回答',(historyRows.length?historyRows:[{q:'示例 · 巴公房子的年代？',a:answer('巴公房子')[0],x:list[0]}]).map(t=>line('<b>'+e(t.q)+'</b><p>'+e(t.a)+'</p>'+(t.x?source(t.x):'')+(t.a.includes('1993')?'　<a href="https://www.wuhan.gov.cn/sy/whyw/202205/t20220525_1976737.shtml" target="_blank" rel="noreferrer">市政府 · 巴公房子复活记</a>':''))).join(''))+'</div>'
if(i===2)return '<div class="cols">'+list.map(card).join('')+'</div>'
if(i===3)return box('按路名找建筑',['鄱阳街','中山大道','青岛路','南京路','一元路','车站路','解放大道','江汉路'].map(s=>line('<b>'+s+'　</b>'+list.filter(x=>x[3].includes(s)).map(x=>btn(x[1],"ask('"+x[1]+"在哪');")).join(''))).join(''))
if(i===4)return box('名录年代 · 从早到晚',[...list].sort((a,b)=>a[2].localeCompare(b[2])).map(x=>line('<mark>'+x[2]+'</mark>　'+x[1]+'　'+source(x))).join(''))
return box('江岸区文物保护单位名录','<p>武汉市江岸区政府公开资料。地址按名录转述，年代与公布年份分列，不把年代当作确切竣工时间。</p>'+list.map(x=>line(x[1]+'　'+source(x))).join(''))}
window.core={answer}
