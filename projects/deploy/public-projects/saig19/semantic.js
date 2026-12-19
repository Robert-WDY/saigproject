// Fast, multi-label matching covers common restaurant topics before model results arrive.
const concepts=[
 ['环境',/环境|店内|店里|氛围|用餐体验|堂食|装修|卫生条件/,/环境|氛围|装修|装潢|堂食|座位|座椅|凳子|桌[椅面子]|餐桌|地[面板]|墙面|空间|宽敞|采光|明亮|昏暗|通风|空气|油烟|空调|闷热|太挤|拥挤|安静|吵|噪[音声]|嘈杂|音乐|灯光|隔音|洗手间|厕所|店[内里面]|门店|大堂|大厅|店铺|整洁|烟味|苍蝇|卫生间|环境卫生/],
 ['菜品',/菜品|餐品|饭菜|食物|吃的|菜肴|口味|味道|口感|菜怎么样|菜好吃/,/菜品|饭菜|餐品|菜肴|食物|食材|好吃|难吃|味道|口感|口味|入味|咸|辣|淡了|鲜[嫩美]|新鲜|油腻|肥腻|清爽|酱|鱼籽|鸡蛋|卤蛋|黄瓜|配菜|葱|香菜|面条|面食|一碗面|汤面|拌面|面[太好软硬凉糊坨冷热香筋劲]|筋道|劲道|嚼劲|坨|糊了|分量|份量|肉|米饭|饮料|酸梅汤|好喝|香味|吃饱|吃完|吃光|食欲|火候|调味|嚼不动|回甘/],
 ['服务',/服务|店员|态度|客服|接待|服务质量|服务体验|沟通/,/服务|店员|老板|前台|伙计|商家|店家|服务员|阿姨|小哥|态度|客服|回复|回应|没人[理回]|不理|理人|爱答不理|耐心|热情|冷漠|不耐烦|礼貌|客气|照顾|贴心|细心|用心|备注|招呼|接待|催单|理睬|帮忙|主动|解答|沟通|周到|体贴|招待|凶|笑脸|笑眯眯|笑盈盈|招手|白眼|搭理|送错|配错|漏送|少送|没给|喊了|叫了.{0,5}没人/],
 ['配送',/配送|物流|送餐|速度|送达|时效|等多久/,/配送|骑手|外卖员|送餐|物流|送达|送到|送来|准时|迟到|超时|等了|出餐|送得|送的[快慢]|迟迟|迟了|姗姗来迟|等.{0,5}(小时|分钟|半天|久)|速度/],
 ['包装',/包装|打包|餐盒|封装/,/包装|打包|餐盒|打包盒|漏[了出得]|洒|撒了|袋子|盒盖|盖子|封口|密封|分装|分开装|餐具|筷子|盒子/],
 ['价格',/价格|价钱|性价比|划算|贵不贵/,/价格|价钱|性价比|贵|实惠|便宜|划算|不值|物超所值|物美价廉|涨价|花了|多少钱|价位/],
 ['卫生',/卫生|安全|干净|食品安全/,/卫生|干净|异物|头发|虫|馊|变质|不新鲜|异味|酸臭|脏|油渍|黏手|粘手|擦桌|霉|拉肚子/],
 ['分量',/分量|份量|吃饱|多少|够吃/,/份量|分量|吃饱|吃不完|不够吃|量[足大小少]|太少|这么点|给得[很太]?多|管饱|撑到/]
];
const norm=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/\s/g,'');
const tagsFor=r=>concepts.filter(c=>c[2].test(r.text)).map(c=>c[0]);
const queryTags=q=>{
 const short=norm(q).replace(/有没有|有没有人|哪些|评价|相关|查找|找出|找一下|搜索|关于|提到|说到|涉及|有关|反映|大家|顾客|评论|反馈|怎么[样说]|如何|方面|的问题|的|一下|[？?，。]/g,'');
 return concepts.filter(c=>new RegExp('^(?:'+c[1].source+')$').test(short)).map(c=>c[0])
};
let semantic={q:'',ids:new Set(),note:''},semanticTimer;
const searchMatches=(r,q,l)=>{
 const w=norm(q);
 if(!w)return true;
 const tags=queryTags(w);
 if(norm(r.text).includes(w)||ref(r.id).includes(w)||tags.some(t=>tagsFor(r).includes(t)))return true;
 if(semantic.q===w&&semantic.ids.has(r.id))return true;
 if(/影响聊天|说话.{0,5}听不清|听不清.{0,6}说话|太吵|噪音/.test(w)&&/吵|嘈杂|隔音差|听不清|音乐太响|盖过聊天声/.test(r.text))return true;
 if(/坐着舒服|座位舒适|好不好坐/.test(w)&&/座[位椅]|宽敞|拥挤|靠窗|凳子|太挤/.test(r.text))return true;
 // A business topic searches customer feedback, not text added by the shop.
 return !tags.length&&[l?.reply,r.edit,r.revisionDraft,...(l?.versions||[]).map(v=>v.reply)].some(s=>norm(s).includes(w))
}
function startSearch(q,immediate=false){
 clearTimeout(semanticTimer);semantic.abort?.abort();
 const text=norm(q),state=semantic={q:text,ids:new Set(),note:'',abort:new AbortController()};
 const eligible=online&&text.length>=2&&text.length<=80&&!localRisk(text)&&!privateReply(text);
 if(!eligible)return;
 state.note='AI 正在补查';
 semanticTimer=setTimeout(async()=>{
  const groups=[];let bucket=[],size=0,skipped=0;
  for(const r of rows){
   if(r.private||localRisk(r.text)||privateReply(r.text)){skipped++;continue}
   if(bucket.length>=60||size+r.text.length>1700){groups.push(bucket);bucket=[];size=0}
   bucket.push(r);size+=r.text.length
  }
  if(bucket.length)groups.push(bucket);
  let done=0;
  for(const group of groups){
   if(semantic!==state)return;
   const controller=new AbortController();
   state.abort.signal.addEventListener('abort',()=>controller.abort(),{once:true});
   try{
    const out=await callModel({op:'search',question:text,reviews:group.map(r=>r.text)},controller);
    if(state!==semantic)return;
    if(!Array.isArray(out.indices))throw Error('invalid');
    for(const i of out.indices)if(Number.isInteger(i)&&group[i])state.ids.add(group[i].id);
    done++
   }catch{break}
  }
  if(semantic!==state)return;
  state.note=done&&done===groups.length?(skipped?'AI 已补查 · 部分仅本机匹配':'AI 已补查'):done?'AI 部分完成':'仅本机匹配';
  if(page===3||page===1)drawHistory();
  else if(page===0&&$('q')&&norm(query)===text){
   // Don't disturb a draft already being edited when the search finishes.
   if(document.activeElement===$('replyText')||$('modal').open)fillList(true);
   else fillList()
  }
 },immediate?0:650)
}
function pickTopic(topic){
 histQ=histQ===topic?'':topic;histIndex=0;startSearch(histQ,true);showLog()
}
function searchAll(){
 const q=query;go(3);histQ=q;startSearch(q,true);showLog()
}
