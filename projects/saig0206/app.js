'use strict';
const $=id=>document.getElementById(id),on=(id,fn)=>$(id).onclick=fn;
const colors={[auto]:'#55b6ff',[bike]:'#49dfb0',[ped]:'#ffdb70',[rider]:'#cab4ff',[blade]:'#ffb455'};
const assist=['轮椅','婴儿车','手推车','推行'];
for(const tag of assist)colors[tag]='#dfdcff';
const cv=$('scene'),ctx=cv.getContext('2d'),zoneName={ban:'禁行区',walk:'步行区',stall:'餐饮区',ground:'标定面'};
const initial={ban:[[.59,.57],[.99,.57],[.99,.94],[.53,.94]],walk:[]};
const empty=()=>({ban:[],walk:[]});
let mode,frames=[],index=0,selected=0,visible=true,busy=false,example=true,draw='',points=[],zones=empty(),timer;
let histories={'02':null,'06':null};
const current=()=>frames[index],is02=()=>mode==='02',pct=d=>(100*d.score).toFixed(1)+'%';
function msg(t){$('msg').hidden=false;$('msg').textContent=t;clearTimeout(timer);timer=setTimeout(()=>$('msg').hidden=true,3200)}
function config(){return {sequence:$('sequence').checked,dt:+$('dt').value,metres:+$('metres').value,limit:+$('limit').value,distance:+$('distance').value,date:$('date').value,start:$('start').value,windows:$('windows').value}}
function configure(c){$('sequence').checked=c.sequence;for(const id of ['dt','metres','limit','distance','date','start','windows'])$(id).value=c[id]||''}
function key(){return 'jw.zone.'+mode+'.'+(example?'example':'local')}
function getZones(){return JSON.parse(localStorage.getItem(key())||'null')||(example&&is02()?structuredClone(initial):empty())}
function restore(m){
 if(busy||mode===m)return;
 $('msg').hidden=true;
 if(mode)histories[mode]={frames,index,example,zones,config:config()};
 mode=m;location.hash=m;draw='';points=[];
 $('traffic').classList.toggle('on',is02());$('prop').classList.toggle('on',!is02());
 $('ban').hidden=$('walk').hidden=$('rank').hidden=!is02();$('stall').hidden=$('poseTips').hidden=is02();
 document.querySelectorAll('.road').forEach(el=>el.hidden=!is02());
 $('cal').open=false;$('targets').open=false;$('heading').textContent=is02()?'车流统计与穿行提示':'疑似刀具复核';
 $('help').textContent=is02()?'可导入单图或一组等间隔图片。单图仅判断区域占用。':'定位外露的刀具外观。模型无法判定是否属于管制物品。';
 const saved=histories[m];frames=[];
 if(saved){frames=saved.frames;index=saved.index;example=saved.example;configure(saved.config);zones=saved.zones;choose(index)}
 else load();
}
async function load(files,photo=null){
 if(busy)return;
 const demo=!files,seq=demo?is02():!photo&&$('linkedImport').checked&&files.length>1;
 const active=demo?{sequence:seq,dt:seq ? .5:null,metres:seq?16:null,limit:15,distance:3}:
   photo||example?{sequence:seq,dt:seq?+$('interval').value:null,limit:15,distance:3}:
   {...config(),sequence:seq,dt:seq?+$('interval').value:null};
 const areaSet=photo?empty():JSON.parse(localStorage.getItem('jw.zone.'+mode+'.'+(demo?'example':'local'))||'null')||(demo&&is02()?structuredClone(initial):empty());
 const batch=files|| (is02()?['street01','street02']:['props04','objects02','objects07','objects13','objects17','props09','test04','blind13']);
 if(!batch.length)return;
 if(batch.length>30||!demo&&batch.some(f=>f.size>16*1024**2))return msg('一次最多 30 张，每张不超过 16 MB');
 busy=true;
 const next=[];
 try{
  for(let i=0;i<batch.length;i++){
    $('loading').textContent='本机分析中　'+(i+1)+' / '+batch.length;
    const blob=demo?await (await fetch('/samples/'+batch[i]+'.png')).blob():batch[i];
    const start=performance.now();
    const defer=seq&&is02();
    const r=await fetch('/'+mode,{method:'POST',headers:{'X-Local':'1','X-Index':String(seq?i:0),'X-Defer':defer?'1':'0'},body:blob});
    let f=await r.json();
    if(f.error)throw Error('第 '+(i+1)+' 张 · '+f.error);
    f.total=Math.round(performance.now()-start);
    f.photo=photo?{id:photo.id,seq:photo.seq,group:photo.group,file:photo.file,ai:photo.ai}:null;f.id=photo?.id||(demo?batch[i]:await hashBlob(blob));f.url=URL.createObjectURL(blob);f.img=new Image();f.img.src=f.url;next.push(f);
    await f.img.decode();
    if(defer){
     const obs=analyze(next,areaSet,active).at(-1).observations;
     const refs=f.items.flatMap((d,j)=>{
       if(![0,1,3].includes(d.cls))return [];
       const speed=obs.find(o=>o.idx===j)?.speed;
       return [{d,skip:speed!=null&&speed>6}];
     });
     if(refs.some(x=>!x.skip&&x.d.cls!==0)){
      const boxes=refs.map(({d,skip})=>[d.cls,d.box,skip]);
      const check=await (await fetch('/assist',{method:'POST',headers:{'X-Local':'1','X-Boxes':JSON.stringify(boxes)},body:blob})).json();
      if(check.error)throw Error(check.error);
      refs.forEach(({d},j)=>Object.assign(d,check.items[j]));f.ms=+(f.ms+check.ms).toFixed(1);
     }
     f.total=Math.round(performance.now()-start);
    }
    f.status='待复核';f.note='';f.history=[];f.sample=demo?batch[i]:null;
    f.items.forEach(d=>d.original=d.kind);
  }
  frames.forEach(f=>URL.revokeObjectURL(f.url));frames=next;example=demo;
  zones=areaSet;configure(active);
  choose(0);
 }catch(e){next.forEach(f=>URL.revokeObjectURL(f.url));msg(e.message||'请检查本机服务')}
 finally{busy=false;$('loading').textContent=''}
}
function choose(i){
 if(!frames[i])return;
 index=i;selected=0;visible=true;draw='';points=[];
 const f=current();
 if(zones.ground){$('gw').value=zones.ground.width;$('gd').value=zones.ground.depth}
 if(!is02()&&f.items.length)selected=f.items.map((d,j)=>({j,r:inspectBlade(f,frames[i-1],d,zones.stall,config()).risk})).sort((a,b)=>b.r-a.r)[0].j;
 $('note').value=f.note;
 $('source').textContent=(example?'AI 生成样例':f.photo?(f.photo.ai?'对照 · ':'公开图 · ')+f.photo.group:'本机图片')+'　'+(i+1)+' / '+frames.length;
 $('size').textContent=f.size.join(' × ');
 $('thumbs').replaceChildren(...frames.map((o,j)=>{
  const b=document.createElement('button');b.className=j===i?'on':'';
  if(!is02()&&o.items.some(d=>inspectBlade(o,frames[j-1],d,zones.stall,config()).urgent))b.classList.add('alarm');
  const img=document.createElement('img');img.src=o.url;img.alt='图片 '+(j+1);
  const s=document.createElement('span');s.textContent=(j+1)+(o.status==='待复核'?'':' ✓');
  b.append(img,s);b.onclick=()=>choose(j);return b;
 }));
 const t=$('thumbs').children[i];$('thumbs').scrollLeft=t.offsetLeft-$('thumbs').children[0].offsetLeft-150;
 render();
}
function paint(){
 const f=current();if(!f)return;
 const [w,h]=f.size,scale=Math.min(1920/w,1350/h);
 cv.width=Math.round(w*scale);cv.height=Math.round(h*scale);
 const W=cv.width,H=cv.height,u=Math.min(W/780,H/475);
 ctx.drawImage(f.img,0,0,W,H);
 cv.style.cursor=draw?'crosshair':'default';
 ctx.font='bold '+Math.max(10,13*u)+'px Microsoft YaHei, sans-serif';
 function label(str,x,y,color){
   const width=ctx.measureText(str).width+12*u;
   x=Math.min(W-width,Math.max(x,0));y=Math.max(0,y);
   ctx.fillStyle=color;ctx.fillRect(x,y,width,22*u);ctx.fillStyle='#122830';ctx.fillText(str,x+6*u,y+16*u);
 }
 if(visible)for(const k of (is02()?['ban','walk','ground']:['stall'])){
  const poly=draw===k?points:k==='ground'?(zones.ground?.points||[]):(zones[k]||[]);if(!poly.length)continue;
  const c=k==='ban'?'#ff956e':k==='ground'?'#68ecd9':'#b1c5ff';ctx.beginPath();
  for(const [x,y] of poly)ctx.lineTo(x*W,y*H);
  if(draw!==k)ctx.closePath();
  ctx.strokeStyle=c;ctx.lineWidth=u*2;ctx.fillStyle=c+'30';ctx.fill();ctx.stroke();
  for(const [x,y] of poly){ctx.beginPath();ctx.arc(x*W,y*H,4*u,0,7);ctx.fillStyle=c;ctx.fill()}
  if(k==='ground')poly.forEach(([x,y],j)=>label(['1 远左','2 远右','3 近右','4 近左'][j],x*W,y*H-22*u,c));
  else{const [x,y]=poly[poly.length-1];label(zoneName[k],x*W,y*H-22*u,c)}
 }
 const obs=is02()?analyze(frames,zones,config())[index].observations:[];
 if(visible)f.items.forEach((d,j)=>{
  if(d.kind==='忽略')return;
  const o=obs.find(x=>x.idx===j),tag=o?.kind||d.kind;const [a,b,c,e]=d.box,color=!is02()&&inspectBlade(f,frames[index-1],d,zones.stall,config()).urgent?'#ff6d65':colors[tag]||'#dfdcff';ctx.strokeStyle=color;ctx.lineWidth=u*(j===selected&&!is02()?3:2);
  ctx.strokeRect(a*W,b*H,(c-a)*W,(e-b)*H);
  label((o?'T'+o.id:j+1)+' '+tag+(tag!==d.original||assist.includes(tag)?' · 核':' '+Math.round(d.score*100)+'%'),a*W,b*H-22*u,color);
  if([auto,bike].includes(d.kind)){ctx.beginPath();ctx.arc((a+c)*W/2,e*H,5*u,0,7);ctx.fillStyle=color;ctx.fill()}
 });
 if(visible&&!is02()){
  for(const box of f.people||[]){
   const [l,t,r,b]=box;ctx.lineWidth=u;ctx.strokeStyle='#89dcfc';ctx.setLineDash([5*u,5*u]);ctx.strokeRect(l*W,t*H,(r-l)*W,(b-t)*H);ctx.setLineDash([])
  }
  const arm=f.items[selected]?.arm;
  if(arm){
   const [x,y]=arm.wrist,[l,t]=arm.elbow;ctx.beginPath();ctx.moveTo(l*W,t*H);ctx.lineTo(x*W,y*H);ctx.lineWidth=3*u;ctx.strokeStyle='#63fcd0';ctx.stroke();
   ctx.beginPath();ctx.arc(x*W,y*H,6*u,0,Math.PI*2);ctx.stroke()
  }
 }
 if(example||f.photo?.ai)label('AI 生成',10*u,H-32*u,'#ffffffdc');
 $('show').textContent=visible?'隐藏标注':'显示标注';
}
function render(){
 const f=current();if(!f)return;
 const list=f.items,c=config(),flow=is02()?analyze(frames,zones,c)[index]:null;
 $('elapsed').textContent=f.ms+' ms · CPU';
 const counts=kind=>list.filter((d,j)=>(flow.observations.find(o=>o.idx===j)?.kind||d.kind)===kind).length;
 if(!is02())frames.forEach((u,j)=>$('thumbs').children[j].classList.toggle('alarm',u.items.some(d=>inspectBlade(u,frames[j-1],d,zones.stall,c).urgent)));
 $('tracks').replaceChildren();$('wrists').hidden=true;
 const metrics=is02()?[auto,bike,ped].map(k=>[k,counts(k)]):[['疑似目标',list.length],['最高置信度',list.length?pct(list[0]):'—']];
 $('stats').innerHTML=metrics.map(([k,v])=>'<div><small><i style="background:'+(colors[k]||'#ffb455')+'"></i>'+k+'</small><b>'+v+'</b></div>').join('');
 let tips='';
 if(is02()){
  $('mapping').textContent=flow.calibration+(zones.ground?' · '+zones.ground.width+' × '+zones.ground.depth+' m':'');
  for(const o of flow.observations){
    const row=document.createElement('div'),p=o.evidence;
    const motion=o.speed==null?(zones.ground&&!o.ground?'超出标定面':'速度未知'): (o.speed/3.6).toFixed(2)+' m/s';
    row.textContent='T'+o.id+'　'+o.kind+' · '+motion+(o.restored?' · 速度排除慢行过滤':'')+(o.event?' · 事件 '+o.event:'');
    if(p){const detail=document.createElement('p');detail.textContent='偏移 '+Math.round(p.shift*100)+'% 车宽 · '+[p.grounded?'脚近地面':'脚点不明',p.wrist?'手近车把':'手位不明',p.straight?'腿直':'腿姿不明'].join(' · ')+' · '+p.score+'/6';row.append(detail)}
    $('tracks').append(row);
  }
  tips=flow.events.map(e=>'<article class="'+(e.quiet?'ok':'')+'"><b>T'+e.track+'　'+e.text+'</b>'+(e.nearby?'<p>附近行人 '+e.nearby+' 人 · 最近约 '+e.nearest.toFixed(1)+' 米 · 请核对标定</p>':'')+'</article>').join('')||'<article class="ok">'+(zones.ban.length+zones.walk.length?'当前未触发区域或速度提示':'请在图上绘制需要复核的区域')+'</article>';
  if(c.sequence&&frames.length>1){
   tips+='<p>截至本图 · 累计约 '+flow.flow+' 辆，驶入禁行区 '+flow.entries+' 次</p>';
   if(index&&!flow.linked)tips+='<p>分辨率不同，从本张重新计数。</p>';
   if(c.dt<=0||(!c.metres&&!zones.ground)||!c.limit)tips+='<p>请补全时间、距离和速度阈值以估速。</p>';
  }else tips+='<p>独立图片 · 不推断驶入或速度</p>';
  if(counts(rider))tips+='<p>另有 '+counts(rider)+' 名疑似骑行者，未计入行人。</p>';
  if(flow.observations.some(o=>o.evidence?.pushed&&o.excluded))tips+='<p>低速、侧向偏移、腿直且手近车把，已将疑似推行降级。可手动修正。</p>';
  if(list.some((d,i)=>assist.includes(d.kind)&&!flow.observations.some(o=>o.idx===i&&o.restored)))tips+='<p>疑似辅助出行、手推车或推行，已从车辆中排除。请展开分类复查，避免错排。</p>';
  if(list.some(d=>d.cls===3))tips+='<p>两轮车类型待核，可展开目标修正电动车类别。</p>';
  $('tips').textContent=draw==='ground'?'标定地面 · 已选 '+points.length+'/4 点。远左 → 远右 → 近右 → 近左，填实测尺寸后保存。':draw?'正在绘制'+zoneName[draw]+' · 已选 '+points.length+' 点，依次点选至少 3 个顶点后保存。':
   (zones.ground?'仅标定面内按地面米数估算。':example?'演示标定 · 画宽 '+(c.metres||'—')+' 米，间隔 '+(c.dt||'—')+' 秒。':'本机区域按比例保存，换机位请重画。')+' 车辆框底部圆点用于判断位置。';
  $('save').disabled=points.length<3;$('undo').disabled=!points.length;
  if(draw==='ground')$('save').disabled=points.length!==4;
  for(const k of ['ban','walk','ground'])$(k).classList.toggle('on',draw===k);ranking();
 }else{
  $('tips').textContent=draw?'依次点击餐饮区边界，至少 3 个点，当前 '+points.length+' 个。':'点原图任意位置放大检查。蓝色虚线为人群，绿色线段为腕肘。餐饮区内普通提示降级留档。';
  $('save').disabled=points.length<3;$('undo').disabled=!points.length;$('stall').classList.toggle('on',!!draw);
  if(list.length){
   const d=list[selected],ev=inspectBlade(f,frames[index-1],d,zones.stall,c);
   tips='<article class="'+(ev.urgent?'urgent':ev.quiet?'quiet':'')+'"><b>'+ev.title+'</b><p>目标 '+(selected+1)+'　置信度 '+pct(d)+' · '+(d.arm?'靠近腕部，持握待核':'持握关系不明')+'</p></article>';
   tips+='<p>周围检出 '+ev.nearby+' 人（排除已关联持物者）'+(ev.linked?' · 向外移动 '+ev.outward+' 人':' · 单图或未配对，无法判断动作')+'</p>';
   tips+='<p>'+d.source+' · '+d.contrast.positive+' 对 '+d.contrast.negative+' · 相似度差 '+d.contrast.gap.toFixed(3)+'</p>';
   if(ev.angle!==null)tips+='<p>前臂转角约 '+Math.round(ev.angle)+'°'+(ev.motion?' · 疑似快速挥动':'')+'</p>';
  }else tips='<article class="ok">未检出明确候选。远处、反光或遮挡可能漏检，需查看原图。</article>';
 }
 if(!is02()&&f.scan){
  const s=f.scan;
  const rois=s.regions||[];
  $('wrists').hidden=!rois.length;
  $('patches').replaceChildren(...rois.map(([x,y,r,b],i)=>{
    const button=document.createElement('button'),ca=document.createElement('canvas');
    button.title='查看手部区域 '+(i+1);
    ca.width=180;ca.height=180*(b-y)/(r-x);
    ca.getContext('2d').drawImage(f.img,x,y,r-x,b-y,0,0,ca.width,ca.height);
    button.append(ca);button.onclick=()=>{
      const view=document.createElement('canvas');view.width=840;view.height=840*(b-y)/(r-x);
      view.getContext('2d').drawImage(f.img,x,y,r-x,b-y,0,0,view.width,view.height);
      $('big').src=view.toDataURL();$('detail').showModal();
    };return button
  }));
  if(s.hint)tips+='<p>全图有长剑语义线索，未能定位。请点原图检查。</p>';
  tips+='<p>手腕 '+s.hands+' 处 · 原图裁剪 '+s.patches+' 块 · 扩区 '+s.extra+' 块 · 补扫 '+s.tiles+' 块 · 竞争排除 '+s.rejected+' 框</p>';
 }
 if(f.photo?.file)tips+='<p>'+(f.photo.ai?'AI 生成对照':f.photo.file.startsWith('wiki')?'Wikimedia Commons · 见增补署名':'Open Images · CC BY 2.0')+' · '+f.photo.file+'</p>';
 else if(f.photo){
  tips+='<p>Open Images · #'+f.photo.seq+' · CC BY 2.0</p>';
  $('tips').textContent+=' 图库图片均按单图复测。';
 }
 $('signals').innerHTML=tips;
 $('focus').hidden=is02()||!list.length;
 if(!$('focus').hidden){
   const [l,t,r,b]=list[selected].box,[w,h]=f.size;
   const x=Math.max(0,l-.04),y=Math.max(0,t-.04),a=(Math.min(1,r+.04)-x)*w,d=(Math.min(1,b+.04)-y)*h;
   const crop=$('crop');crop.width=1200;crop.height=Math.min(1800,Math.round(1200*d/a));
   if(crop.height===1800)crop.width=Math.max(1,Math.round(1800*a/d));
   crop.getContext('2d').drawImage(f.img,x*w,y*h,a,d,0,0,crop.width,crop.height);
 }
 $('targets').hidden=!list.length;
 $('targetTitle').textContent=(is02()?'目标与类别修正':'切换放大目标')+' · '+list.length;
 $('rows').replaceChildren(...list.map((d,i)=>{
   let row=document.createElement('div');row.className='flex';
   row.textContent='#'+(i+1)+' '+d.label+' · 原框 '+pct(d);
   if(is02()){
    let s=document.createElement('select');s.setAttribute('aria-label','修正目标 '+(i+1));
    for(const k of [auto,bike,ped,rider,...assist,'忽略'])s.add(new Option(k,k,false,d.kind===k));
    s.onchange=()=>{d.kind=s.value;d.manual=true;invalidate();render()};row.append(s);
    if(flow.observations.find(o=>o.idx===i)?.kind!==undefined&&flow.observations.find(o=>o.idx===i).kind!==d.kind){
      const confirm=document.createElement('button');confirm.textContent='按所选';confirm.onclick=()=>{d.manual=true;invalidate();render()};row.append(confirm)
    }
   }else{let b=document.createElement('button');b.textContent=['','留档','复核','高优'][inspectBlade(f,frames[index-1],d,zones.stall,c).risk]+' · 放大';b.onclick=()=>{selected=i;render()};row.append(b)}
   return row;
 }));
 $('state').textContent=f.status;
 paint();
}

