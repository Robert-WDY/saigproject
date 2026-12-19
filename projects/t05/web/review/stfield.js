'use strict';
function documentPage(title,html){
 return `<!DOCTYPE html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${E(title)}</title><style>
 *{box-sizing:border-box}body{max-width:900px;margin:auto;color:#173237;font:15px/1.65 "Microsoft YaHei",sans-serif}article{padding:24px;break-after:page}article:last-child{break-after:auto}h1,h2{line-height:1.3}h1{font-size:29px}span,small{color:#327464}img,svg{width:100%;max-height:700px;object-fit:contain}table{border-collapse:collapse;width:100%;font-size:13px}td,th{text-align:left;padding:8px;border-bottom:1px solid #d6e3dc}th{background:#e6f2ee}section{break-inside:avoid;border-bottom:1px solid #bccbc5;padding:10px 0}section img{height:110px;width:23%;vertical-align:middle;margin-right:10px}section div{display:inline-block;vertical-align:middle;width:48%}@page{size:A4;margin:14mm}@media print{article{padding:0}body{font-size:14px}section img{height:93px}*{print-color-adjust:exact}}@media screen and (max-width:600px){section div{width:100%}section img{width:45%}article{padding:12px}table{font-size:11px}td,th{padding:3px}}
 </style><body>${html}</body></html>`
}
handlers.bundle=()=>{
 exportReady();
 const t=calc(),title=cfg.title+' · 活动布置提案',tag='场地 '+site+'　/　V'+cfg.rev+'　·　方案初稿';
 const html=documentPage(title,`<article><span>01　/　${tag}</span><h1>${E(title)}</h1><p>${cfg.people} 人　·　${cfg.length} × ${cfg.width} m　·　净高 ${cfg.ceiling} m　·　含税预算上限 ¥${show(cfg.budget)}</p>
 <img src="${sceneURL()}"><h2>设计方向</h2><p>${cfg.audience?E("主要来宾 · "+cfg.audience)+"　":""}${E(cfg.theme)}</p><p>场景图仅供风格参考，数量与规格以本版清单为准。${isA()?'来宾在厅外签到，经南门入场，沿中轴就座。两侧设展板，北墙设置主视觉。':'入口以门型展架引导，摊位沿两侧展开，北墙设置拍照区。柱位为暂定值。'}</p>
 <h2>含税估算　¥${cash(t.gross)}</h2><p>${geometry().map(E).join(' ')}</p></article>
 <article><span>02　/　${tag}</span><h1>点位与动线</h1>${plan()}<p>以米为单位。现场请复核净空、柱位、消防通道、电源位置和进场条件。此图仅用于沟通布置意向。</p></article>
 <article><span>03　/　${tag}</span><h1>物料与费用明细</h1>${table(['点位','物料与工艺','规格 × 件数','计价量','未税单价','小计 / 元'],rows().map(r=>[r.id,r.name+'<br><small>'+r.material+'</small>',spec(r)+' × '+r.q, r.measure+' '+r.unit,show(r.price),cash(r.sub)]))}
 <p>未税 ¥${cash(t.net)}　　税额（${cfg.tax}%）¥${cash(t.vat)}</p><h2>含税合计　¥${cash(t.gross)}</h2><p>${t.cap}</p><p>以上为本次方案估算，税率按项目假设演算。仅含表内项目，增项需另行确认。${isA()?'导师席台卡按 200 × 100 mm 双面计，纸张及工艺待签样。':''}复尺、材料打样与报价确认后方可下单。</p></article>`);
 save(site+'-提案.zip',zip({'布置提案.html':html,'点位平面图.svg':plan(),'AI效果示意.jpg':bytes(sceneURL()),'点位清单.csv':pointCSV(),'项目单价.csv':priceCSV(),'基准报价.csv':fileTable(baseline()),'点位坐标与禁放区.csv':coordinatesCSV(),'物料制作清单.xlsx':new Uint8Array(sheetFile({'物料清单':pointCSV()})),'客户报价.xlsx':new Uint8Array(sheetFile({'报价单':fileTable(baseline())})),'三表核查.xlsx':new Uint8Array(sheetFile({'报价单':fileTable(baseline()),'价格表':priceCSV(),'点位清单':pointCSV()}))}))
};
const singleKey=()=>storeKey(site)+'.single';
const singleName=()=>taskMobile?taskMobile.custom||'':step===28?localStorage.getItem(singleKey())||'':'';
const fieldSuffix=()=>singleName()?'.single':'';
const fieldRef=r=>r.special?localStorage.getItem(singleKey()+'.ref'):uploadRefs[r.id];
const pointList=()=>singleName()?[{id:'P01',special:true,name:singleName(),where:'独立验收',q:1,w:0,h:0,material:'整体'}]:rows().filter(r=>r.id.startsWith('P'));
const fieldKey=()=>storeKey(site)+'.field'+fieldSuffix();
function recordMap(){
 try{return JSON.parse(localStorage.getItem(fieldKey()))||{}}catch{return {}}
}
function storeField(data){
 try{localStorage.setItem(fieldKey(),JSON.stringify(data))}catch{throw Error('本地空间不足，请先导出并清理旧照片。')}
}
function refKey(r){
 if(r.special)return JSON.stringify([r.name,imageHash(fieldRef(r)||'')]);
 const art=catalog().filter(x=>x.p===r.id).map(m=>{const pic=artFiles[m.id];let hash=0;if(pic)for(let i=0;i<pic.url.length;i++)hash=Math.imul(hash,31)+pic.url.charCodeAt(i)|0;return [m.id,hash]});
 const places=layoutAB().slots.filter(s=>s.id===r.id).map(s=>[s.x,s.y]);
 return JSON.stringify([cfg.title,r.w,r.h,r.q,art,places,uploadRefs[r.id]?imageHash(uploadRefs[r.id]):0])
}
function canvasAB(w,h){
 const c=document.createElement('canvas');c.width=w;c.height=h;return c.getContext('2d',{willReadFrequently:true})
}
async function renderRef(r,count=r.q,offset=0,baseCount=count){
 if(r.special){if(!fieldRef(r))throw Error('请先上传此点位的效果图');return fieldRef(r)}
 if(uploadRefs[r.id]&&arguments.length===1)return uploadRefs[r.id];
 const pen=canvasAB(640,360),ms=catalog().filter(m=>m.p===r.id);
 pen.fillStyle='#e1dfdb';pen.fillRect(0,0,640,360);pen.fillStyle='#bdbbb7';pen.fillRect(0,314,640,46);
 const n=Math.min(r.q,12),cols=n>6?6:n,lines=Math.ceil(n/cols),box=612/cols,high=296/lines;
 for(let i=0;i<Math.min(count,n);i++){
  const m=ms[i%ms.length],ratio=m?m.w/m.h:r.w/r.h,w=Math.min(box-14,high*ratio-6),h=w/ratio,x=14+box*(i%cols)+(box-w)/2+offset,y=314-high*(lines-1-Math.floor(i/cols))-h;
  if(m)pen.drawImage(await bitmap('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svgArt(m))),x,y,w,h);
  else {pen.fillStyle='#33587e';pen.fillRect(x,y,w,h)}
  if(i<baseCount&&/展板|易拉宝|门型展架/.test(r.name)){
   pen.fillStyle='#767b7c';pen.fillRect(x+w*.15,y+h,w*.7,6);
   pen.fillStyle='#383c43';pen.fillRect(x+w*.09,y+h+6,w*.82,7)
  }
 }
 return pen.canvas.toDataURL('image/jpeg',.87)
}
function progressAB(){
 const data=recordMap(),list=pointList().map(r=>{
  const x=data[r.id],stale=x&&x.key!==refKey(r);
  const state=!x?'缺项':stale?'异常':(x.manual??x.ok)?'已完成':x.manual===false||!x.evidence||x.evidence==='异'?'异常':'待复核';
  const why=!x?'待施工或补拍':stale?'点位、设计或数量已变更，请重新拍照。':(x.manual===undefined?'':(x.manual?'人工确认 · ':'人工退回 · '))+x.reason;
  return {r,x,stale,state,why}
 });
 const n=list.length,labels=['已完成','异常','缺项'],k=labels.map(s=>list.filter(j=>j.state===s).length);
 if(list.some(j=>j.state==='待复核')){labels.push('待复核');k.push(list.filter(j=>j.state==='待复核').length)}
 return {list,counts:k,stats:[['完成率',Math.round(k[0]/n*100)+'%'],...labels.map((t,i)=>[t,k[i]+'/'+n])]}
}

let pendingShot=null;
const ownerCopy='仅限项目内部验收使用';
function captureAB(r,x,phone){
 return `<label class="btn main shoot">${phone?r.id+'　'+E(r.name):r.id+'　'+(x?'重拍':'拍照打卡')}<input hidden type="file" accept="image/*" capture="environment" data-pid="${r.id}"></label><label class="btn sm albumPick">从相册或文件上传<input hidden type="file" accept="image/*" data-album="${r.id}"></label>`
}
function fieldPage(){
 $('#toast').hidden=true;
 const {list,stats:summary}=progressAB();
 const single=singleName(),blank=single&&!fieldRef(list[0].r);
 const create=`<section class="card bar newPoint"><div><h2>独立点位验收</h2><small>${single?'上传效果图后发手机任务码。独立记录仅保存在本机，返回前请先导出。':'有自己的效果图？输入展位名即可单独验收，原项目记录保留。'}</small></div><div class="ops">${single?btn('返回项目点位','resetPoint'):'<input id="customPoint" maxlength="40" placeholder="输入展位或点位名称" aria-label="独立点位名">'+btn('新建点位','makePoint','main')}</div></section>`;
 const cards=list.map(({r,x,stale,state,why})=>`<section class="card point" data-evidence="${stale?'':x?.evidence||''}" id="check${r.id}">
 <div class="pair"><h2>${r.id}　${E(r.name)}</h2>${pill(state,state==='异常'?'danger':state==='缺项'?'warn':'')}</div>
 <p>${r.where}　${spec(r)} × ${r.q}</p>
 ${blank?'':captureAB(r,x,false)}
 <div class="photos"><div><small>${fieldRef(r)?'上传的定稿':single?'等待效果图':'按印件排布'}</small><img id="ref${r.id}" class="photo" alt="${r.id}"></div><div><small>${x?(x.sim?'模拟 · ':'')+E(x.stamp):'尚未提交'}</small>${x?'<button data-do="zoomAB" data-id="'+r.id+'"><img class="photo" src="'+x.url+'"></button>':'<div class="photo"></div>'}</div></div>
 <p class="reason" style="color:${state==='异常'?'#ad3420':'inherit'}">${E(why)}</p>${x&&!stale?verdictRows(x):''}
 <div class="ops"><label class="btn ${blank?'main':'sm'}">${blank?'上传效果图':'换参考图'}<input hidden data-ref="${r.id}" type="file" accept="image/*"></label>${!single&&uploadRefs[r.id]?btn('恢复参考','refDefault','sm','data-id="'+r.id+'"'):''}
 ${x&&!stale?btn(state!=='已完成'?'负责人确认完成':'退回整改','approveAB','sm','data-id="'+r.id+'"'):''}${x?.evidence&&!stale&&state==='待复核'?btn('退回补拍','returnShot','sm','data-id="'+r.id+'"'):''}${x?btn('删除','erasePhoto','sm','data-id="'+r.id+'"'):''}</div></section>`).join('');
 const nav=`<section class="card"><div class="bar"><div><h2>施工打卡　·　${ownerCopy}</h2><p>选点位 → 拍全景 → 提交。文件模式仅存本机，支持离线交接。打卡记录可导出交接。</p></div>
 <div class="ops">${btn('离线交接码','createTask','main')+btn('本机拍照页','crewAB')+btn('导出进度页','reportAB')+btn('清空本场照片','clearField','sm')}</div></div>
 <small>对照主物、主色、数量与可见配件。参考图最多排 12 件，光线和遮挡可能误报。完成表示正面初筛或人工确认，文字、尺寸、结构及隐蔽配件须实查。临时换图只在本页生效。</small>
 <div class="ops op">${btn('一键试验比对','tryField','sm',isA()?'data-mode="red" data-code="P02"':'data-mode="blank" data-code="P01"')}${isA()?btn('载入四张模拟图','simAB','sm')+btn('下载参考与模拟图','fieldZip','sm'):''}${btn('导出手机记录','handOver','sm')}<label class="btn sm">接收手机记录<input type="file" hidden id="mergeField" accept=".json"></label><small>模拟图仅供联验，不能作为现场凭证。</small></div></section>`;
 $('#content').innerHTML=crewOnly?`<div class="stack mobileCrew"><h2>${E(single||cfg.title)}</h2><p>${ownerCopy}　·　仅存本机</p><h3>点选点位拍照，拍全物料和底座</h3>${list.map(({r,x,state})=>'<section class="card">'+captureAB(r,x,true)+'<small>'+r.where+'　'+r.q+' 件　'+state+(x?'　'+E(x.stamp):'')+'</small></section>').join('')}<div class="ops">${btn('导出手机记录','handOver')+btn('看四项比对','managerAB')}</div></div>`:single?`<div class="stack sceneReview">${create}${stats(summary)}${blank?'':drawInbox()}${cards}<section class="card bar"><small>${ownerCopy} · 本机比对，首次加载约 24 MB。主体相近仍须人工签收。</small><div class="ops">${btn('导出进度页','reportAB')+btn('下载待办表','dispatchCsv')}</div></section></div>`:`<div class="stack">${create}${stats(summary)}${fieldDispatch()}${drawInbox()}${nav}<div class="files">${cards}</div></div>`;
 if($('#customPoint'))$('#customPoint').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)document.querySelector('[data-do=makePoint]').click()};
 if(!crewOnly&&!single)addFieldFilters();
 if(single&&!crewOnly){$('#checkP01').dataset.state=list[0].state;const h=$('#top h1');if(h)h.textContent=single;document.title=single+' · 独立验收';$('#top small').textContent='现场协作　/　独立点位';$('nav [data-step="28"] small').textContent='1 个独立点位'}
 if(!crewOnly&&!blank)for(const {r} of list){const el=$('#ref'+r.id);renderRef(r).then(url=>el.src=url).catch(()=>el.alt='参考图加载失败')}
 for(const el of document.querySelectorAll('[data-pid],[data-album],[data-ref]'))el.onchange=async()=>{
  if(!el.files.length)return;
  const before=site,scope=fieldKey();
  try{
   const r=pointList().find(r=>r.id===(el.dataset.pid||el.dataset.album||el.dataset.ref)),url=await cameraThumbnail(el.files[0]);
   if(before!==site||step!==28||scope!==fieldKey())return;

   if(el.dataset.ref){
    if(currentBox()){toast('请先结束同步再换图');return}
    if(r.special)localStorage.setItem(singleKey()+'.ref',url);else uploadRefs[r.id]=url;
    fieldPage();sceneMatch(url).catch(()=>toast('比对模块加载失败，请人工复核'));return
   }
   if(r.special&&!fieldRef(r))throw Error('请先上传效果图');
   pendingShot={r,url};
   popup(r.id+' · '+r.name,'<img style="width:100%;max-height:48vh;object-fit:contain" src="'+url+'"><p>'+ownerCopy+'。提交后会替换此点位上次记录。</p>'+btn('提交打卡','submitAB','main shoot'))
  }catch(e){toast('请使用 JPG、PNG、WebP，或切换手机相机为兼容格式 · '+e.message)}finally{el.value=''}
 };
 if($('#mergeField'))$('#mergeField').onchange=async e=>{
  try{await mergePhotoFile(e.target.files[0])}catch(err){warn(err.message);toast(err.message)}finally{e.target.value=''}
 }
}
function moveCrew(value){
 crewOnly=value;draw();scrollTo(0,0)
}
async function mockFiles(){
 const pics={};
 for(const r of pointList().slice(0,4))pics[r.id]=sceneTests[r.id]||await renderRef(r,r.q,3);
 return pics
}
async function mergePhotoFile(file){
 if(!file||file.size>6000000)throw Error('仅支持 6 MB 以内的本项目记录');
 const before=site,pack=JSON.parse(await file.text()),out=recordMap(),labels=[];
 const assigned=pack.type==='CJ-Assigned-1';
 if(assigned){
  const t=activeTask();
  if(pack.site!==site||!t||t.code!==pack.code)throw Error('任务码不匹配、点位已改或已停止接收。请重新出码。')
 }else if(pack.type!=='CJ-Internal-1'||pack.site!==site||pack.title!==cfg.title)throw Error('场地或项目名称不同，已停止接收');
 for(const r of pointList()){
  const x=pack.shots?.[r.id];
  if(!x)continue;
  if(!assigned&&x.key!==refKey(r))throw Error(r.id+' 规格、印件或参考图与手机不一致，请先确认项目版本。');
  if(typeof x.url!=='string'||!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(x.url)||x.url.length>2000000)throw Error('无效的照片记录');
  const result=await analyse(r,x.url,!!x.sim);
  result.stamp=String(x.stamp).slice(0,50);out[r.id]=result;labels.push(r.id)
 }
 if(!labels.length||before!==site||step!==28)throw Error('没有可接收的同项目记录');
 if(confirm('已在本机重新比对。用手机记录替换 '+labels.join('、')+' 的照片与复核状态？')){storeField(out);fieldPage();toast('合并完成 · '+labels.length+' 个点位')}
}
Object.assign(handlers,{
 makePoint:()=>{
  const name=$('#customPoint').value.trim();
  if(!name||/^[=+@-]/.test(name))throw Error('请输入点位名称，首字符请用汉字、字母或数字');
  if(currentBox())throw Error('请先结束同步');
  files.filter='全部';localStorage.setItem(singleKey(),name);draw()
 },
 resetPoint:()=>{
  if(currentBox())throw Error('请先结束同步');
  if(!confirm('请先导出需要的进度页。返回后将清除此独立点位的定稿与记录，保留原项目。'))return;
  localStorage.removeItem(fieldKey());localStorage.removeItem(singleKey()+'.ref');localStorage.removeItem(singleKey());draw()
 },
 returnShot:d=>{const data=recordMap(),x=data[d.id];if(!confirm('标记异常并要求补拍？请另行通知施工人员。'))return;x.manual=false;x.reviewed=new Date().toLocaleString('zh-CN');storeField(data);fieldPage()},
 crewAB:()=>moveCrew(true),managerAB:()=>moveCrew(false),
 submitAB:async()=>{
  const {r,url}=pendingShot,scope=fieldKey(),sig=refKey(r);const result=await analyse(r,url);
  if(!pendingShot||pendingShot.url!==url||step!==28||scope!==fieldKey()||sig!==refKey(r))throw Error('点位或照片已变化，请重新提交。');
  storeField({...recordMap(),[r.id]:result});handlers.close();pendingShot=null;fieldPage();
  if(!crewOnly)$('#check'+r.id)?.scrollIntoView({block:'center'});
  toast(r.id+' · '+result.reason)
 },
 refDefault:d=>{if(currentBox())throw Error('请先结束同步再换图');delete uploadRefs[d.id];fieldPage()},
 approveAB:d=>{const data=recordMap(),x=data[d.id];if(!confirm('负责人已核对 '+d.id+' 实物，确认改变验收状态？'))return;x.manual=!(x.manual??x.ok);x.reviewed=new Date().toLocaleString('zh-CN');storeField(data);fieldPage()},
 clearField:()=>{if(confirm('删除本机该场地的所有照片和复核结果？')){localStorage.removeItem(fieldKey());uploadRefs={};fieldPage()}},
 erasePhoto:d=>{if(confirm('删除本机 '+d.id+' 的打卡照片和复核记录？')){const data=recordMap();delete data[d.id];storeField(data);fieldPage()}},
 zoomAB:d=>{const x=recordMap()[d.id];popup(d.id+' · '+x.stamp,'<img src="'+x.url+'" style="width:100%"><p>'+E(x.reason)+'</p>'+verdictRows(x))},
 simAB:async()=>{if(Object.keys(recordMap()).length)throw Error('已有记录，请先导出并清空后再演练。');
 const before=site,photos=await mockFiles(),out={};for(const r of pointList().slice(0,4))out[r.id]=await analyse(r,photos[r.id],true);
 if(site!==before||step!==28||Object.keys(recordMap()).length)throw Error('场地或记录已经变化，未写入模拟图。');
 storeField(out);fieldPage();scrollTo(0,0)},
 fieldZip:async()=>{const obj={};for(const r of pointList())obj['参考/'+r.id+'-'+r.name+'.jpg']=bytes(await renderRef(r));
 for(const [k,v] of Object.entries(await mockFiles()))obj['模拟/'+k+'.jpg']=bytes(v);
 obj['补测/空墙.jpg']=bytes(await renderRef(rows()[0],0));
 obj['补测/易拉宝少一个底托.jpg']=bytes(await renderRef(rows()[3],cfg.stands,0,cfg.stands-1));
 obj['补测/四块仅装两块-平面.jpg']=bytes(await renderRef(rows()[2],2,3));
 obj['用例说明.txt']='仅供模拟验收。P01、P04 为排布模拟图，P02 为 AI 红金错版，P03 为 AI 两块展板。P05、P06 不提交。请按编号打卡，对比不读取文件名。';save('现场对照.zip',zip(obj))},
 handOver:()=>{
  const shots={};for(const [id,{sim,url,stamp,key}] of Object.entries(recordMap()))shots[id]={sim,url,stamp,key};
  if(!Object.keys(shots).length)throw Error('没有可交接的记录');
  save(site+'-仅限内部打卡.json',JSON.stringify({type:'CJ-Internal-1',site,title:cfg.title,shots}),'application/json')
 },
 reportAB:()=>{const {list,stats}=progressAB();const title=(singleName()||cfg.title)+' · 施工进度';
 const rows=list.map(({r,x,state,why})=>'<section>'+(x?'<img src="'+x.ref+'"><img src="'+x.url+'">':'')+'<div class="entry"><b>'+r.id+' '+E(r.name)+'　'+state+'</b><br>'+E(why)+'<br><small>'+(x?(x.sim?'模拟 ':'')+E(x.stamp)+(x.reviewed?'　复核 '+E(x.reviewed):''):'尚未打卡')+'</small></div>'+verdictRows(x)+'</section>').join('');
 save(site+'-内部进度.html',documentPage(title,`<style>@media print{h1{font-size:23px;margin:6px 0}h3,p{margin:5px 0}section{padding:5px 0}section img{height:74px}section .entry{font-size:12px}article .verdict div{font-size:11px}article .verdict{padding:2px}}.verdict{display:block;width:100%;line-height:1.5;padding:5px;background:#f3f7f4}.verdict div{display:flex;gap:14px;width:100%;font-size:13px}.verdict b{width:66px}.verdict .fail span{color:#a31e12}.verdict .review span{color:#925311}</style><article><span>${ownerCopy}　/　${singleName()?'独立点位':'场地 '+site+'　V'+cfg.rev}　${list.some(j=>j.x?.sim)?'含模拟图 · 不可作为验收凭证':''}</span><h1>${E(title)}</h1><h3>${stats.map(v=>v.join(' ')).join('　')}</h3><p>左为提交时参考，右为打卡图。自动判断仅供初筛，请人工核实。</p>${rows}</article>`),'text/html')}
});
$('#popup').addEventListener('close',()=>{$('#popup').replaceChildren();pendingShot=null});
window.addEventListener('storage',e=>{if(!taskMobile&&[fieldKey(),singleKey(),singleKey()+'.ref'].includes(e.key)&&step===28&&!$('#popup').open)draw()});
loadSite();draw();

