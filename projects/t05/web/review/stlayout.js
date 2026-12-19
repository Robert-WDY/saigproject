'use strict';

// One plan slot per physical installation, grouped by the quote item for sign-off.
function stationList(){
 const {slots}=layoutAB(),a=isA(),art=catalog(),status=progressAB().list;
 return slots.map(s=>{
  const {r,state}=status.find(j=>j.r.id===s.id),n=slots.filter(t=>t.id===s.id).length;
  const pieces=art.filter(m=>m.p===r.id),m=pieces[(s.index-1)%pieces.length];
  const q=r.id==='P05'?Math.floor(r.q/n)+(s.index<=r.q%n?1:0):1;
  const side=r.id==='P03'||(!a&&r.id==='P05');
  const face=side?(s.x<cfg.width/2?'朝东':'朝西'):r.id==='P02'?'朝北':r.id==='P06'?'平铺':'朝南';
  const check={P01:a?'对齐北墙中心线，检查桁架和画面张力，拍全左右边。':'北墙留出合影站位，检查画面无折痕，试拍横竖两版。',P02:'面向南门外等候区，队尾避开门洞。拍清标题和两侧通道。',P03:'画面面向中间通道，核对版号和底托，拍清四角。',P04:'展架展开到位，核对迎宾方向，画面及底座一起入镜。',P05:q?'按桌分配，核对台卡文字和次序。台卡成品尺寸待签样。':'此桌不放台卡。',P06:'确认地毯边沿平整，核查接缝和背景板相对位置。'}[r.id];
  return {...s,r,q,m,face,check,state,key:r.id+(n>1?'-'+String(s.index).padStart(2,'0'):'')}
 })
}
// Local axonometric view. Artwork is the same SVG used by prepress.
function savedMock(t){
 const item=files.mock?.[t.key];
 return item&&item.key===refKey(t.r)?item.url:null
}
async function stationView(t){
 const mock=savedMock(t);
 if(mock)return mock;
 if(t.id==='P01'&&sceneCurrent())return files.photoScene.url;
 const {r,m,face}=t,ctx=canvasAB(1200,744),a=isA(),desk=r.id==='P05',rug=r.id==='P06',stand=['P03','P04'].includes(r.id);
 const across=face==='朝东'||face==='朝西',w=desk?(across?t.h:t.w):r.w,h=desk?.88:r.h;
 const u=Math.min(890/(w+.65),443/Math.max(h,1.25)),origin=rug?300:580;
 const pos=(x,y,z)=>[600+u*(x-.43*y),origin+u*(.11*x+.39*y-z)];
 function shape(v,c){ctx.fillStyle=c;ctx.beginPath();for(const p of v)ctx.lineTo(...pos(...p));ctx.closePath();ctx.fill()}
 const wood=a?'#d3deea':'#e2c09a';
 ctx.fillStyle=a?'#ecf2f7':'#fff2df';ctx.fillRect(0,0,1200,744);
 for(let i=-45;i<45;i++)shape([[i*.38,-.4,0],[(i+1)*.38-.006,-.4,0],[(i+1)*.38-.006,15,0],[i*.38,15,0]],i%2?wood:a?'#cdd9e4':'#e7c9a7');
 for(let i=-25;i<25;i++)shape([[i*.42,-.4,0],[i*.42+.009,-.4,0],[i*.42+.009,-.4,10],[i*.42,-.4,10]],a?'#d5e2eb':'#efdfcc');
 function block(x,y,z,b,d,H,top,front,end){
  shape([[x,y,z+H],[x+b,y,z+H],[x+b,y+d,z+H],[x,y+d,z+H]],top);
  shape([[x+b,y,z],[x+b,y+d,z],[x+b,y+d,z+H],[x+b,y,z+H]],end);
  shape([[x,y+d,z],[x+b,y+d,z],[x+b,y+d,z+H],[x,y+d,z+H]],front)
 }
 const image=m&&await bitmap('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svgArt(m)));
 function print(x,y,z,b,H){
  ctx.save();ctx.setTransform(u,.11*u,0,u,...pos(x,y,z+H));ctx.drawImage(image,0,0,b,H);ctx.restore()
 }
 shape([[-w/2,0,0],[w/2,0,0],[w/2+.65,.45,0],[-w/2+.3,.45,0]],'#22364932');
 if(desk){
  for(const x of [-w/2+.05,w/2-.1])block(x,-.16,0,.05,.34,.73,wood,'#34434b','#202832');
  block(-w/2,-.25,.73,w,.5,.05,'#fff5de','#996546','#734338');
  const count=Math.min(t.q,Math.floor(w/.22));
  for(let i=0;i<count;i++)print((i+.5)*w/count-w/2-.1,.14,.78,.2,.1)
 }else if(rug){
  block(-w/2,0,0,w,h,.016,'#33587e','#17314a','#264261')
 }else{
  if(stand)block(-w*.46,-.18,0,w*.92,.36,.05,'#8b9aa5','#354351','#253444');
  block(-w/2,-.09,stand?.05:0,w,.09,h,'#76808c','#ddd','#182b40');
  print(-w/2,0,stand?.05:0,w,h)
 }
 ctx.fillStyle='#102635';ctx.fillRect(0,672,1200,72);ctx.fillStyle='white';ctx.font='bold 26px Microsoft YaHei';ctx.fillText(t.key+'   '+r.name,36,717);
 ctx.font='23px Microsoft YaHei';ctx.fillText('AI 生成效果示意 · 非实景照片',842,716);
 return ctx.canvas.toDataURL('image/jpeg',.91)
}
const stationStyle=`
.workMap{display:grid;grid-template-columns:minmax(0,4fr) minmax(0,5fr);gap:22px;margin:15px 0;align-items:center}
.workMap svg{display:block;width:100%;max-height:575px}
.workMap [data-point]{cursor:pointer}.workMap .chosen rect{stroke:#ff7e22;stroke-width:4}
.workMap img{width:100%;border-radius:12px;display:block;margin:12px 0}
.workMap button,.workMap a{font:inherit;cursor:pointer;padding:8px 10px;border-radius:9px;border:1px solid #9aaea9;background:#f5faf8;color:#164f4b;display:inline-block;text-decoration:none}
.workMap .chosen[data-spot],.workMap a,.workMap button.sendNow{color:white;background:#11675e}
.workMap .choices{display:flex;gap:5px;flex-wrap:wrap;font-size:13px;margin-bottom:14px}
.workMap p{margin:9px 0;line-height:1.65}.workMap h2{margin:6px 0;font-size:21px}
.workMap .details{border-left:3px solid #ed893b;padding-left:12px}
@media(max-width:740px){.workMap{grid-template-columns:minmax(0,1fr);gap:10px}.workMap svg{max-height:380px}}
`;
let stationKey='';
function stationPanel(list,link=''){
 const map=plan(true);
 return `<style>${stationStyle}</style><div class="workMap"><div>${map}</div><div><div class="choices">${list.map(t=>`<button data-spot="${t.key}">${t.key}</button>`).join('')}</div>
 ${list.map(t=>`<div data-detail="${t.key}" hidden><h2>${t.key}　${t.r.name} · ${t.face}</h2>
 <img alt="${t.key} 点位效果" ${t.url?'src="'+t.url+'"':''}>
 <div class="details"><b>西北角起向东 ${t.x} m，向南 ${t.y} m</b><p>占地 ${t.w} × ${t.h} m　·　${t.m?.id||'地面'}　${t.r.material}<br>${t.id==='P05'?'台卡待定尺':spec(t.r)} × ${t.q} 件　/　整组 ${t.r.q} 件</p></div>
 <p>${t.check}</p>
 ${!link&&t.m&&t.id!=='P05'?'<label class="btn sm">用现场照合成<input type="file" hidden accept="image/jpeg,image/png" data-mock="'+t.key+'"></label> '+(savedMock(t)?btn('移除合成','clearMock','sm','data-key="'+t.key+'"'):''):''}
 ${link?'<a target="_blank" rel="noopener" href="'+link+'~'+t.id+'">打开 '+t.id+' 组打卡</a>':btn(t.id+' 组验收 · '+t.state,'stationCheck','sendNow','data-id="'+t.id+'"')+' '+btn('保存效果图','saveStation','','data-key="'+t.key+'"')}
 </div>`).join('')}</div></div>`
}
function wireStations(root,initial,change){
 const buttons=[...root.querySelectorAll('[data-spot]')],pins=[...root.querySelectorAll('[data-point]')];
 function pick(key,scroll){
  for(const el of [...buttons,...pins])el.classList.toggle('chosen',el.dataset.spot===key);
  for(const el of root.querySelectorAll('[data-detail]'))el.hidden=el.dataset.detail!==key;
  if(change)change(key);
  if(scroll&&innerWidth<=740)root.querySelector('[data-detail]:not([hidden])').scrollIntoView({block:'nearest'})
 }
 pins.forEach((p,i)=>{p.dataset.spot=buttons[i].dataset.spot});
 for(const b of [...buttons,...pins])b.onclick=()=>pick(b.dataset.spot,true);
 if(buttons.length)pick(buttons.find(b=>b.dataset.spot===initial)?.dataset.spot||buttons[0].dataset.spot)
}
function mountStations(){
 const list=stationList(),root=$('#stations'),bad=layoutAB().blocked;
 root.innerHTML='<div class="bar"><h2>施工点位图　·　'+list.length+' 处</h2><small>'+cfg.width+' × '+cfg.length+' m　净高 '+cfg.ceiling+' m　·　'+cfg.people+' 人　·　含税 ¥'+cash(calc().gross)+' / 预算 ¥'+show(cfg.budget)+'</small><div class="ops">'+fileInput('base','上传原平面图')+btn('导出工人地图','workBook','main',bad.length?'disabled':'')+'</div></div><p>点击色块或编号看效果。橙框为选中位置，红框内禁放。坐标取占地左上角，按组拍照验收。</p>'+bad.map(x=>'<p class="red">'+E(x)+'</p>').join('')+stationPanel(list)+'<small>按录入尺寸生成的局部示意。底图和现场尺寸、朝向、支撑、通道均须现场复核。工人地图含底图、图稿与打卡入口，仅供项目内部使用。</small>';
 for(const input of root.querySelectorAll('[data-mock]'))input.onchange=async()=>{
  try{
   if(!input.files[0])return;
   const t=list.find(t=>t.key===input.dataset.mock);
   const url=await imageURL(input.files[0]),img=await bitmap(url),f={url,w:img.width,h:img.height};
   if(!root.isConnected)return;
   if(f.w<360||f.h<180)throw Error('照片过小，请选用清晰的现场原图。');
   chooseCorners(t.key+' · '+t.r.name,'按左上、右上、右下、左下，点选画面安装范围。合成仅在本页保留，请导出工人地图。',f,photoCanvas(f),['左上','右上','右下','左下'],async pts=>{
    const result=await composeScene(pts,f,t.m);
    files.mock??={}; files.mock[t.key]={key:refKey(t.r),url:result};stationKey=t.key;designPage()
   })
  }catch(e){toast(e.message)}finally{input.value=''}
 };
 wireStations(root,stationKey,async k=>{
  stationKey=k;const img=root.querySelector('[data-detail="'+k+'"] img');
  if(!img.src)img.src=await stationView(list.find(t=>t.key===k))
 })
}
handlers.clearMock=d=>{delete files.mock[d.key];designPage()};
handlers.stationCheck=d=>{
 roomReady();if(layoutAB().blocked.length)throw Error('请先处理点位冲突');
 delete files.filter;step=28;draw();$('#check'+d.id).scrollIntoView({block:'center'})
};
handlers.saveStation=async d=>save(d.key+'-效果.jpg',bytes(await stationView(stationList().find(t=>t.key===d.key))),'image/jpeg');
handlers.workBook=async()=>{
 roomReady();exportReady(true);
 const list=stationList(),key=taskSignature(),root=$('#stations');
 for(const t of list)t.url=await stationView(t);
 const link=await openCode(true);
 if(!root.isConnected||key!==taskSignature())throw Error('地图有变动，请重新导出');
 const html=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>施工点位图</title><body style="max-width:1060px;margin:20px auto;padding:0 14px;font:15px/1.6 Microsoft YaHei,sans-serif;color:#183c40"><b>${E(cfg.title)}　/　V${cfg.rev}　·　仅限项目内部验收使用</b><p>点地图色块查位置和朝向。坐标取占地左上角，施工前复尺。整组装齐后联网打卡，导出手机记录交负责人。</p>${stationPanel(list,link)}<script>(${wireStations.toString()})(document)<\/script></body></html>`;
 save(site+'-工人点位图.html',html,'text/html')
};

// Room coordinates in metres, north-west inside corner at (0, 0).
const gridM=n=>Math.round(n*1000)/1000;
function overlapAB(a,b){
 return a.x<b.x+b.w-.0005&&a.x+a.w>b.x+.0005&&a.y<b.y+b.h-.0005&&a.y+a.h>b.y+.0005
}
function layoutAB(){
 const C=cfg,A=isA(),W=C.width,L=C.length,m=W/2,H=L+C.depth,[width,height]=dims();
 const slots=[],blocked=[],changes=[],seats=[],free=[],columns=[],zones=C.zones||[];
 const stop=s=>{if(!blocked.includes(s))blocked.push(s)};
 const rect=(x,y,w,h,tag)=>({x:gridM(x),y:gridM(y),w:gridM(w),h:gridM(h),tag});
 const door=rect(m-C.door/2,L-1.1,C.door,1.1+Math.min(1.2,C.depth),'出入口');
 const aisle=rect(m-.6,A?3.5:.95,1.2,Math.max(.1,L-1.1-(A?3.5:.95)),'通道');
 if(!A)for(const [x,y] of C.columns)columns.push(rect(x-.2,y-.2,.4,.4,'柱'));
 free.push(door,aisle,...zones,...columns);
 if(C.door>W||A&&(C.corridor<C.door||C.depth<2))stop('入口或走廊尺寸冲突，请复核场地。');
 if(width>W||width>C.wall||height>C.ceiling)stop('P01 尺寸超出可用墙面或净空。');
 if(A&&(W<9||L<13.2||C.people>120))stop('当前座区无法按本版 12 列排布，请复尺、减座或分场。');
 if(!A&&C.people>30)stop('当前小厅排布按 30 人流动参观估算，请调整人数或分场。');
 if(A&&C.corridor>W)changes.push('走廊比主厅更宽，请校对走廊的中心位置。');
 for(let i=0;i<columns.length;i++){
  const c=columns[i];
  if(c.x<0||c.y<0||c.x+c.w>W||c.y+c.h>L)stop('柱 '+(i+1)+' 超出场地。');
  if([door,aisle,...zones,...columns.slice(0,i)].some(z=>overlapAB(c,z)))stop('柱 '+(i+1)+' 与出入口、禁放区或其他柱位重叠。')
 }
 for(const z of zones){
  if(z.x<0||z.x+z.w>W+.0001||z.y<0||z.y+z.h>H+.0001||z.w<=0||z.h<=0)stop('有禁放区超出场地，请重新标定。')
 }
 for(const r of rows()){
  if(r.id!=='P06'&&r.h>C.ceiling)stop(r.id+' 超出净空。');
  if(r.id==='P02'&&r.w>C.corridor)stop('P02 超出走廊墙面。')
 }
 if(A)for(let i=0;i<Math.min(C.people,120);i++){
  const s=rect(m+(i%12<6?-4:.72)+(i%6)*.55,4.22+Math.floor(i/12)*.84,.46,.49,'座椅');
  if(free.some(t=>overlapAB(s,t)))stop('座椅与禁放区相交，请调整人数、座区或通道。');
  seats.push(s)
 }
 const positions=(start,lo,hi)=>{
  if(hi<lo-.001)return [];
  const a=[Math.min(hi,Math.max(start,lo)),lo,hi];for(let v=lo;v<=hi;v+=.1)a.push(gridM(v));
  return [...new Set(a.map(gridM))].sort((x,y)=>Math.abs(start-x)-Math.abs(start-y))
 };
 function place(id,index,candidates,area=[0,0,W,L]){
  let firstHit='';
  for(const c of candidates){
   if(c.x<area[0]-.001||c.y<area[1]-.001||c.x+c.w>area[2]+.001||c.y+c.h>area[3]+.001)continue;
   const hit=free.find(o=>overlapAB(c,o))||slots.find(o=>overlapAB(c,o))||seats.find(o=>overlapAB(c,o));
   if(hit){firstHit=firstHit||hit.tag;continue}
   const moved=c.x!==candidates[0].x||c.y!==candidates[0].y;
   if(moved)changes.push(id+' 第 '+index+' 处已避让'+(firstHit||'边界')+'，移至 ('+c.x+', '+c.y+') m。');
   slots.push({...c,tag:id,id,index,moved});return c
  }
  stop(id+' 第 '+index+' 处与'+(firstHit||'可用区域')+'冲突，未找到可放位置。');return null
 }
 const wall=Math.min(W,C.wall);
 const north=positions(m-width/2,m-wall/2,m+wall/2-width).map(x=>rect(x,.06,width,.34));
 const main=place('P01',1,north);
 if(A){
  place('P06',1,[rect(main?.x??m-width/2,.4,width,3)]);
  const sw=Math.min(4,C.corridor);
  place('P02',1,positions(m-sw/2,m-C.corridor/2,m+C.corridor/2-sw).map(x=>rect(x,H-.58,sw,.5)),[m-C.corridor/2,L,m+C.corridor/2,H]);
  for(let i=0;i<2;i++)place('P05',i+1,[rect(m+(i?.72:-4),3.61,3.21,.48)]);
  for(let i=0;i<C.boards;i++){
   const ys=positions(4.5+Math.floor(i/2)*5,4.16,L-1.35);
   place('P03',i+1,[i%2,1-i%2].flatMap(k=>ys.map(y=>rect(k?W-.69:.1,y,.59,1.2))))
  }
 }else{
  for(let i=0;i<4;i++){
   const ys=positions(1.6+Math.floor(i/2)*3.1,1,L-2.5);
   place('P05',i+1,[i%2,1-i%2].flatMap(k=>ys.map(y=>rect(k?W-.89:.18,y,.7,1.5))))
  }
 }
 for(let i=0;i<C.stands;i++){
  const ys=A?positions(1+Math.floor(i/2)*1.28,.65,2.9):positions(L-.83,L-1.6,L-.65);
  place('P04',i+1,[i%2,1-i%2].flatMap(k=>ys.map(y=>rect(A?(k?W-.94:.14):(k?.22:W-1.02),y,.8,A?.63:.58))))
 }
 return {slots,free,zones,columns,door,aisle,seats,changes,blocked}
}
function geometry(){
 const [w,h]=dims(),report=layoutAB(),messages=[];
 if(w<cfg.panel)messages.push('背景宽由 '+cfg.panel+' m 收至 '+w+' m，取主墙和场宽的较小值。');
 if(h<cfg.requested)messages.push('背景高由 '+cfg.requested+' m 收至 '+h+' m，按本案例预留 0.4 m 顶部空间。');
 if(isA()&&cfg.corridor<4)messages.push('签到墙已缩至走廊可用宽度。');
 if(calc().gross>fen(cfg.budget))messages.push('报价超出预算 '+cash(calc().gross-fen(cfg.budget))+' 元，请调整范围或单价。');
 return messages.concat(report.changes,report.blocked)
}
function coordinatesCSV(){
 const {slots,free}=layoutAB();
 return csv([['类别','编号','序号','西北角X(m)','西北角Y(m)','占地宽(m)','占地深(m)','位置调整'],...slots.map(r=>['物料位置',r.id,r.index,r.x,r.y,r.w,r.h,r.moved?'已避让':'原位置']),...free.map((z,i)=>['保留范围',z.tag,i+1,z.x,z.y,z.w,z.h,'禁放'])])
}
function mapFrame(){
 const W=cfg.width,L=cfg.length,H=L+cfg.depth,extent=Math.max(W,cfg.corridor);
 const source=files.base;
 if(source&&files.cal){
  const scale=Math.min(810/source.w,795/source.h),[x,y,x2,y2]=files.cal;
  const sx=(x2-x)*scale/W,sy=(y2-y)*scale/L;
  const left=Math.max(20,20+(extent-W)*sx/2-x*scale);
  const ox=left+x*scale,oy=34+y*scale;
  return {sx,sy,ox,oy,sw:source.w*scale,sh:source.h*scale,left,top:34,width:Math.max(source.w*scale+left+24,ox+sx*(W+extent)/2+26),height:Math.max(620,source.h*scale+66,oy+sy*H+58),source}
 }
 const scale=Math.min(510/extent,755/H);
 return {sx:scale,sy:scale,ox:30+(extent-W)*scale/2,oy:45,width:extent*scale+60,height:Math.max(620,scale*H+100)}
}
function plan(compact=false){
 const a=isA(),W=cfg.width,L=cfg.length,H=L+cfg.depth,m=W/2;
 const {slots,free,seats,blocked}=layoutAB(),f=mapFrame(),{sx,sy,ox,oy,width,height,source}=f;
 const col=a?'#124775':'#8c3f26',X=x=>ox+sx*x,Y=y=>oy+sy*y;
 const txt=(x,y,text,color='#24403e',size=12,align='middle',bold=false)=>`<text x="${x}" y="${y+size*.34}" font-size="${size}" text-anchor="${align}" fill="${color}" font-weight="${bold?700:400}">${E(text)}</text>`;
 const rect=(x,y,w,h,c,attr='')=>`<rect x="${X(x)}" y="${Y(y)}" width="${w*sx}" height="${h*sy}" fill="${c}" ${attr}/>`;
 const frame=(r,c,attr)=>rect(r.x,r.y,r.w,r.h,c,attr);
 let g=`<rect width="100%" height="100%" fill="#f4f7f5"/>`;
 if(source)g+=`<image x="${f.left}" y="${f.top}" width="${f.sw}" height="${f.sh}" href="${source.url}"/>`;
 else g+=rect(0,0,W,L,'#fffef9','stroke="#9daea9" stroke-width="2"')+rect(m-cfg.door/2,L-.08,cfg.door,.16,'#fffef9');
 if(a)g+=rect(m-cfg.corridor/2,L,cfg.corridor,cfg.depth,'#dfe9e6','fill-opacity=".48" stroke="#8ea59b" stroke-dasharray="4 3"');
 if(source)g+=rect(0,0,W,L,'none','stroke="#498282" stroke-width="1.5" stroke-dasharray="4 5"');
 g+=txt(X(m),21,'北 ↑　可用墙面 '+cfg.wall+' m · 净高 '+cfg.ceiling+' m',col,14);
 for(const r of seats)g+=frame(r,'#acbec5','rx="2" opacity="'+(source?.46:1)+'"');
 for(const r of free){
  if(r.tag==='柱')g+=frame(r,'#3c3433')+txt(X(r.x+r.w/2),Y(r.y+r.h/2),'柱','#fff',10);
  else if(r.tag==='通道')g+=frame(r,'#f7bf59','fill-opacity=".12"')+`<path d="M${X(m)} ${Y(r.y+r.h)}V${Y(r.y)} l-6 12 h12 l-6-12" fill="#d58031" stroke="#d58031" stroke-width="2" stroke-dasharray="6 4"/>`;
  else g+=frame(r,'#ea7355','fill-opacity=".23" stroke="#bd4337" stroke-width="1.4" stroke-dasharray="5 3"')+txt(X(r.x+r.w/2),Y(r.y+r.h/2),r.tag,'#a23a26',11,'middle',true)
 }
 if(a)g+=txt(X(m),Y(L+1.49),'走廊 '+cfg.corridor+' × '+cfg.depth+' m　·　门宽 '+cfg.door+' m');
 const colors={P01:col,P02:col,P03:'#2a7273',P04:'#216c60',P05:a?'#446380':'#a55e37',P06:'#bbdbed'};
 for(const r of slots){
  const x=X(r.x+r.w/2),y=Y(r.y+r.h/2),big=r.w*sx>115,carpet=r.id==='P06';
  const label=r.id+(compact===true&&slots.some(v=>v.id===r.id&&v.index!==r.index)?'-'+String(r.index).padStart(2,'0'):'')+(big?{P01:' · '+dims().join(' × ')+' m',P02:' · 签到墙',P05:' · 导师席',P06:' · 舞台地毯'}[r.id]||'':'');
  g+=`<g data-point="${r.id}" data-index="${r.index}"><title>${r.id} · ${r.x}, ${r.y} m</title>`;
  g+=frame(r,colors[r.id],`rx="2" fill-opacity="${source?(carpet?.36:.82):1}" stroke="${r.moved?'#ed8028':colors[r.id]}" stroke-width="${r.moved?3:.4}"`);
  const fs=big?12:compact===true?8:10;
  if(source||r.w*sx<26||r.h*sy<14)g+=`<rect x="${x-(big?55:13)}" y="${y-8}" width="${big?110:26}" height="16" rx="4" fill="${colors[r.id]}"/>`;
  g+=txt(x,y,label,carpet?'#173c56':'#fff',fs,'middle',true)+'</g>'
 }
 g+=txt(X(m),height-25,'南　·　场宽 '+W+' m　进深 '+L+' m　·　门宽 '+cfg.door+' m');
 if(compact===true)return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">${g}</svg>`;
 const tx=(y,s,c='#324d49',size=13,bold=false)=>txt(width+16,y,s,c,size,'start',bold);
 g+=tx(45,cfg.title.slice(0,15),col,19,true)+tx(76,cfg.people+' 人 · '+(source?'已标注上传底图':'按米绘制示意图'));
 pointList().forEach((r,i)=>{
  g+=tx(124+i*61,r.id+'　'+r.name,col,15,true)+tx(147+i*61,r.where+' · '+r.w+' × '+r.h+' m · '+r.q+' 件')
 });
 g+=tx(height-109,'红色虚线　出入口与禁放区','#ac432b',13,true)+tx(height-85,'橙色描边　已避让的位置','#9f581c')+tx(height-61,blocked.length?'有 '+blocked.length+' 处未解决冲突':'已核对录入的禁放范围',blocked.length?'#b02917':'#136657',13,true)+tx(height-35,'坐标原点在室内西北角，施工前复尺');
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width+318} ${height}" style="font-family:Microsoft YaHei,sans-serif" role="img" aria-label="原图点位与禁放校验">${g}</svg>`
}

