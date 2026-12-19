// The local planner works from the selected draft, not from earlier or discarded versions.
function visualPlan(raw){
  const clean=raw.replace(/^(亲爱的十年后的我|写给 \d+ 年的我).*$/gm,'').replace(/^\d{4}[ .年].*的我$/gm,'')
    .split(/[。！？!?，,；;\n]/).map(s=>s.trim()).filter(s=>s&&!/不想(?:再)?(?:看|去|做|开|聊|提|赚|画)|别画|不要画/.test(s));
  const text=clean.join('，');
  const who=text.match(/爸爸妈妈|爸爸和妈妈|爸妈|父母|家人|妈妈|爸爸|奶奶|爷爷|姥姥|外婆|外公|姐姐|哥哥|朋友|爱人|伴侣|妻子|丈夫|孩子|女儿|儿子/)?.[0]||'';
  const count=!who?1:/爸妈|父母|爸爸妈妈|爸爸和妈妈|家人/.test(who)?3:2;
  const place=/海边|海岸|海滩|沙滩|临海|看海|大海|海景|海岛|海上|灯塔|海风|航海/.test(text)?'海岸':
    /爬山|山谷|山顶|高山|登山|徒步|山里/.test(text)?'远山':
    /月亮|星空|宇宙|夜晚|夜空|星星|银河/.test(text)?'星夜':
    /城市|武汉|高楼|创业|公司|事业|上班|办公|赚|攒钱|存钱/.test(text)?'城市':'';
  const motifs=[
    [/拍照|摄影|相机|拍摄/,'camera','留住这一刻','山路旁的三脚架上架着一台相机'],
    [/篮球|打球|投篮/,'basket','球场见','球场一角，篮球架和一颗落在场边的球'],
    [/买车|开车|汽车|自驾/,'car','出发吧','公路旁停着一辆小汽车'],
    [/吉他|弹唱|歌手|音乐|唱歌|乐队|演出|舞台/,'music','还有一首歌','木吉他和一支落地麦克风'],
    [/跑步|晨跑|马拉松|长跑/,'run','下一公里','跑道上的起跑线，远处一面迎风的小旗'],
    [/画画|画室|绘画|美术|油画|水彩/,'easel','画里的日子','窗边木画架上摆着一幅未完成的画'],
    [/游戏|电竞/,'game','再玩一局','游戏手柄和桌上的显示器'],
    [/钓鱼|垂钓|钓竿|鱼竿/,'fishing','闲看浮漂','湖边垂钓的背影，细长的钓竿，水面泛起涟漪'],
    [/花店|种花|花园|花房|花束|鲜花/,'flowers','花开时见','临街的小花店门前，木架上摆着成束鲜花和浇水壶'],
    [/收音机|广播|电台/,'radio','熟悉的频道','桌上有带调频旋钮的老式收音机，窗边散着修理工具'],
    [/饺子|面皮|擀面|包子/,'meal','一桌团圆','家里的木桌上，一排手包的饺子，擀面杖和面粉散在桌上'],
    [/面馆|饭店|做饭|吃饭|晚饭|厨房|餐厅|晚餐|早餐/,'bowl','一起吃饭','小厨房的餐桌上放着热气腾腾的面碗和筷子'],
    [/书店|图书馆|文学|写书|看书|写作|阅读|小说|读书|学校|老师|教室|教书|大学|作家/,'books','翻到下一页','窗边书桌摊开一本书，旁边一摞不同厚度的书和一支笔'],
    [/咖啡|茶馆|喝茶/,'cup','慢一点的早晨','街角小店里冒着热气的杯子，光线落在窗边的小圆桌上'],
    [/骑车|自行车|单车|骑行/,'bike','风经过的路','一辆细轮自行车停在小路边，远处的路延伸至地平线'],
    [/小猫|猫咪|养猫|猫猫|小狗|狗狗|养狗|宠物|猫|狗/,'pet','等你回家','一只'+(/狗/.test(text)?'小狗':'小猫')+'陪在主人身边'],
    [/旅行|出发|火车|环游|背包|旅途|旅游/,'travel','下一站','远行者脚边有一只旅行箱，远处是将要启程的路'],
    [/房子|小院|新家|买房|安家|阳台|房屋|故乡|家乡/,'house','归处','一座有明亮窗户和小院的房子'],
    [/赚|存款|攒钱|存钱|财务|创业|收入|事业/,'city','灯火可期','窗外是渐次亮起灯光的城市天际线，窗边有一本翻开的计划本']
  ];
  const future=[...clean].reverse().find(line=>/我想|想带|希望|想去|打算|期待|梦想/.test(line)&&(/海边|看海|沙滩|远山|海岸|山顶/.test(line)||motifs.some(([re])=>re.test(line))));
  const match=motifs.find(([re,k])=>re.test(future||text)&&!(k==='city'&&place!=='城市'));
  const [kind,title,object]=match?match.slice(1):['path',place==='海岸'?(who?'一起看海':'海风来信'):who?'一路相伴':place==='星夜'?'星光之下':'写给远方',''];
  const background={海岸:'海浪与潮湿的沙滩，远处一艘帆船',远山:'山路穿过层层远山',星夜:'夜空里有弯月与星轨',城市:'城市轮廓和街巷'}[place]||'';
  const people=who?(count===3?'三位成年人并肩的背影':'两位成年人相伴的背影')+'，表现与'+who+'的相聚':'';
  const focus=clean.filter(s=>/想|希望|期待|梦想|一起|愿望|成为|打算|未来|一直|开一家/.test(s)&&s.length<85&&!/写下|当初|你还记得|我想要的，是/.test(s)).at(-1);
  const other=clean.find(s=>s.length<85&&!/写下|读到|十年过去|回一封信/.test(s));
  const extract=(focus||other||'').replace(/https?:\S+|[\w.+-]+@[\w.-]+|\d{5,}|(?:微信|电话|住址|身份证)\S*/gi,'').trim();
  const details=clean.filter(s=>s!==(focus||other)&&s.length<48&&/花|玫瑰|百合|向日葵|风铃|郁金香|树|灯|窗|云|阳光|夕阳|小路|街|海|星空|房子|院子|猫|狗|自行车|收音机|饺子|风筝|咖啡|钢琴|画室|厨房|屋顶|沙滩/.test(s)&&!/[?？]|写下|想起|记得|还记|当初|这个愿望|那个愿望/.test(s)&&!/@|\d{5,}|电话|住址|身份证|微信/.test(s)).slice(-2);
  const desc=['十年后的一幕',extract,...details,people,object,object&&place==='城市'?'':background].filter(Boolean).join('。').slice(0,240);
  return {place,who,count,title,kind,desc,style:place==='海岸'?2:place==='星夜'?1:0}
}

