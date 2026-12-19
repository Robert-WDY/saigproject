// Deterministic walkthrough. Each step restores a known example and runs the same UI handlers.
const tour=[
 ['两张现场照，一个会场','客户想在这间工业风场地办一场发布会。两张照片来自同一空间，能看清窗户、立柱和原有桌椅，但无法直接量出柱距。',0,0,'#refs'],
 ['先定净尺寸','这里先假设可用区域为 16 米乘 12 米，安排 48 席。用自绘底图演练。拿到客户底图后，可以从右侧上传，再按实测位置录入立柱。',0,0,'.basis'],
 ['把一句话变成参数','客户说，发布会改成 60 人，预算 6500 元。点击识别填表，规则提取人数、尺寸和预算。其他特殊要求写进备注，由设计师核对。',0,0,'.parse','parse'],
 ['先看人数变化','按新要求排出 60 席，总计 6165 元，预算还余 335 元。每个新增座位都会进入坐标表、物料清单和报价。',0,1,'.summary','more'],
 ['回到原定的 48 席','原案有 4 排座位。图上一格 1 米，入口在下方。浅蓝色中轴预留 2 米，四块红色区域是演示用的柱位。',0,1,'svg'],
 ['按编号复核尺寸','以 A01 为例，从左上角向右 5 米、向下 0.4 米开始摆放，背板宽 6 米。平面图和物料表共用这套编号。',0,1,'.coordsTable thead'],
 ['临时发现一根柱子','假设再发现一处半米见方的柱位，左上角坐标是 5 米、4.2 米。它会占到原座位。把这组数填入禁摆区。',0,1,'#zonesForm','fill'],
 ['避开柱位再排','新出现的 Z5 是禁摆区。原座位自动移到下一排，人数和单价不变。若占用中轴或主舞台，系统会提示冲突。',0,1,'svg','avoid'],
 ['检查改图是否同步','本次修改后，轴测图随新点位重绘。红色区域和新一排座位可以直接对照。旧方案的氛围图自动隐藏。',0,2,'svg','avoid'],
 ['确认原案的视觉方向','切回原始发布会样例。深蓝背板、橙色日轮和工业风空间用于确认视觉方向。图内写明效果示意，件数以点位清单为准。',0,2,'.hero'],
 ['把物料交给执行方','点位汇总成五类、五十二件物料。比如观众椅从 C01 到 C48，都有尺寸、材质和数量。清单可以导出给搭建方。',0,3,'table'],
 ['复算发布会报价','观众椅每把 28 元 5 角，48 把合计 1368 元。加上背板、舞台、接待台和导视牌，单场物料报价为 5823 元。',0,4,'table'],
 ['现场修改单价','供应商把每把椅子的价格上调 5 元。在价格表中改成 33 元 5 角，点击应用单价并重算。',0,4,'#rateC','price'],
 ['发现超预算','48 把椅子一共上涨 240 元，合计 6063 元。预算超出 63 元，系统提示可供讨论的数量，保留原来的人数。',0,4,'.summary','over'],
 ['第二场换到展厅','现在切到另一处场地。新奥尔良展厅照片来自公开图库，下面的陶器图用于参考陈列。这个案例采用自拟的 20 米乘 14 米净区。',1,0,'#refs'],
 ['从入座改为逛展','这次是 12 个展售台，分列在中轴两边。远端背板前留出合影空间，入口附近布置接待台和导视牌。',1,1,'svg'],
 ['看市集的陈列效果','以陶土红和浅木色为主，沿着中轴看向背板。图里的陶器由摊主自备，花材和展品不计入这次物料报价。',1,2,'.hero'],
 ['核实摊位与件数','展售台每张宽 1.8 米、深 0.75 米、高 0.9 米。12 张展售台加上三件公共物料，一共 15 个点位。',1,3,'table'],
 ['按价格表逐行核对','展售台每张 295 元，12 张是 3540 元。加上另外三项，共 5835 元。报价不含场租、运输、安装和税费。',1,4,'.sum'],
 ['交给设计师复核','右上角可以下载完整客户提案。客户版不带内部预算和现场原照。发出前还要确认尺寸、出入口、现场条件与供应商价格。',1,4,'#download']
]
if(location.hash==='#demo'){
 const box=document.createElement('aside')
 box.id='tour';document.body.append(box)
 box.innerHTML='<progress max="300" id="bar"></progress><div><div><b id="headline"></b><p id="script"></p></div><div class="buttons"><span id="clock"></span><button id="prev">上一步</button><button class="primary" id="play">开始演示</button><button id="next">下一步</button><a href="index.html">退出</a></div></div>'
 document.body.classList.add('touring')
 let step=-1,elapsed=0,started=0,running=false
 const jump=s=>{
  step=s
  const [name,copy,which,view,selector,action]=tour[s]
  document.querySelectorAll('.target').forEach(e=>e.classList.remove('target'))
  for(const [k,c] of Object.entries(catalog))prices[k]=c[5]
  sample(which)
  if(action==='parse'||action==='more'){
   $('prompt').value='发布会60人，16×12米，预算6500元'
   $('parse').click()
  }
  if(view){
   $('brief').requestSubmit()
   if(action==='fill'||action==='avoid'){
    ;[5,4.2,.5,.5].forEach((v,i)=>$('zone'+i).value=v)
    if(action==='avoid')$('zonesForm').requestSubmit()
   }
   if(view!==1)render(view)
   if(action==='price'||action==='over'){
    $('rateC').value='33.50';dirty=true
    if(action==='over')reprice()
   }
  }
  $('headline').textContent=(s+1)+' / 20　'+name
  $('script').textContent=copy
  $('prev').disabled=s===0;$('next').disabled=s===19
  const el=document.querySelector(selector)
  el.classList.add('target')
  document.body.style.paddingBottom=box.offsetHeight+28+'px'
  const rect=el.getBoundingClientRect()
  const usable=innerHeight-box.offsetHeight
  window.scrollTo(0,Math.max(0,window.scrollY+rect.top-Math.max(20,(usable-rect.height)/2)))
 }
 function update(){
  if(running)elapsed=Math.min(300,(performance.now()-started)/1000)
  if(elapsed>=300)running=false
  const index=Math.min(19,Math.floor(elapsed/15))
  if(step!==index)jump(index)
  $('bar').value=elapsed
  $('clock').textContent=Math.floor(elapsed/60)+':'+String(Math.floor(elapsed%60)).padStart(2,'0')+' / 5:00'
  $('play').textContent=running?'暂停':elapsed>=300?'重播':elapsed?'继续':'开始演示'
 }
 function seek(to){running=false;elapsed=Math.min(285,Math.max(0,to*15));update()}
 $('prev').onclick=()=>seek(step-1)
 $('next').onclick=()=>seek(step+1)
 $('play').onclick=()=>{if(elapsed>=300)elapsed=0;started=performance.now()-elapsed*1000;running=!running;update()}
 update();setInterval(update,150)
}