function invalidate(){
 frames.forEach((f,i)=>{f.status='待复核';$('thumbs').children[i].querySelector('span').textContent=i+1});
}
on('traffic',()=>restore('02'));on('prop',()=>restore('06'));
on('demo',()=>{
 if(busy)return;
 localStorage.removeItem('jw.zone.'+mode+'.example');
 load();
});on('upload',()=>$('files').click());
$('files').onchange=e=>{load(Array.from(e.target.files).sort((a,b)=>a.name.localeCompare(b.name,'zh',{numeric:true})));e.target.value=''};
for(const id of ['sequence','dt','metres','limit','distance','date','start','windows'])$(id).onchange=()=>{
 invalidate();
 if(!is02()&&current()?.items.length)selected=current().items.map((d,j)=>({j,r:inspectBlade(current(),frames[index-1],d,zones.stall,config()).risk})).sort((a,b)=>b.r-a.r)[0].j;
 render()
};
for(const id of ['ban','walk','stall','ground'])on(id,()=>{draw=draw===id?'':id;points=[];visible=true;render()});
cv.onclick=e=>{
 if(!current()||busy)return;
 const r=cv.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;
 if(!draw){
  if(!is02()){
   const [w,h]=current().size,side=Math.min(w,h,Math.max(80,Math.min(w,h)*.34));
   const c=document.createElement('canvas');c.width=c.height=840;
   c.getContext('2d').drawImage(current().img,Math.min(w-side,Math.max(0,x*w-side/2)),Math.min(h-side,Math.max(0,y*h-side/2)),side,side,0,0,840,840);
   $('big').src=c.toDataURL();$('detail').showModal();
  }
  return
 }
 if(draw==='ground'&&points.length===4)return msg('已选满四点，可撤销后修改');points.push([x,y]);render();
};
on('undo',()=>{points.pop();render()});
on('save',()=>{
 if(!draw||points.length<3||area(points)<.0005)return msg('请绘制有面积的多边形');
 if(draw==='ground'){
  const g={points,width:+$('gw').value,depth:+$('gd').value};
  if(!homography(g))return msg('请检查四点顺序、面积和地面实测尺寸');
  zones.ground=g;
 }else zones[draw]=points;if(!current().photo)localStorage.setItem(key(),JSON.stringify(zones));draw='';points=[];invalidate();render();msg(current().photo?'仅应用到当前公开图':'已在当前浏览器保存区域');
});
on('clear',()=>{
 if(draw){draw='';points=[];render();return}
 zones={...empty(),ground:zones.ground};if(!current().photo)localStorage.setItem(key(),JSON.stringify(zones));invalidate();render();msg('已清除区域');
});
on('unmap',()=>{delete zones.ground;draw='';points=[];if(!current().photo)localStorage.setItem(key(),JSON.stringify(zones));invalidate();render()});
on('show',()=>{visible=!visible;paint()});
on('zoom',()=>{$('big').src=$('crop').toDataURL();$('detail').showModal()});
on('close',()=>$('detail').close());
$('note').oninput=()=>{if(current())current().note=$('note').value};
for(const id of ['keep','dismiss','later'])on(id,()=>{
 const f=current();if(!f)return;
 if(is02()&&id!=='keep')removeEntry(f);f.status=$(id).textContent;f.history.push({at:new Date().toISOString(),status:f.status,note:f.note});
 $('thumbs').children[index].querySelector('span').textContent=(index+1)+' ✓';
 render();msg('已记录 · 换批或关闭前请导出');
});
function download(blob,name){
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
on('snap',()=>{
 if(!current())return;
 if(draw)return msg('请先完成或取消绘制');
 const before=visible;visible=true;paint();cv.toBlob(b=>download(b,'SAIG-'+mode+'-'+(index+1)+'.png'));visible=before;paint()
});
on('export',()=>{
 if(!frames.length)return;
 const result={mode,source:example||current().photo?.ai?'AI 生成':current().photo?'公开图':'本机导入',time:new Date().toISOString(),model:is02()?'YOLOX-S · RTMPose · CLIP · OIV7':'RTMPose · D-FINE · CLIP · OIV7 · YOLOX-S',review:'仅供人工复核'};
 const flow=analyze(frames,zones,config());
 Object.assign(result,{zones,config:config(),gateCounts:is02()?totals():undefined,byHour:is02()?peaks():undefined});
 result.frames=frames.map(({url,img,...data},i)=>({...data,n:i+1,traffic:is02()?flow[i]:undefined,context:is02()?undefined:data.items.map(d=>inspectBlade(data,frames[i-1],d,zones.stall,config()))}));
 download(new Blob([JSON.stringify(result,null,2)],{type:'application/json'}),'SAIG-'+mode+'-review.json')
});
async function hashBlob(blob){
 const h=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());
 return Array.from(new Uint8Array(h),n=>n.toString(16).padStart(2,'0')).join('')
}
function bookKey(){return 'jw.entries.v3.'+(example?'demo':current()?.photo?'public':'local')}
function book(){return JSON.parse(localStorage.getItem(bookKey())||'{}')}
function totals(){
 const by=new Map();
 for(const v of Object.values(book()))by.set(v.gate,(by.get(v.gate)||0)+1);
 return [...by].sort((a,b)=>b[1]-a[1]);
}
function peaks(){
 const by=new Map();
 for(const e of Object.values(book())){
   const key=JSON.stringify([e.day,e.hour,e.gate]);
   if(!by.has(key))by.set(key,{day:e.day,hour:e.hour,gate:e.gate,count:0});
   by.get(key).count++;
 }
 return [...by.values()].sort((a,b)=>b.count-a.count||a.day.localeCompare(b.day))
}
function incidentKey(f,event){
 return [frames[0].id,f.id,event.track,event.event].join('/')
}
function ranking(){
 const choices=analyze(frames,zones,config())[index].events.filter(e=>e.speed);
 $('incident').replaceChildren(...choices.map(e=>new Option('车辆 T'+e.track+' · 事件 '+e.event,incidentKey(current(),e))));
 $('ranking').textContent=(example?'演示 · ':'本机 · ')+(totals().map(([s,n])=>s+' '+n+' 次').join('　')||'还没有登记');
 $('peaks').replaceChildren(...peaks().slice(0,10).map((v,i)=>{
  const row=document.createElement('div');row.textContent=v.day+' · '+v.hour+'　'+v.gate+'　'+v.count+' 次'+(i===0&&v.count>=2?'　优先踏勘':'');return row
 }));
}
function removeEntry(f,key){
 const entries=book();
 for(const k of Object.keys(entries))if(key?k===key:entries[k].frame===f.id&&entries[k].batch===frames[0].id)delete entries[k];
 localStorage.setItem(bookKey(),JSON.stringify(entries))
}
on('record',()=>{
 const f=current(),gate=$('gate').value.trim(),id=$('incident').value;
 if(!gate)return msg('请填写入口名称');
 if(f.status!=='保留提示'||!id)return msg('请选择已人工保留的快速混行事件');
 const entries=book(),c=config();
 if(entries[id])return msg('本事件已登记');
 const [h,m]=(c.start||'00:00').split(':').map(Number);
 const time=h*3600+m*60+index*c.dt;
 const day=c.date?new Date(Date.parse(c.date+'T00:00:00Z')+time*1000).toISOString().slice(0,10):'日期未知';
 const hour=c.start?String(Math.floor(time/3600)%24).padStart(2,'0')+' 时':'时间未知';
 entries[id]={gate,day,hour,frame:f.id,batch:frames[0].id,at:new Date().toISOString()};
 localStorage.setItem(bookKey(),JSON.stringify(entries));ranking();
});
on('remove',()=>{if($('incident').value)removeEntry(current(),$('incident').value);ranking()});
on('ledger',()=>download(new Blob([JSON.stringify({byGate:totals(),byHour:peaks()},null,2)],{type:'application/json'}),'入口汇总.json'));