// Add letter-specific objects to the print before applying the paper grain.
function vignette(c,plan){
  const {kind,count,place}=plan;
  const ink='#151515',white='#ececec';
  const line=(d,w=3,col=ink)=>{c.strokeStyle=col;c.lineWidth=w;c.stroke(new Path2D(d))};
  const shape=(d,col=ink)=>{c.fillStyle=col;c.fill(new Path2D(d))};
  const dot=(x,y,r,col=ink)=>{c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()};
  const box=(x,y,w,h,col=ink)=>{c.fillStyle=col;c.fillRect(x,y,w,h)};
  c.save();c.lineCap='round';c.lineJoin='round';
  if((place==='城市'&&['path','city','bike'].includes(kind))||kind==='city'){
    for(let i=0;i<21;i++){
      const x=i*43,h=36+(i*37)%119;
      box(x,684-h,42,h,'#494949');
      for(let j=0;j<Math.floor(h/14)-1;j++)for(let k=0;k<3;k++)if((j*k+i)%3)box(x+5+k*12,695-h+j*14,5,5,'#dcdcdc')
    }
  }
  shape('M0 794 Q130 770 230 782 Q360 789 526 762 L840 795 V900 H0Z');
  c.save();c.translate(kind==='path'?355:310,782);
  for(let i=0;i<count;i++){
    c.save();c.translate((i-(count-1)/2)*60,-Math.max(0,i-1)*3);
    const h=[1,.92,1.06][(i+count)%3];c.scale(h,h);
    dot(0,-128,12);
    shape('M-5 -121 L5 -121 L8 -113 Q24 -110 21 -83 L29 -53 L23 -49 L14 -78 L20 -42 L11 -41 L13 1 L4 1 L0 -42 L-9 2 L-17 2 L-11 -45 L-19 -46 L-14 -83 L-26 -49 L-31 -53 L-20 -96 Q-19 -110 -6 -113 Z');
    line('M-11 -108 Q-20 -91 -15 -66',1.3,'#888');c.restore()
  }
  c.restore();
  c.translate(538,772);
  if(kind==='camera'){
    line('M0 -117L-70 0M0 -117V0M0 -117L70 0',6);
    box(-65,-198,130,81);box(-24,-215,48,20);box(-52,-207,20,11);
    dot(6,-157,34,white);dot(6,-157,30);dot(6,-157,21,'#555');dot(6,-157,17);
    dot(0,-163,5,white);box(-53,-185,16,8,white)
  }else if(kind==='basket'){
    box(40,-265,10,270);box(-11,-263,115,82);box(-5,-257,103,70,white);
    line('M20 -192V-226H72V-192',4);line('M9 -185H83M14 -183L30 -143H62L78 -183',5);
    for(let i=0;i<4;i++)line('M'+(16+i*18)+' -182L'+(41+i*7)+' -143',2);
    dot(-62,-36,36);line('M-96 -36H-28M-62 -69V-3M-80 -62Q-48 -35 -80 -10M-43 -62Q-74 -35 -43 -10',2,white)
  }else if(kind==='car'){
    shape('M-139 -30L-131 -74L-72 -86L-38 -134H47L88 -86L132 -72L140 -30Z');
    shape('M-59 -87L-31 -125H-4V-87ZM5 -125H42L74 -87H5Z',white);
    for(const x of [-80,83]){dot(x,-33,33,white);dot(x,-33,29);dot(x,-33,12,'#888')}
    box(112,-64,18,9,white)
  }else if(kind==='music'){
    line('M50 0H110M80 0V-185L60 -197',5);dot(54,-198,10);
    c.save();c.rotate(.23);shape('M-80 0C-150 0 -138 -63 -119 -79C-103 -93 -141 -137 -81 -137C-30 -137 -65 -91 -46 -76C-17 -46 -17 0 -80 0');
    box(-87,-225,15,108);box(-93,-252,26,34);dot(-80,-98,17,white);dot(-80,-98,13);
    line('M-80 -217V-44M-96 -44H-64',2,white);c.restore()
  }else if(kind==='run'){
    line('M31 -200V3',5);shape('M33 -198Q65 -218 116 -188L33 -154Z');
    for(let i=0;i<4;i++)line('M'+(18+i*15)+' -22L'+(i*130-220)+' 110',3,white)
  }else if(kind==='easel'){
    line('M-71 3L0 -250L71 3M0 -94V0',8);box(-88,-218,176,154);box(-80,-210,160,138,white);
    dot(33,-171,16);shape('M-80 -73V-124L-42 -164L-12 -123L15 -141L80 -86V-73Z','#747474');box(-102,-67,204,8)
  }else if(kind==='game'){
    box(-115,-200,230,140);box(-106,-191,212,120,'#666');box(-9,-65,18,44);box(-52,-29,104,9);
    shape('M-72 -6Q-110 -13 -80 -86Q-74 -105 -43 -93H43Q83 -108 92 -35Q103 16 62 -6L37 -35H-38Z');
    line('M-58 -68H-32M-45 -81V-55',5,white);dot(44,-63,6,white);dot(62,-76,6,white)
  }else if(kind==='fishing'){
    line('M-223 -68 Q-82 -220 100 -218',5);
    line('M100 -218 L113 -26',1.5);
    dot(113,-24,5);
    for(let i=1;i<=4;i++)line('M'+(113-i*23)+' -20 q'+(i*23)+' '+(i*5)+' '+(i*46)+' 0',1.6,'#eee')
  }else if(kind==='bike'){
    for(const x of [-68,64]){
      dot(x,-44,45,ink);dot(x,-44,40,'#a2a2a2');
      for(let i=0;i<12;i++)line('M'+x+' -44 l'+(39*Math.cos(i*.524))+' '+(39*Math.sin(i*.524)),.8)
    }
    line('M-68 -44L-26 -105L-8 -44H-68 M-26 -99L44 -99L-8 -44 M64 -44L39 -121H60 M-43 -109H-12',6);dot(-8,-44,10)
  }else if(kind==='pet'){
    shape('M-10 0Q-25 -20 -14 -44L-18 -68L-4 -57L8 -57L20 -68L14 -44Q30 -18 20 0Z');
    line('M19 -4 Q56 -9 47 -29 Q43 -38 52 -37',7)
  }else if(kind==='travel'){
    box(-48,-78,96,80);line('M-15 -75V-123H15V-75',6);
    for(let i=-30;i<40;i+=15)line('M'+i+' -72v62',1,'#ddd')
  }else if(kind==='house'){
    box(-68,-94,134,100);shape('M-88 -92L0 -165L83 -92Z');
    for(const x of [-49,20]){box(x,-71,26,40,white);box(x+12,-71,2,40);box(x,-51,26,2)}
  }else if(!['path'].includes(kind)){
    box(-115,-38,234,10);box(-93,-30,9,45);box(92,-30,9,45);
    if(kind==='radio'){
      box(-75,-136,150,100);box(-68,-127,136,82,white);
      for(let i=0;i<12;i++)box(-60,-117+i*5,72,3);
      dot(43,-79,18);dot(43,-79,13,white);box(23,-117,40,9);line('M-50 -133L-99 -216',3)
    }else if(kind==='books'||kind==='city'){
      for(let i=0;i<4;i++){box(-72+i%2*7,-62-i*22,135,23);box(-67+i%2*7,-57-i*22,123,13,white)}
      shape('M-92 -154Q-40 -176 0 -145 Q34 -173 89 -156 L80 -134H-82Z')
    }else if(kind==='flowers'){
      shape('M-44 -118H44L33 -37H-33Z');
      for(let i=-3;i<=3;i++){
        const x=i*27,y=-225+Math.abs(i)*13+(i%2)*13;
        line('M0 -72 Q'+x+' -163 '+x+' '+y,4);
        for(let j=0;j<6;j++)dot(x+13*Math.cos(j*1.047),y+13*Math.sin(j*1.047),11);
        dot(x,y,6,white)
      }
    }else if(kind==='meal'){
      shape('M-106 -69H106L78 -38H-78Z');
      for(let i=-2;i<=2;i++){dot(i*38,-73,18);line('M'+(i*38-13)+' -79q12 -17 25 0',2,white)}
      line('M-84 -120l174 -17',13)
    }else{
      shape('M-65 -110H65Q60 -48 22 -39H-22Q-56 -46 -65 -110Z');
      if(kind==='cup')line('M56 -101Q104 -109 81 -77L50 -65',8);
      for(const x of [-28,5,34])line('M'+x+' -124q-20 -18 0 -42t0 -37',4,'#777')
    }
  }
  c.restore()
}