function roomTools(){
 const r=layoutAB(),base=files.base;
 return `<section class="card"><div class="bar"><div><h2>原图标点与禁放区</h2><p>北向朝上，X 向右，Y 向下，单位为米。门前与中央通道已预留。</p></div>${pill(r.blocked.length?'有冲突 · 已拦截':r.changes.length?'已避让':'未见重叠',r.blocked.length?'danger':'')}</div>
 <div class="ops op">${fileInput('base',base?'换平面图':'上传原平面图')}${base?btn('校准内墙','calibrate','sm')+btn('移除底图','removeMap','sm'):''}${btn('在图上框禁放区','drawZone','sm')}</div>
 <p class="op">${base?E(base.name)+(files.cal?' · 已标定西北和东南角，点位叠加在原图。':' · 须点选主厅西北、东南内角，走廊另计。'):'可用 JPG / PNG 平面图标点，或直接在尺寸图框选消防口。禁放范围按场馆实测录入。'}</p>
 <form id="zoneForm" class="inline op">${[['X',0],['Y',1],['宽',1],['深',1]].map(([t,v],i)=>'<label>'+t+'<input type="number" name="z'+i+'" min="'+(i<2?0:.01)+'" step=".01" max="30" required value="'+v+'"></label>').join('')}<button type="submit">添加禁放区</button></form>
 ${(cfg.zones||[]).map((z,i)=>'<div class="pair op">'+E(z.tag+'　('+z.x+', '+z.y+')　'+z.w+' × '+z.h+' m')+btn('移除','dropZone','sm','data-i="'+i+'"')+'</div>').join('')}
 <div class="op">${r.blocked.map(s=>'<p class="red">'+E(s)+'</p>').join('')||'<small>仅核对录入边界。消防设施、疏散、现场核容及安全间距由场馆确认。</small>'}</div></section>`
}
function fileInput(key,t){
 return `<label class="btn sm">${t}<input type="file" hidden accept="image/png,image/jpeg" data-file="${key}"></label>`
}
function uploadPanel(){
 return `<div class="card stack"><div class="ops">${fileInput('base','选择平面图')+fileInput('photo','选择场地照片')}</div><p>仅在此页使用，JPG / PNG 各不超过 32 MB。先校准平面图，再在场地照片里点出主背景四角。</p>
 ${['base','photo'].map(k=>files[k]?'<div class="pair"><b>'+E(files[k].name)+'</b>'+btn(k==='base'?'校准内墙':'主背景四角合成',k==='base'?'calibrate':'placeArt','sm')+'</div><img src="'+files[k].url+'">':'').join('')}</div>`
}
function bindRoom(){
 const zone=$('#zoneForm');
 zone.onsubmit=e=>{e.preventDefault();const v=[...new FormData(zone).values()].map(Number);try{addZone(...v)}catch(err){warn(err.message);toast(err.message)}};
 for(const input of document.querySelectorAll('[data-file]'))input.onchange=async()=>{
  if(!input.files[0])return;
  const key=input.dataset.file,f=input.files[0],before=site;
  try{
   const url=await imageURL(f),im=await bitmap(url);
   if(before!==site||step!==26)return;
   if(im.width<90||im.height<90)throw Error('图像过小，请换用清晰原件。');
   files[key]={url,w:im.width,h:im.height,name:f.name};
   if(key==='base'){delete files.cal;view='source';designPage();handlers.calibrate()}
   else{delete files.photoScene;view='source';designPage();handlers.placeArt()}
  }catch(err){warn(err.message);toast(err.message)}
 }
}
function addZone(x,y,w,h){
 if((cfg.zones||[]).length>=16)throw Error('最多 16 个附加禁放区。');
 if(x<0||y<0||w<=0||h<=0||x+w>cfg.width+.001||y+h>cfg.length+cfg.depth+.001)throw Error('禁放区须在平面范围内，且宽和深为正。');
 const list=(cfg.zones||[]).slice();
 list.push({x:gridM(x),y:gridM(y),w:gridM(w),h:gridM(h),tag:'禁放 '+(list.length+1)});
 cfg.zones=list;view='plan';commit();draw()
}
function chooseCorners(title,intro,frame,svg,labels,apply){
 let pts=[];
 popup(title,`<p>${intro}</p><div id="pickCanvas">${svg}</div><div class="pair op"><b id="pickHint" role="status"></b><div class="ops"><button id="undoPick">撤回一点</button><button id="applyPick" class="main" disabled>确认应用</button></div></div>`);
 const el=$('#pickCanvas svg'),ns='http://www.w3.org/2000/svg';
 const ink=document.createElementNS(ns,'g');el.append(ink);
 const render=()=>{
  const f=frame.w*.012;
  $('#pickHint').textContent=pts.length===labels.length?'确认范围后应用。':'请点选 '+labels[pts.length]+'（'+(pts.length+1)+'/'+labels.length+'）';
  $('#applyPick').disabled=pts.length!==labels.length;
  const [a,b]=pts;
  const outline=labels.length===2&&b?`<rect x="${Math.min(a.x,b.x)}" y="${Math.min(a.y,b.y)}" width="${Math.abs(a.x-b.x)}" height="${Math.abs(a.y-b.y)}" fill="#2eaf91" fill-opacity=".15" stroke="#e07731" stroke-width="${f*.22}"/>`:`<polyline points="${pts.map(q=>q.x+','+q.y).join(' ')}" stroke="#e07731" stroke-width="${f*.22}" fill="none"/>`;
  ink.innerHTML=outline+pts.map((q,i)=>`<circle cx="${q.x}" cy="${q.y}" r="${f}" fill="#b03814" stroke="white" stroke-width="${f*.14}"/><text text-anchor="middle" fill="white" font-size="${f*1.35}" x="${q.x}" y="${q.y+f*.45}">${i+1}</text>`).join('')
 };
 el.onclick=e=>{
  if(pts.length===labels.length)return;
  const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform(el.getScreenCTM().inverse());
  if(pt.x<0||pt.x>frame.w||pt.y<0||pt.y>frame.h)return;
  pts.push(pt);render()
 };
 $('#undoPick').onclick=()=>{pts.pop();render()};
 $('#applyPick').onclick=async()=>{
  $('#applyPick').disabled=true;
  try{await apply(pts);handlers.close()}catch(err){$('#pickHint').textContent=err.message;$('#applyPick').disabled=false}
 };
 render()
}
function photoCanvas(f){
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f.w} ${f.h}"><image href="${f.url}" width="${f.w}" height="${f.h}"/></svg>`
}
function sceneKey(){
 const custom=artFiles.M01?.url;
 return JSON.stringify([site,cfg.title,dims(),custom?imageHash(custom):0])
}
function sceneCurrent(){
 return files.photoScene&&files.photoScene.key===sceneKey()
}
function sceneURL(){
 return verifiedScene(sceneCurrent()?files.photoScene.url:venues[site])
}
async function composeScene(pts,f=files.photo,m=catalog()[0]){
 // Projective transform from the unit rectangle to the user's four wall corners.
 const [a,b,c,d]=pts;
 for(let i=0;i<4;i++){
  const x=pts[i],y=pts[(i+1)%4],z=pts[(i+2)%4];
  if((y.x-x.x)*(z.y-y.y)-(y.y-x.y)*(z.x-y.x)<25)throw Error('请按左上、右上、右下、左下依次选择四角。')
 }
 const scale=Math.min(1,2200/f.w,2000/f.h),W=Math.round(f.w*scale),H=Math.round(f.h*scale);
 const dx1=b.x-c.x,dx2=d.x-c.x,dx3=a.x-b.x+c.x-d.x;
 const dy1=b.y-c.y,dy2=d.y-c.y,dy3=a.y-b.y+c.y-d.y;
 const det=dx1*dy2-dx2*dy1,g=(dx3*dy2-dx2*dy3)/det,h=(dx1*dy3-dx3*dy1)/det;
 const A=b.x-a.x+g*b.x,B=d.x-a.x+h*d.x,D=b.y-a.y+g*b.y,F=d.y-a.y+h*d.y;
 const ctx=canvasAB(W,H);ctx.drawImage(await bitmap(f.url),0,0,W,H);
 const sw=1400,sh=Math.min(2200,Math.max(300,Math.round(sw*m.h/m.w))),art=canvasAB(sw,sh);
 if(artFiles[m.id]&&!checkArt(m).ok)throw Error(m.id+' 换稿未通过，请先检查比例与清晰度。');
 let svg=svgArt(m);
 if(m.id==='M01'&&!artFiles.M01&&cfg.title!==templates[site].title){
  svg=svg.replace(/<text [^>]+>[^<]*<\/text>/g,el=>el.includes('>'+templates[site].title+'<')?el.replace('>'+templates[site].title+'<','>'+E(cfg.title)+'<').replace(/font-size="[^"]+"/,'font-size="'+Math.min(m.w*.8/Math.max(1,cfg.title.length),m.h*.15)+'"'):el)
 }
 art.drawImage(await bitmap('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)),0,0,sw,sh);
 const frame=ctx.getImageData(0,0,W,H),pix=frame.data,tex=art.getImageData(0,0,sw,sh).data;
 const left=Math.max(0,Math.floor(Math.min(...pts.map(p=>p.x))*scale)),right=Math.min(W,Math.ceil(Math.max(...pts.map(p=>p.x))*scale));
 for(let y=0;y<H;y++)for(let x=left;x<right;x++){
  const X=x/scale,Y=y/scale;
  const i=A-X*g,j=B-X*h,k=D-Y*g,l=F-Y*h,q=X-a.x,r=Y-a.y,den=i*l-j*k;
  if(Math.abs(den)<.001)continue;
  const u=(q*l-j*r)/den,v=(i*r-k*q)/den;
  if(u<0||v<0||u>=1||v>=1)continue;
  const to=4*(y*W+x),from=4*(Math.floor(v*sh)*sw+Math.floor(u*sw));
  const brightness=.84+(pix[to]+pix[to+1]+pix[to+2])/4100;
  for(let n=0;n<3;n++)pix[to+n]=tex[from+n]*brightness
 }
 ctx.putImageData(frame,0,0);
 return tagAIImage(ctx.canvas,'场记 / 本地透视合成')
}
Object.assign(handlers,{
 dropZone:d=>{cfg.zones.splice(+d.i,1);cfg.zones.forEach((z,i)=>z.tag='禁放 '+(i+1));commit();draw()},
 removeMap:()=>{delete files.cal;delete files.base;view='plan';designPage()},
 removePhoto:()=>{delete files.photo;delete files.photoScene;view='scene';designPage()},
 calibrate:()=>{
  const f=files.base;
  chooseCorners('校准原平面图','选择主厅内墙西北角和东南角，走廊不计入主厅。图纸须北向朝上。',f,photoCanvas(f),['左上内角','右下内角'],([a,b])=>{
   if(b.x-a.x<f.w*.14||b.y-a.y<f.h*.14)throw Error('请重新选取左上和右下内角，范围过小或方向相反。');
   files.cal=[a.x,a.y,b.x,b.y];view='plan';designPage()
  })
 },
 drawZone:()=>{
  const f=mapFrame();
  chooseCorners('添加禁放区','请在场地范围内点出消防口或设施保护区域的两个对角。',{w:f.width+318,h:f.height},plan(),['第一角','对角'],([a,b])=>{
   const round2=t=>Math.round(t*100)/100;
   const x=round2((Math.min(a.x,b.x)-f.ox)/f.sx),y=round2((Math.min(a.y,b.y)-f.oy)/f.sy);
   addZone(x,y,round2(Math.abs(b.x-a.x)/f.sx),round2(Math.abs(b.y-a.y)/f.sy))
  })
 },
 placeArt:()=>{
  const f=files.photo;
  chooseCorners('在场地照片合成主背景','按现场测量位置圈定主背景四角，照片透视只供提案参考，不能用于量尺。',f,photoCanvas(f),['左上','右上','右下','左下'],async pts=>{
   files.photoScene={url:await composeScene(pts),key:sceneKey()};view='scene';designPage()
  })
 }
});
function exportReady(mapOnly=false){
 const r=layoutAB();
 if(r.blocked.length)throw Error('停止导出 · '+r.blocked.join(' '));
 if(files.base&&!files.cal)throw Error('底图尚未标定，请校准或移除。');
 if(!mapOnly&&files.photo&&!sceneCurrent())throw Error('请在场地照片中重新圈定本版主背景，或移除照片。');
 if(!mapOnly&&cfg.title!==templates[site].title&&!sceneCurrent())throw Error('名称已改，请用场地照片合成对应效果，避免带错活动名。');
 if(calc().gross>fen(cfg.budget))throw Error('报价超过预算，请调整后再导出整套方案。');
 if(files.inputs||files.rates)throw Error('有未保存改动，请先更新方案或保存单价。')
}