let library=[],page=0,extra=false;
function wall(){
 const rows=library.filter(x=>x.mode===mode&&x.group===$('category').value);
 $('page').textContent=(page+1)+' / '+Math.ceil(rows.length/12)+' 页';
 $('back').disabled=page===0;$('next').disabled=(page+1)*12>=rows.length;
 $('wall').replaceChildren(...rows.slice(page*12,page*12+12).map(row=>{
  const b=document.createElement('button'),img=new Image(),s=document.createElement('small');
  img.onerror=()=>{img.onerror=null;setTimeout(()=>{if(img.isConnected)img.src=img.src+'?retry=1'},200)};
  img.src=extra?'/challenge/'+row.file:'/public/'+row.id+'.jpg';img.alt=row.group;
  s.textContent=extra?row.file+' · '+row.group:'#'+row.seq+' · '+row.group;
  b.append(img,s);b.onclick=async()=>{
   if(busy)return;
   $('gallery').close();
   const blob=await (await fetch(img.src)).blob();
   await load([blob],row)
  };return b
 }));
}
function reviewEvidence(f,i,road){
 if(road)return road[i].events.map(e=>'T'+e.track+' · '+(e.speed?'快速混行':'驶入')).join('，')||'未触发穿行规则';
 if(!f.items.length)return '未检出 · 可在原图点选放大';
 return f.items.map(d=>{
  const check=inspectBlade(f,frames[i-1],d,zones.stall,config());
  return [pct(d),d.arm?'腕部关联':'独立候选',check.urgent?'优先核实':zones.stall?.length&&inside([(d.box[0]+d.box[2])/2,(d.box[1]+d.box[3])/2],zones.stall)?'餐饮区留档':'人工核实'].join(' · ');
 }).join('，');
}
on('ops',()=>{
 if(busy||!frames.length)return msg('请等待图片加载完成');
 const rows=$('auditRows'),road=is02()?analyze(frames,zones,config()):null;
 rows.replaceChildren();
 $('summary').textContent=['待复核','保留提示','排除','待核实'].map(s=>s+' '+frames.filter(f=>f.status===s).length).join('　 /　 ');
 function line(values,f,i){
  const row=document.createElement(f?'button':'div');
  if(f){row.onclick=()=>{$('monitor').close();choose(i);$('stage').scrollIntoView({block:'center'})};const image=new Image();image.src=f.url;image.alt='图片 '+(i+1);row.append(image)}
  for(const v of values){const cell=document.createElement('span');cell.textContent=v;row.append(cell)}
  rows.append(row)
 }
 line(['原图',road?'目标':'候选','模型用时','当前状态','规则依据与复核记录']);
 frames.forEach((f,i)=>line([f.items.length,f.ms+' ms',f.status,[reviewEvidence(f,i,road),...f.history.map(h=>h.status+' · '+(h.note||'未备注'))].filter(Boolean).join(' ｜ ')||'—'],f,i));
 $('auditFoot').textContent=frames.length+' 张图片　·　'+frames.reduce((s,f)=>s+f.history.length,0)+' 次复核操作';
 $('monitor').showModal()
});
on('exitOps',()=>$('monitor').close());
on('auditSave',()=>$('export').click());
on('library',()=>gallery(false));on('challenge',()=>gallery(true));
async function gallery(added){
 if(busy)return;
 extra=added;
 $('gallery').querySelector('h2').textContent=extra?'街区对照 · 独立图片':'公开图库';
 library=await (await fetch(extra?'/challenge/catalog.json':'/library.json')).json();
 if(extra)library=library.map(r=>({...r,id:r.sha256,group:(r.ai?'生成 · ':'公开 · ')+r.group}));
 const rows=library.filter(x=>x.mode===mode);
 $('category').replaceChildren(...[...new Set(rows.map(x=>x.group))].map(g=>new Option(g+' · '+rows.filter(x=>x.group===g).length+' 张',g)));
 page=0;wall();$('gallery').showModal()
}
$('category').onchange=()=>{page=0;wall()};
on('back',()=>{page--;wall()});on('next',()=>{page++;wall()});on('leave',()=>$('gallery').close());
restore(location.hash==='#06'?'06':'02');


