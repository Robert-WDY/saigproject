'use strict';
// Client renderer. Only the values returned by facts() cross the reference boundary.
// No file names, source drawing commands, artwork, freeform notes or PDF text.
window.NewConcept=(()=>{
 const esc=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
 const two=n=>String(n).padStart(2,'0'),times=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
 const roleNames=['市集摊位','迎宾装置','合影背景','主题造型','互动展示','演出背景','签到接待','导视','产品展台'];
 const scenes=['自动判断','民歌展演','亲子活动','品牌发布','会议庆典','体育活动'];
 const themes=['江岸剪纸','星夜声场','晴空拼色'];
 function inferRole(s,i){
  if(/市集|摊位|集市/.test(s))return 0;
  if(/气球|入口|迎宾/.test(s))return 1;
  if(/签到/.test(s))return 6;
  if(/演出|舞台|柱子|讲台/.test(s))return 5;
  if(/导视|指引/.test(s))return 7;
  if(/产品|新品|展台/.test(s))return 8;
  if(/打卡|合影|拍照/.test(s))return 2;
  if(/灯笼|主题造型/.test(s))return 3;
  if(/互动/.test(s))return 4;
  return [2,4,3][i%3]
 }
 function groups(d){
  const rows=d.rows||[],nodes=d.route?.nodes;
  if(nodes?.length)return nodes.map((n,i)=>({name:n.name,ref:n.id,items:rows.filter(r=>r.point===n.id)}));
  if(rows.some(r=>r.picKey)){
   const a=[];
   for(const r of rows){
    if(r.picKey)a.push({name:r.name,ref:r.loc,items:[]});
    if(a.length&&!r.fixed)a.at(-1).items.push(r)
   }
   return a
  }
  const text=[d.scope,d.brief].join(' '),request=text.match(/市集|摊位|入口|迎宾|签到|导视|指引|打卡|合影|拍照|互动|舞台|演出区|产品展台/g)||[];
  return [...new Set(request.length?request.map((s,i)=>inferRole(s,i)):[6,2,5])].map(role=>({name:roleNames[role],items:[],role}))
 }
 function roles(d){
  let ordinary=0;
  return groups(d).map((g,i)=>{
   const desc=[g.name,...g.items.map(r=>r.name)].join(' ');
   const r=g.role??(/KT板/.test(desc)&&g.items.length===1&&/市集|摊位/.test((d.scope||'')+(d.brief||''))?0:inferRole(desc,ordinary));
   if([2,3,4].includes(r)&&!/灯笼/.test(desc))ordinary++;
   const selected=roleNames.indexOf(d.design?.roles?.[i]);
   return {...g,role:selected===-1?r:selected}
  })
 }
 function dims(s){
  const part=String(s||'').normalize('NFKC').replace(/米/g,'m');
  const m=Array.from(part.matchAll(/(\d+(?:\.\d+)?)\s*(mm|cm|m)?\s*[*xX×]\s*(\d+(?:\.\d+)?)\s*(mm|cm|m)?/g));
  return m.slice(0,/总尺寸/.test(part)?1:2).map(x=>{
   const u=x[4]||x[2]||'',v=x[2]||u;
   return x[1]+(u===v?'':v)+'×'+x[3]+(u?' '+u:'（单位待核）')
  }).join(' / ')
 }
 const allowedTitle=s=>String(s||'').replace(/\s+/g,' ').trim();
 function facts(d){
  const design=d.design||{},context=[d.kind,d.title,d.brief,d.scope].join(' ');
  const type=scenes.indexOf(design.type);
  const kind=type>0?type:/民歌|音乐|演出|展演|歌会|合唱|音乐节/.test(context)?1:/亲子|儿童|家庭|幼儿|毕业/.test(context)?2:/产品|品牌|发布会|新品/.test(context)?3:/运动|体育|赛事/.test(context)?5:4;
  const name=allowedTitle(design.name)||((d.ext==='brief'&&!d.plan&&!d.route||d.titleChanged)&&d.title!=='新活动'?allowedTitle(d.title):'')||scenes[kind];
  const city=name.match(/([一二三四五六七八九]|\d{1,2})城/);
  const cities=city?Number(city[1])||'零一二三四五六七八九'.indexOf(city[1]):0;
  const style=themes.indexOf(design.style),version=Number.isInteger(design.version)?design.version%3:0;
  const points=roles(d).map(({items,role},i)=>{
   const format=items.map(r=>dims(r.spec)).filter(Boolean);
   const q=role===0?Number(items[0]?.mult>1?items[0].mult:context.match(/(\d+)\s*(?:个|套)?\s*(?:文创)?摊位/)?.[1]||String(items[0]?.spec).match(/共\s*(\d+)\s*套/)?.[1]||0):0;
   return {id:'P'+two(i+1),role,size:format[0]||'',q:Number.isSafeInteger(q)&&q>0?q:0}
  });
  const audience=String(d.people||'').match(/^\d+\s*人$/)?.[0]||'';
  const owner=/原单位提供|甲供|由.*提供/.test(d.scope||'');
  const boundary=/水上演出.*(负责|委托|另行)/.test(d.scope||'');
  return {name,cities,kind,style:style>=0?style:[0,0,2,1,0,2][kind],version,points,audience,owner,boundary,
   headline:allowedTitle(design.headline),invitation:allowedTitle(design.invitation),outdoor:/户外|室外|露天|沿岸|滨水|沿街/.test(context),
   date:/^\d{4}年\d+月\d+日$/.test(d.date||'')?d.date:''}
 }
 // Each concept changes both the guest action and the art direction.
 const ideas=[
  [],
  [
   ['把这条街唱成一首歌','先听一句，再接一句','把逛街的脚步变成节拍。观众从摊前学一句短调，沿途找同伴接唱，最后把这句歌带到演出区。','你家乡的第一句歌，怎么唱？','接唱','先请领唱示范一个短句，等观众应答后再接下句。最后一遍留给全场清唱。','听一句','接一句','合一曲'],
   ['一城一拍，沿街成曲','用双手加入合奏','把短、长、停三种拍法画进物料。来宾可跟着做，也可只看，沿途学会的节奏在演出区合成一段前奏。','给家乡拍一段节奏。','击拍','领唱用手势指挥左、右两组先后拍手，第三轮合拍后直接起唱。','看手势','跟两拍','合节奏'],
   ['让乡音找到回声','一问一答的街头歌会','沿线用同一个问题邀请观众说出家乡话。同行者用自己的方言回应，在主场听不同口音唱同一段旋律。','用家乡话，叫一声朋友。','对答','主持人先用两种乡音打招呼，再请观众选择一种回应，随后交给演唱者。','认乡音','说家乡','听回声']
  ],
  [
   ['把今天画进明天','大手和小手共同完成一幅画','孩子先选一个喜欢的图形，家长沿途寻找它的另一半。两人用手势补全图形，在终点留下一张成长照。','和我一起，拼个太阳。','拼图','主持人邀请孩子举起双手，家长接上另一半圆弧，摄影师从正面记录。','认图形','找搭档','拼合影'],
   ['跟着小脚印出发','让孩子带路','从图形中选一个小向导，孩子寻找下一枚同形标记，大人跟随，最后由孩子讲述最喜欢的一站。','下一步，听你的。','带路','让孩子指向刚才找到的标记，家长复述孩子的发现。','选向导','找脚印','讲发现']
  ],
  [
   ['让体验先开口','一件产品，三次接触','先让来宾说出一个使用难题，再看演示如何解决，最后在试用区亲手验证。讲解词从来宾的问题开始。','如果只解决一个问题呢？','试用','演示人员按同一条件展示操作前后差异，邀请来宾复做一次。','说需求','看演示','亲手试'],
   ['把细节放大','沿着产品的一处细节展开','入口只展示一处局部轮廓，体验区补全操作过程，主场揭开完整产品，形成从猜测到验证的记忆。','从一个细节，猜到答案。','探索','发布人先回看大家的猜测，再展示实物并演示关键动作。','看局部','想用途','见全貌']
  ],
  [
   ['在此相遇，共写下一程','让陌生人有话可说','来宾先想一个想交流的问题，途中与同伴交换看法，主场从这些问题切入，让讨论自然延续。','今天，你想遇见谁？','交流','主持人向两侧各征集一个问题，邀请主讲人选一个作开场回应。','见面','交换','共议'],
   ['把记忆带到下一站','让过去的故事引出新的约定','用一件旧事打开话题，再邀请来宾说出下一次相见前想完成的小目标，最后以集体合影收束。','下次见面，我们会在哪里？','回忆','邀请一位老朋友和一位新朋友各说一句期望，再请全体合影。','回看','相识','约定']
  ],
  [
   ['起跑之前，先为彼此喝彩','把观众也带进赛场','入口展示助威手势，队伍在候场区约定口号。轮到本队入场时，由看台回应，队员按指定路线通过。','把掌声送给下一队。','助威','主持人交替指向看台和队伍，带领一次应答后立即放行。','认队伍','练手势','齐助威'],
   ['接力的第一棒','从场外到场内传递手势','每支队伍创作一个短手势，下一队模仿并接续。观众可在看台完成动作，场内人员持续前行。','轮到你，接住这一棒。','接力','由领队先做示范，下一队出场时接上动作。','看示范','做动作','传下去']
  ]
 ];
 function script(f){
  const recipe=ideas[f.kind][f.version%ideas[f.kind].length], [hook,sub,story,question,act,final,...beats]=recipe;
  const prompt=f.invitation||question;
  const theme=f.headline||hook,market=f.points.find(p=>p.role===0),count=market?.q;
  const plan=f.points.map((p,i)=>{
   const n=f.points.filter(pr=>pr.role===p.role).indexOf(p);
   const parts=[
    [count?count+' 个摊位，一路串场':'摊位串场',count>=3?'把 '+count+' 个摊位分成三段，按摊位号连续排版。上片写段名，下片居中留给商户，右侧标摊位号。':'上方先让人看清分区和编号，下方留出商户信息。把参与提示放在侧边，避免顾客停在交易口。','摊前不排体验队，互动移到侧面。首摊打样后对照整排检查编号。'],
    ['在街口抛出一个问题','把“'+prompt+'”放在迎客面，只留一句。迎宾人员先示范，让愿意参与的来宾走向侧边，其他人可以直接通过。','确认底座和配重。'+(f.owner?'甲供物件单独核尺寸与固定点，未验收前不并入画面。':'入口留出双向通行和应急空间。')],
    ['给两个人留一处空白','画面分成相向的两翼，让人物站在中央成为画面的一部分。一个人发起，另一个人回应，照片记录“'+act+'”的一瞬。','先用手机横竖各试拍一次，核对人脸、标题和拼缝，排队区设在镜头侧后方。'],
    ['把主标题留在天际线','高处只读活动名，近处再看到“'+beats[1]+'”。轮廓向两边展开，人物停在中央，拍摄方向避开通行人流。','造型为背景示意，不作可穿行门洞。复核拼片、支撑、配重和顶部安全距离。'],
    ['给旁观者一个加入的机会','左侧提出“'+prompt+'”右侧用图形示范如何回应。两人站在左右两侧，交换角色再做一次，给下一组让位。','当等候人员侵占通道时，改为单组即看即走。工作人员站侧面，不挡住示范图形。'],
    [f.kind===2?'让两代人同框':'把最后一句交给观众',final,'背景中部给表演者留空。开场前检查人物遮字和两侧通道。台体、音响及演职人员另行确认。'],
    ['到场先分流','把签到和咨询分开。完成签到后，接待人员用“'+prompt+'”引出主题，顺势指向下一处体验。','确认名单与接待分工，队尾不得占用场地入口。'],
    ['在转弯前给出方向','远处只看目的地和箭头。把“'+beats[1]+'”留在到达面，让经过的人先找到路再读内容。','现场确认每个箭头朝向，从来宾来向步行复核，不遮挡原场地安全标识。'],
    ['把体验交给来宾','台面只保留一件示范物。先做一次完整操作，再退到侧面请来宾复做，结束后复位。','核对供电与走线、台面承重和看护分工，未通电时准备静态说明。']
   ][p.role];
   return {...p,title:parts[0]+(n?' · '+two(n+1):''),copy:parts[1],check:parts[2],beat:beats[Math.min(2,Math.floor(3*i/f.points.length))]}
  });
  return {theme,sub,story,prompt,act,final,beats,plan}
 }
 const palettes=[
  ['#173b3b','#fff6de','#c54226','#ffb33d','#15786d','#95bf9e','#eddfbc','#812e25'],
  ['#101735','#f0eeff','#6748e9','#ff9d65','#156798','#58d9d2','#d9d8ff','#302788'],
  ['#182c58','#fff6e9','#ed5346','#ffca38','#157ec5','#68d4ca','#ffdfbd','#973952']
 ];
 const rect=(x,y,w,h,c,r=0)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`;
 const circle=(x,y,r,c)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
 const path=(s,c,line='none',w=1)=>`<path d="${s}" fill="${c}" stroke="${line}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;
 const line=(x,y,a,b,c,w=1)=>path(`M${x} ${y}L${a} ${b}`,'none',c,w);
 const group=(trans,s,op=1)=>`<g transform="${trans}" opacity="${op}">${s}</g>`;
 const place=(x,y,k,s,op)=>group(`translate(${x} ${y}) scale(${k})`,s,op);
 const zen="'STSong','SimSun','Songti SC',serif",sans="'Microsoft YaHei','PingFang SC',sans-serif";
 const text=(x,y,s,size,c,weight=400,max=1460,anchor='start',serif=false)=>`<text x="${x}" y="${y}" fill="${c}" font-family="${serif?zen:sans}" text-anchor="${anchor}" font-size="${Math.min(size,max/Math.max(1,Array.from(String(s)).length))}" font-weight="${weight}">${esc(s)}</text>`;
 function wrap(x,y,s,n,size,c,leading=size*1.6){
  const lines=[];let r='';
  for(const v of s){if(r.length>=n&&!/^[。，？！、”]/.test(v)){lines.push(r);r=''}r+=v}
  if(r)lines.push(r);
  return lines.map((v,i)=>text(x,y+i*leading,v,size,c)).join('')
 }
 function draw(f){
  const [ink,paper,red,gold,teal,mint,sand,deep]=palettes[f.style],a=script(f);
  const dark=f.style===1,festival=f.style===0,fg=dark?paper:ink,bg=dark?ink:paper,accent=dark?gold:red;
  const pages=[],seed=Array.from(f.name).reduce((v,s)=>(v*33+s.codePointAt(0))%65521,71)+f.version*717;
  const rand=i=>Math.abs(Math.sin(seed+i*47.7)*13579)%1;
  const defs=`<defs>
   <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${dark?'#202c69':'#f4dfb2'}"/><stop offset="1" stop-color="${dark?'#975e95':'#fff6df'}"/></linearGradient>
   <linearGradient id="floor" x2="0" y2="1"><stop stop-color="${dark?'#383560':'#e7d8ba'}"/><stop offset="1" stop-color="${dark?'#191831':'#fff8e7'}"/></linearGradient>
   <pattern id="lines" width="11" height="11" patternUnits="userSpaceOnUse" patternTransform="rotate(32)"><path d="M0 0V11" stroke="${paper}" opacity=".22" stroke-width="3"/></pattern>
   <pattern id="flecks" width="180" height="130" patternUnits="userSpaceOnUse">${times(95,i=>circle(rand(i)*180,rand(i+100)*130,rand(i+123)*1.3,paper))}</pattern>
   <clipPath id="mock"><rect x="0" y="0" width="960" height="670" rx="3"/></clipPath></defs>`;
  function wave(j,y,c,depth,index=0){
   let d='M-100 '+y;
   for(let k=0;k<7;k++){
    const i=k+71*j+index*100;
    d+=`q85 ${(rand(i)-.47)*depth*2} 160 ${(rand(i+3)-.48)*depth}`
   }
   d+='V800H-100Z';
   return path(d,c)+(j%2===0?path(d,'url(#lines)'):'')
  }
  function ray(x,y,r,num,c){
   return place(x,y,1,times(num,k=>group('rotate('+360*k/num+')',line(0,-r*1.07,0,-r*1.36,c,2))))
  }
  function emblem(r,b){
   if(f.kind===1)return path('M0 0V-85L65-98V-15M0-71L65-84','none',b,8)+group('rotate(-22)',`<ellipse cx="-13" cy="-1" rx="19" ry="12" fill="${b}"/>`)+group('translate(65 -15) rotate(-22)',`<ellipse cx="-13" cy="0" rx="19" ry="12" fill="${b}"/>`);
   if(f.kind===2)return times(7,k=>group('rotate('+k*360/7+')',circle(0,-37,24,b)))+circle(0,0,20,r);
   if(f.kind===5)return times(3,k=>place(k*30,0,1,path('M-50 28L-7-36H12L-31 28Z',b)));
   return times(8,k=>group('rotate('+k*45+')',path('M-8 -20L0-74 8-20 0-8Z',b)))
  }
  function mark(x,y,k,c=paper){return place(x,y,k,emblem(red,c))}
  function mural(i){
   const drift=rand(i+701)*95;
   let art=rect(0,0,960,670,bg);
   if(festival){
    art+=ray(657,216,130, 60,gold)+circle(657,216,130,red);
    art+=times(3,j=>wave(j,355+j*50,mint,95,i+j));
    art+=wave(1,396,teal,124,i+4)+wave(4,473,ink,124,i+6);
    art+=path('M-40 503Q350 655 560 416T1030 318L1030 800H-40Z',red)+path('M-40 543Q363 674 583 447T1030 362L1030 800H-40Z',deep);
    art+=times(17,k=>path(`M-30 ${518+k*8}Q${350+drift} ${678+k*4} ${564+k*6} ${433+k*10}T1030 ${346+k*10}`,'none',k%4?gold:paper,k%4?1.5:3));
    art+=times(6,j=>place(198+j*56,108+rand(36+j)*125,.55+rand(70+j)*.48,path('M-23-7Q-10-12 0 0Q7-16 23-13Q7-10 0 5Q-12-5-23-7',ink)))
   }else if(dark){
    art+=times(105,j=>circle(rand(j)*960,rand(j+802)*530,rand(13+j)*2.1,paper));
    art+=times(13,j=>`<circle cx="560" cy="323" r="${75+j*22}" stroke="${j%2?red:teal}" stroke-width="${j%2?12:3}" fill="none"/>`);
    art+=circle(560,323,102,gold)+times(71,j=>rect(12+j*14,490-rand(i*30+j)*240,7,400,j%4?teal:mint,4));
    art+=times(15,k=>path(`M0 ${481+k*5}Q280 ${188+k*6} 552 ${429+k*9}T1000 ${331+k*10}`,'none',k%3?gold:paper,2))
   }else{
    art+=times(6,k=>group(`translate(${k*167-18} ${200+rand(i+k)*160})`,rect(0,0,167,600,[teal,red,gold,mint][(k+i)%4],83)));
    art+=times(20,k=>circle(rand(k+i*7)*880+35,rand(k+88)*220+43,3+rand(k+200)*16,[gold,mint,red,teal][k%4]));
    art+=path('M0 540Q280 360 563 553T1050 430V790H0Z',ink)
   }
   art+=times(4,j=>mark(275+j*142,505-j*32+Math.sin(i+j)*52,.28+j*.035,j%2?paper:gold));
   return art+place(0,0,1,rect(0,0,960,670,'url(#flecks)'),.35)
  }
  
  function sheet(label,art,tag=''){
   const num=two(pages.length+1);
   const header=line(72,84,1528,84,fg,1)+text(72,56,f.name,25,fg,650,1020)+text(1528,56,num+'   /   '+label,22,fg,600,395,'end');
   const foot=line(72,820,1528,820,fg)+text(72,864,tag||'活动布置提案     /     创意沟通稿',20,fg)+text(1528,864,'AI 生成效果示意 · 非实景照片',20,fg,500,520,'end');
   const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900">${defs}${rect(0,0,1600,900,bg)}<g id="design">${art}</g>${header}${foot}</svg>`;
   pages.push({label,svg})
  }
  const frame=(s,x=640,y=116,w=888,h=670)=>group(`translate(${x} ${y}) scale(${w/960} ${h/670})`,`<g clip-path="url(#mock)">${s}</g>`);
  const label=(y,s)=>text(72,y,s,22,accent,700,500);
  function heading(x,y,v,c,w=545,sz=68){
   const cut=v.indexOf('，'),mid=v.includes('唱成')?v.indexOf('唱成'):Math.ceil(v.length/2);
   const parts=v.length<=7?[v]:cut>1&&cut<v.length-2?[v.slice(0,cut),v.slice(cut+1)]:[v.slice(0,mid),v.slice(mid)];
   return parts.map((s,i)=>text(x,y+i*(sz+19),s,sz,c,800,w,'start',true)).join('')
  }
  sheet('视觉主张',frame(mural(0),570,106,965,692)+label(193,scenes[f.kind]+'    /    '+themes[f.style])+heading(72,323,a.theme,fg,475,80)+text(72,534,a.sub,31,fg,600,465)+line(73,581,510,581,accent,3)+
   text(72,663,a.beats.join('   ·   '),29,fg,500,473)+text(72,745,[f.date,f.audience].filter(Boolean).join('　'),22,fg));
  const journey=a.plan.slice().sort((p,b)=>[1,6,7,0,8,4,2,3,5].indexOf(p.role)-[1,6,7,0,8,4,2,3,5].indexOf(b.role));
  const steps=[a.prompt,'把停留区安排在主通道一侧。同行者轮流发起和回应，路过的人仍可直接通行。',a.final];
  sheet('体验设计',text(72,185,a.sub,58,fg,750,1340,'start',true)+wrap(74,252,a.story,48,27,fg,42)+
   times(3,j=>{
    const x=72+496*j,c=[teal,red,dark?deep:ink][j];
    return rect(x,364,462,407,c,4)+text(x+34,436,'0'+(j+1),42,paper,600)+mark(x+373,453,.47,gold)+text(x+34,525,a.beats[j],46,paper,700)+wrap(x+35,595,steps[j],15,24,paper,36)
   }));
  for(let start=0;start<journey.length;start+=6){
   const groupPlan=journey.slice(start,start+6),coords=groupPlan.map((p,j)=>[215+(j>=3?5-j:j)*435,j<3?375:636]);
   let lineArt=text(72,166,'来宾从哪里开始，在哪里停留',48,fg,750)+text(72,220,'建议游览顺序    /    编号对应物料组，箭头仅表达先后关系。',24,fg);
   lineArt+=path(coords.map(([x,y],k)=>(k?'L':'M')+x+' '+y).join(' '),'none',dark?teal:mint,10);
   groupPlan.forEach((p,j)=>{
    const [x,y]=coords[j],angle=j===2?90:j>=3?180:0;
    if(j<coords.length-1)lineArt+=group(`translate(${x} ${y}) rotate(${angle}) translate(${j===2?130:232} 0)`,path('M-12 -14L6 0-12 14','none',accent,6));
    lineArt+=circle(x,y,64,j%2?red:teal)+text(x,y+11,p.id,30,paper,700,100,'middle')+text(x,y+(j<3?-88:108),roleNames[p.role]+(p.q?' × '+p.q:''),29,fg,650,350,'middle');
   });
   sheet('点位关系',lineArt,'概念动线     /     未按比例绘制，实际坐标与通道宽度须现场测量')
  }
  function person(x,y,height,i){
   const jacket=[teal,red,gold,paper,deep][i%5],hair='#181c30',skin='#d99269';
   const body=`<ellipse cx="5" cy="0" rx="32" ry="6" fill="${ink}" opacity=".22"/>`+
    path('M-10-52L-14-4H-7L1-40 9-3H16L11-52Z',hair)+path('M-15-7L-21 0H-6V-7ZM8-6V0H23L14-7Z',deep)+
    path('M-13-79Q0-87 13-79L17-44H-16Z',jacket)+rect(-5,-87,10,9,skin)+circle(0,-93,10,skin)+
    path('M-10-89Q-17-108 2-105Q14-105 11-95L-4-98-9-88Z',hair)+
    (i%2?path('M-10-77L-22-60L-30-73M11-77L20-58L18-48','none',jacket,7)+circle(-31,-75,3.5,skin)+rect(-40,-91,10,16,hair,1):
     path('M-11-77L-19-52M11-77L23-55','none',jacket,7)+circle(24,-53,4,skin)+rect(10,-48,21,20,deep,2)+path('M15-46Q19-62 24-46','none',deep,2));
   return place(x,y,height/105,body)
  }
  function landscape(i){
   let art=rect(0,0,960,670,'url(#sky)')+circle(803,110,58,dark?paper:gold);
   if(festival)art+=times(3,k=>wave(k+8,224+k*63,k===0?mint:teal,62,i));
   else art+=times(23,k=>rect(k*45,167+rand(k)*118,42,370,dark?deep:mint));
   art+=rect(0,325,960,150,dark?deep:mint)+times(55,k=>line(rand(k+50)*860,330+rand(k)*116,rand(k+50)*860+75,330+rand(k)*116,paper,1));
   art+=rect(0,444,960,250,'url(#floor)')+times(12,k=>line(480,368,k*180-450,690,sand,1))+times(6,k=>line(0,460+7*k*k,960,460+7*k*k,sand));
   art+=times(12,k=>rect(k*90,383,4,66,ink))+rect(0,381,960,5,ink)+rect(0,414,960,2,ink);
   for(const [x,y,k] of [[38,460,1],[910,464,.93],[102,438,.64],[844,427,.58]]){
    art+=place(x,y,k,path('M-9 0L-4-179 -40-223 -33-229 0-196 16-259 21-250 5-168 8 0Z',ink)+times(36,j=>circle(rand(j*11)*142-71,-140-rand(j*7)*183,rand(j*9)*35+18,[teal,mint,ink][j%3])))
   }
   return art
  }
  function booth(i,k){
   const panel=[teal,red,ink][k],w=330;
   return rect(15,-263,7,260,ink)+rect(308,-263,7,260,ink)+rect(26,-260,274,184,deep)+rect(31,-220,263,142,paper)+
   path('M0-233L165-326 330-233Z',paper)+times(5,j=>path(`M165-326L${j*66} -233h33Z`,panel))+
   rect(0,-233,w,29,panel)+rect(82,-240,165,77,panel)+line(91,-232,237,-232,gold,2)+
   text(166,-193,a.beats[k],26,paper,700,135,'middle')+
   times(4,j=>rect(58+j*58,-88-rand(i+23+j)*44,35,52,j%2?mint:gold,3))+rect(-5,-90,340,11,ink)+
   rect(0,-79,w,79,panel)+times(4,j=>path(`M0 ${-25+5*j}Q98 ${-81+j*5} 171 ${-41+j*5}T330 ${-39+j*5}`,'none',gold,2))+
   rect(251,-74,64,64,paper)+text(283,-31,two(i+1),27,panel,700,54,'middle')
  }
  function scene(p,i){
   const r=p.role;
   let s=landscape(i)+path('M64 508L750 508 934 572 249 572Z',dark?ink:'#c5b79a');
   const title=(x,y,w,size=30,c=paper)=>text(x,y,f.name,size,c,700,w,'middle',true);
   const wavefront=(x,y,w)=>place(x,y,w/550,times(8,k=>path(`M0 ${k*5}Q97 ${-120+k*5} 267 ${-48+k*5}T550 ${-50+k*5}`,'none',gold,2)));
   if(r===0){
    s+=place(668,470,.79,booth(Math.max(0,(p.q||3)-1),2))+place(395,509,.96,booth(Math.max(0,Math.floor((p.q||3)/2)),1))+place(9,562,1.2,booth(0,0))+person(585,552,179,3)+person(717,569,205,0)
   }else if(r===5){
    s+=rect(147,97,675,414,ink)+frame(mural(i+7),155,104,658,390)+rect(200,126,567,73,ink)+title(482,174,521,39)+
     times(2,k=>rect(104+k*698,174,74,328,red)+mark(130+k*698,261,.37,gold)+times(6,j=>line(112+k*698+j*10,337,112+k*698+j*10,487,gold,2)))+
     path('M111 479H855L910 552H48Z',teal)+rect(48,551,862,33,ink)+times(2,k=>rect(123+662*k,433,49,81,ink)+times(6,j=>line(130+662*k,443+j*7,165+662*k,443+j*7,mint)))+
     person(438,507,163,1)+person(536,507,f.kind===2?102:164,3)+times(2,k=>rect(408+k*102,390,3,122,ink)+line(409+k*102,390,431+k*102,375,ink,5))
   }else if(r===2){
    s+=path('M131 522V270Q131 119 322 119H407V522Z',ink)+path('M144 509V284Q144 135 335 135H407V509Z',teal)+
     path('M553 517V179H656Q828 179 828 354V517Z',deep)+path('M553 507V166H645Q813 166 813 341V507Z',red)+
     ray(696,309,57,26,gold)+circle(696,309,57,gold)+mark(245,308,.94)+title(287,413,210,24)+
     wavefront(151,463,255)+wavefront(553,454,257)+person(456,538,207,1)+person(528,538,f.kind===2?119:198,0)
   }else if(r===3){
    s+=circle(480,272,219,red)+ray(480,272,167,60,gold)+circle(480,272,181,ink)+title(480,254,298,32)+text(480,305,a.sub,22,paper,500,250,'middle')+
     times(2,j=>group('translate(480 0) scale('+(j?-1:1)+' 1)',path('M-387 518V273Q-299 199-232 347T-5 374V518Z',teal)+wavefront(-385,467,380)))+
     times(2,k=>line(143+k*672,210,143+k*672,262,ink,3)+circle(143+k*672,264,29,red)+rect(140+k*672,291,6,27,gold))+
     person(501,541,191,2)
   }else if(r===4||r===7){
    s+=times(3,j=>{
     const x=129+j*242,y=119+j*47,c=[ink,red,teal][j];
     return path(`M${x} 515V${y}l214 -26V517Z`,deep)+rect(x+10,y,204,517-y,c)+mark(x+90,y+102,.49,gold)+
      text(x+111,y+184,a.beats[j],31,paper,650,159,'middle')+wavefront(x+10,463,202)
    })+person(358,567,210,3)
   }else{
    s+=rect(160,135,637,371,ink)+rect(169,143,625,356,red)+
     times(8,j=>path(`M170 ${465-j*8}Q294 ${266-j*5} 496 ${411-j*6}T793 ${323-j*5}`,'none',gold,3))+
     title(481,222,505,43)+text(481,282,a.prompt,24,paper,500,520,'middle')+
     (r===1?times(5,j=>rect(93+j*34,336+j*26,35,176-j*26,[ink,mint,teal][j%3],16))+mark(196,401,.5,gold):
       rect(266,415,430,126,ink)+rect(252,402,458,17,paper)+title(475,491,368,28))+person(413,527,194,0)
   }
   return s+person(838,625,226,1)+place(0,0,1,rect(0,0,960,670,'url(#flecks)'),.16)
  }
  a.plan.forEach((p,i)=>{
   const facts=p.size?'报价规格　'+p.size:'规格待复测';
   sheet(p.id+'    '+roleNames[p.role],frame(scene(p,i))+label(178,p.id+'     /     '+roleNames[p.role])+heading(72,275,p.title,fg,514,55)+
    wrap(72,439,p.copy,19,25,fg,40)+line(72,617,563,617,accent,2)+
    text(72,664,facts,23,accent,650,526)+wrap(72,714,p.check,22,22,fg,33),'空间设计     /     材质、结构及安装条件以现场复核为准')
  });
  const market=a.plan.find(p=>p.role===0&&p.q>=3);
  if(market){
   const n=market.q;
   sheet('市集落版',text(72,167,'让 '+n+' 个摊位排成三个段落',50,fg,750)+text(72,224,'利用原有上下两块画面传递编号和参与提示。示意位置供试排，不新增电子设备。',25,fg)+
    times(3,j=>{
     const first=Math.floor(n*j/3)+1,last=Math.floor(n*(j+1)/3);
     const x=72+j*496,c=[teal,red,dark?deep:ink][j];
     return text(x,317,two(first)+'  —  '+two(last),28,accent,700)+rect(x+104,355,240,112,c)+text(x+224,424,a.beats[j],35,paper,700,196,'middle')+
      rect(x,492,448,105,c)+mark(x+46,559,.33,gold)+text(x+224,557,'商户名称',26,paper,600,200,'middle')+text(x+403,558,two(first),25,paper,700,58,'middle')+
      wrap(x,668,[a.prompt,'同行者按上片的提示回应。走到分段交界时，留意下一种颜色。','把沿途学会的动作带到最后一站。集中表演结束时可分散回逛。'][j],17,24,fg,37)
    }),'分区提议     /     商户名单、摊位顺序及可视面须在批量制作前确认')
  }
  if(f.kind===1&&f.cities>=2&&f.cities<=12){
   const n=f.cities,per=Math.ceil(n/3),method=['短句','节拍','乡音'][f.version];
   const cues=[
    ['00′00″','起声','领唱示范一段已确认可用的'+method+'。主持人举手示意听，落手示意回应。'],
    ['00′30″','接力','依节目单选取各城的'+method+'，每城约 '+Math.floor(108/n)+' 秒。示范一次、观众回应一次，停一拍再交接。'],
    ['02′18″','合声',a.final],
    ['02′50″','收束','主持人报出下一场节目。引导员从两侧分流，留出表演区正前方通道。']
   ];
   const line1='把 '+n+' 座城的'+method+'排进三分钟';
   let panel=text(72,172,line1,49,fg,700)+text(74,226,'建议环节，待导演确认曲目与排练节奏。每个圆点代表一座城，按节目单顺序依次回应。',24,fg);
   for(let i=0;i<n;i++){
    const x=146+i%per*(425/Math.max(1,per-1)),y=355+Math.floor(i/per)*163;
    panel+=circle(x,y,51,[teal,red,dark?deep:ink][Math.floor(i/per)])+text(x,y+10,two(i+1),30,paper,700,87,'middle');
    if(i%per<per-1&&i+1<n)panel+=line(x+51,y,x+(425/(per-1))-51,y,accent,2)
   }
   sheet('演出互动',panel+cues.map(([time,title,copy],i)=>{
    const y=302+i*124;
    return line(714,y-30,1528,y-30,accent)+text(714,y+10,time,25,accent,700)+text(852,y+10,title,26,fg,700)+wrap(962,y+10,copy,24,22,fg,32)
   }).join(''),'流程建议     /     使用现有演出主持与扩声条件，不在本次布置报价中新增节目费用')
  }
  const items=[['定稿前',f.owner?'由双方核对甲供物件的实物、可使用范围和固定方式。本版先留出摆放空间，未套用旧形象。':'确认活动名称、发布文字和可用标识，按每种尺寸各选一件签样。'],
   ['进场前',f.outdoor?'复测每处净空、通道和地面条件，由施工负责人确认风雨预案、配重及用电路径。':'核对运输门宽、搭建净空、消防通道和电源位置。按最大片尺寸安排进场顺序。'],
   ['开场前','按点位编号依次拍摄全景、正面和固定处。复核文字、数量、遮挡及色差，整改后从同角度补拍。'],
   ['范围确认',f.boundary?'水上演出由其他单位执行。双方确认交接位置、时间和人流交叉点，演出设备另行对接。':'按确认的清单复核制作、运输、装拆与撤场责任。新增工艺或设备须另行核价。']];
  sheet('落地安排',heading(72,216,'从签样到开场',fg,490,62)+label(332,'共 '+a.plan.length+' 组布置建议')+
   frame(mural(9),72,397,457,330)+items.map(([name,copy],j)=>{
    const y=175+j*162;
    return line(595,y-41,1528,y-41,accent,1)+text(595,y+5,two(j+1),28,accent,700)+text(677,y+5,name,29,fg,700)+wrap(875,y+5,copy,25,24,fg,38)
   }).join(''));
  return pages
 }
 async function raster(svg){
  const image=new Image(),url='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
  image.src=url;await image.decode();
  const c=document.createElement('canvas');c.width=1920;c.height=1080;
  c.getContext('2d').drawImage(image,0,0,1920,1080);
  const blob=await new Promise(resolve=>c.toBlob(resolve,'image/jpeg',.96));
  c.width=0;return new Uint8Array(await blob.arrayBuffer())
 }
 async function renderPDF(pages,out={}){
  const doc=await PDFLib.PDFDocument.create();doc.setTitle('活动布置提案');doc.setCreator('现场策划工具');
  for(const [i,p] of pages.entries()){
   const jpg=await raster(p.svg),page=doc.addPage([960,540]);
   page.drawImage(await doc.embedJpg(jpg),{x:0,y:0,width:960,height:540});
   const key=two(i+1)+'-'+p.label.replaceAll(' ','');
   out['可编辑设计/'+key+'.svg']=new TextEncoder().encode(p.svg);
   if(p.label==='点位关系')out['02-点位图/'+key+'.jpg']=jpg;
   if(/^P\d/.test(p.label))out['03-布置示意/'+key+'.jpg']=jpg
  }
  return out['01-布置方案.pdf']=await doc.save()
 }
 function options(labels,selected){
  return labels.map(x=>`<option ${selected===x?'selected':''}>${x}</option>`).join('')
 }
 function panel(d){
  const v=d.design||{},f=facts(d);
  return `<section class="concept">
   <h3>重新策划与绘制</h3><small>参考图仅供内部核对。客户提案用活动信息和物料规格重新绘图，不带入原图、原文或商标。活动名和主张由你确认。</small>
   <div class="grid">
    <label>对外活动名<input data-design="name" maxlength="36" value="${esc(v.name)}" placeholder="${esc(f.name)}"></label>
    <label>活动主题<select data-design="type">${options(scenes,v.type)}</select></label>
    <label>画面风格<select data-design="style">${options(['随主题',...themes],v.style)}</select></label>
   </div>
   <label class="field">主张文案 · 留空自动策划<input maxlength="18" data-design="headline" value="${esc(v.headline)}" placeholder="${esc(script(f).theme)}"></label>
   <label class="field">现场互动语 · 留空自动生成<input maxlength="19" data-design="invitation" value="${esc(v.invitation)}" placeholder="${esc(script(f).prompt)}"></label>
   <details><summary>确认点位用途 · ${f.points.length} 组</summary><div class="grid">${roles(d).map((g,i)=>`<label>${esc('P'+two(i+1)+'　'+(g.ref||'建议')+' '+g.name)}<select data-role="${i}">${options(roleNames,roleNames[g.role])}</select></label>`).join('')}</div></details>
   <div class="actions"><button id="compose" class="primary">生成新方案</button><button id="remix">换个创意方向</button></div>
   <div id="conceptPreview" hidden><img alt="新设计预览" style="width:100%;display:block;margin:12px 0"><div class="row">
    <button id="prevDesign">上一页</button><small id="slideNo"></small><button id="nextDesign">下一页</button>
    <button id="clientPDF" class="primary">下载客户提案 PDF</button>
   </div></div></section>`
 }
 let preview=[],index=0;
 function show(i){
  index=(i+preview.length)%preview.length;
  const box=document.querySelector('#conceptPreview');box.hidden=false;
  box.querySelector('img').src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(preview[index].svg);
  box.querySelector('#slideNo').textContent=(index+1)+' / '+preview.length+'　'+preview[index].label
 }
 function invalidate(){
  const box=document.querySelector('#conceptPreview');if(box)box.hidden=true;
  preview=[]
 }
 function update(d,t){
  if(t.dataset.design!=null||t.dataset.role!=null){
   const v=d.design??={};
   if(t.dataset.role!=null)(v.roles??={})[+t.dataset.role]=t.value;
   else v[t.dataset.design]=t.value;
   invalidate();return true
  }
  return false
 }
 function compose(d,swap){
  const v=d.design??={};
  if(swap){
   const f=facts(d);
   v.version=(f.version+1)%ideas[f.kind].length;
   v.style=themes[(f.style+1)%themes.length];
   document.querySelector('[data-design=style]').value=v.style
  }
  const f=facts(d);
  preview=draw(f);
  document.querySelector('[data-design=headline]').placeholder=script(f).theme;
  document.querySelector('[data-design=invitation]').placeholder=script(f).prompt;
  const field=document.querySelector('.concept details');
  const fresh=document.createElement('div');fresh.innerHTML=panel(d);
  const next=fresh.querySelector('details');next.open=field.open;field.replaceWith(next);
  show(0);document.querySelector('#conceptPreview').scrollIntoView({block:'nearest'})
 }
 return {panel,renderPDF,facts,draw,compose,invalidate,update,step:n=>show(index+n),dims,roleNames}
})();
