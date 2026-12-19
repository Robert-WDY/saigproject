'use strict';
function workspaceHeading(){
 const [area,label]=({26:['空间规划','布置点位'],27:['财务复核','报价核算'],28:['现场协作','施工验收'],29:['印前制作','批量出稿']})[step];
 document.title=label+' · '+cfg.title;
 $('.privacy').textContent=step===28?'仅限项目内部验收使用':step===29?'设计稿本地处理':step===27?'报价单本地核算':'本机项目 · 自动保存参数';
 $('#top').innerHTML=`<div class="projectHead"><div><small>${area}　 /　 场地 ${site}　·　V${cfg.rev}</small><span class="mobilePolicy">${E($('.privacy').textContent)}</span><h1>${E(cfg.title)} <span>${label}</span></h1></div><div class="ops">${step===26?btn('场地与需求','jump','sm','data-target="conditions"')+btn('单价与预算','jump','sm','data-target="rates"')+btn('导出方案与清单','bundle','main'):step===27?btn('报价明细','jump','sm','data-target="priceGrid"')+btn('核查记录','traceCsv')+btn('导出修订 Excel','revisedBook','main'):step===28?btn('导出进度页','reportAB','main'):btn('下载尺寸表','artCsv')+btn('批量导出设计与 PDF','artZip','main')}</div></div>`;
}
function workNav(){
 $('nav').insertAdjacentHTML('beforeend',`<div class="railLinks"><a href="core.html">客户原单复核</a><a href="roadshow.html">点位与图稿</a><a href="bleed.html">PDF 加出血</a><a href="../?desk=1">项目管理后台 ↗</a>${btn('恢复本场示例','reset','sm')}</div>`);
}
handlers.jump=d=>document.getElementById(d.target)?.scrollIntoView({block:'center'});
function moneyPanel(){
 const {t,rate,alerts,waiting,totalsValid}=reconcile(),n=alerts.filter(v=>v.auto).length;
 const box=$('#auditPanel');
 if(!box)return;
 box.innerHTML=`<div class="billTotal"><div><small>${waiting.length||!totalsValid?'已定价部分 · 不可定稿':'按核对依据计算 · 含税'}</small><h2>¥${cash(t.gross)}</h2><b>${t.cap}</b></div><div><p>未税合计　¥${cash(t.net)}</p><p>税额 (${rate}%)　¥${cash(t.vat)}</p></div>
 <div class="auditButtons">${btn('可复算 '+n,'auditJump','','data-type="auto"')+btn('人工确认 '+(alerts.length-n),'auditJump','','data-type="manual"')}</div></div>
 ${auditMath()}<div class="bar"><p>${waiting.length?'待询价 · '+waiting.map(E).join('、'):alerts.length?'已发现 '+alerts.length+' 处差异。对照原值和建议值后再修改。':'当前副本与核对依据一致。'}  ${auditTrail.length?'已记录 '+auditTrail.length+' 次修订。':''}</p><div class="ops">${btn('逐条查看','jump','sm','data-target="errors"')+btn('修复计算项','fixAll','main',n?'':'disabled')}</div></div>`
}
handlers.auditJump=d=>{
 const el=$(d.type==='auto'?'#errors .auto':'#errors .issue:not(.auto)');
 if(!el)return toast('这类差异已清零');
 el.scrollIntoView({block:'center'});el.animate([{outline:'3px solid #ed9630'},{outline:'3px solid transparent'}],1800)
};
function addFieldFilters(){
 const wrap=$('.files:has(.point)');if(!wrap)return;
 const filters=['全部','异常','待复核','缺项','已完成'],filter=files.filter||'全部';
 wrap.insertAdjacentHTML('beforebegin','<div class="ops filterRow">'+filters.map(f=>btn(f,'setFilter',f===filter?'active':'','data-filter="'+f+'"')).join('')+'</div>');
 let some=false;
 for(const {r,state} of progressAB().list){
  const card=$('#check'+r.id);card.dataset.state=state;
  card.hidden=filter!=='全部'&&state!==filter;
  if(!card.hidden)some=true
 }
 if(!some)wrap.insertAdjacentHTML('afterbegin','<p>当前没有这类点位。</p>')
}
handlers.setFilter=d=>{files.filter=d.filter;fieldPage()};
function jobBar(){
 const jobs=catalog(),bad=jobs.filter(m=>!checkArt(m).ok);
 return `<section class="card batch"><div class="bar"><div><h2>${jobs.length} 款印件　·　${bad.length?bad.length+' 款需处理':'尺寸预检通过'}</h2><p>${E(files.sheet||'沿用场地点位尺寸')}　·　${jobs.filter(m=>artFiles[m.id]).length} 款位图</p></div>
 <div class="ops"><label class="btn">导入尺寸表<input id="sizeSheet" hidden type="file" accept=".xlsx,.csv"></label><label class="btn main">批量选稿<input id="artSet" multiple hidden type="file" accept=".jpg,.jpeg,.png,.svg"></label>${files.sheet?btn('恢复项目尺寸','clearSheet','sm'):''}</div></div>
 ${orderChanges(jobs)}${isA()?'<small>项目基准含 M01–M06。M07–M10 为独立附加印件，未计入项目报价，生产前请确认范围。</small>':''}<details><summary>编号和尺寸表规则</summary>下载尺寸表后可修改净宽高、件数及出血，保留当前编号和材质。文件名以物料编号开头。支持 JPG、PNG 与本项目原始矢量稿。双面替换使用同一张位图。更改净尺寸须换入对应位图；此处仅调整印刷订单，不反写场地报价。</details>
 <div role="status" id="batchNote">${E(files.batchNote||'')}</div></section>`
}
function bindJobs(){
 const sheet=$('#sizeSheet'),set=$('#artSet');
 sheet.onchange=async()=>{
  if(!sheet.files.length)return;
  try{
   const file=sheet.files[0];if(file.size>3000000)throw Error('尺寸表过大');
   const wb=/\.csv$/i.test(file.name)?null:XLSX.read(await file.arrayBuffer(),{type:'array',sheetRows:100});
   const [heads,...data]=wb?XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,raw:true}):csvMatrix(await file.text());
   const src=catalog(true),index={},allowed=src.map(m=>m.id);
   for(const row of data){
    if(!row.some(v=>String(v??'').trim()))continue;
    const get=k=>String(row[heads.indexOf(k)]??'').trim();
    const id=get('物料编号'),m=src.find(x=>x.id===id);
    if(!m||index[id])throw Error('未知或重复编号 '+id);
    if(['材料','工艺','最低DPI','页数','点位'].some((k,i)=>get(k)&&get(k)!==String([m.material,m.finish,m.dpi,m.sides,m.p][i])))throw Error(id+' 材料、点位或印厂规则不一致，请核对');
    const int=(k,min,max)=>{const v=get(k);if(!/^\d+$/.test(v)||+v<min||+v>max)throw Error(id+' 的 '+k+' 超出范围');return +v};
    const w=int('净宽mm',30,15000),h=int('净高mm',30,15000),b=int('单边出血mm',1,100),q=int('数量',1,5000);
    if(b>=Math.min(w,h)/2||id==='M05'&&h<=100)throw Error(id+' 留边不合理');
    index[id]={w,h,b,q,resized:w!==m.w||h!==m.h}
   }
   if(allowed.some(id=>!index[id]))throw Error('尺寸表缺少 '+allowed.filter(id=>!index[id]).join('、'));
   if(!sheet.isConnected)return;
   files.order=index;files.sheet=file.name;files.batchNote='已匹配 '+allowed.length+' 个编号，按新尺寸复检。';printPage()
  }catch(e){$('#batchNote').textContent=e.message}finally{sheet.value=''}
 };
 set.onchange=async()=>{
  if(!set.files.length)return;
  try{
   const next={},seen=new Set(),list=catalog();
   if([...set.files].reduce((s,f)=>s+f.size,0)>120000000)throw Error('请将图稿分成 120 MB 以内的批次');
   for(const f of set.files){
    const id=f.name.toUpperCase().match(/^M\d+(?!\d)/)?.[0],m=list.find(v=>v.id===id);
    if(!m||seen.has(id))throw Error('未知或重复编号 · '+f.name);
    seen.add(id);
    if(/\.svg$/i.test(f.name)){
     if(m.resized||(await f.text())!==svgArt(m,false,true))throw Error(id+' 非本项目原始矢量稿，请改用 JPG 或 PNG');
     next[id]=null
    }else{
     const url=await imageURL(f),im=await bitmap(url);
     next[id]={url,width:im.naturalWidth,height:im.naturalHeight}
    }
   }
   if(!set.isConnected)return;
   for(const [id,v] of Object.entries(next))if(v)artFiles[id]=v;else delete artFiles[id];
   files.batchNote='已按编号匹配 '+seen.size+' 份设计稿。';currentArt=Math.max(0,list.findIndex(m=>!checkArt(m).ok));printPage()
  }catch(e){$('#batchNote').textContent=e.message+'，本批未替换。'}finally{set.value=''}
 }
}
handlers.clearSheet=()=>{delete files.order;delete files.sheet;delete files.batchNote;printPage()};

function placementCheck(){
 const {slots,blocked,changes}=layoutAB(),r=rows()[0],t=calc(),left=fen(cfg.budget)-t.gross;
 return `<section id="placementCheck" class="card proof"><h2>落位与预算核对</h2><p>${E(cfg.title)}　·　${slots.length} 处落位　·　${blocked.length?'有 '+blocked.length+' 处受阻，调整后再交付':'已检查门洞、通道和禁放区'}</p>
 ${stats([['可用墙面 / 净高',cfg.wall+' / '+cfg.ceiling+' m'],['主背景宽 × 高',r.w+' × '+r.h+' m'],['含税合计','¥'+cash(t.gross)],[left<0?'超出预算':'剩余预算','¥'+cash(left<0?-left:left)]])}
 <p><b>P01　${E(r.name)}</b>　${r.measure} ㎡ × ¥${r.price} ＝ ¥${cash(r.sub)}（未税）</p>
 <p>安装预留 ${Math.round((cfg.ceiling-r.h)*1000)} mm　·　${changes.length?'已调整 '+changes.length+' 处位置':'按当前平面图落位'}。施工前须复尺核对消防及结构条件。</p></section>`
}
function mathGrid(){
 const {all,t,rate,waiting,totalsValid}=reconcile();
 const a=all.map(r=>[r.id,r.name,r.area?r.w+' × '+r.h+' × '+r.q:r.q+' '+r.unit,r.measure+' '+r.unit,r.sub==null?'待询价':String(r.price),r.sub==null?'未计入':cash(r.sub)]);
 const note=waiting.length||!totalsValid?'仅已定价部分，待确认':'依据点位和价表';
 return [['编号','名称','规格 × 件数','计价量','单价 / 元','未税小计 / 元'],...a,['合计',note,'逐行取至分后汇总','','',cash(t.net)],['税额',rate+'%',cash(t.net)+' × '+rate+'%','','',cash(t.vat)],['含税',t.cap,cash(t.net)+' + '+cash(t.vat),'','',cash(t.gross)]]
}
function auditMath(){
 const [head,...rows]=mathGrid();
 return `<details id="mathProof" class="proof"><summary>查看计价依据与税额计算</summary><p>按点位与价表复算，供核对原单。金额逐行四舍五入至分，税额按整单计算。</p>${table(head,rows.map(row=>row.map(E)))}</details>`
}
function fieldDispatch(){
 const {list}=progressAB(),todo=list.filter(v=>v.state!=='已完成');
 if(!list.some(v=>v.x))return '';
 return `<details class="card proof" id="dispatch"><summary>待办清单　${todo.length} 组　·　不含照片</summary>
 ${todo.map(({r,state,why})=>`<div class="taskRow"><button data-do="findPoint" data-id="${r.id}">${r.id}　${E(r.name)}</button><span>${state}　·　${E(r.where)}　·　${E(why)}</span></div>`).join('')||'全部点位已完成'}
 <div class="ops">${btn('下载待办表','dispatchCsv','main')}<small>仅供项目内部协调，含位置、数量、异常原因和复查要求。</small></div></details>`
}
handlers.findPoint=d=>{files.filter='全部';fieldPage();$('#check'+d.id)?.scrollIntoView({block:'center'})};
handlers.dispatchCsv=()=>save(site+'-内部施工待办.csv',csv([['点位','名称','位置','规格','数量','进度','说明','下一步'],...progressAB().list.filter(v=>v.state!=='已完成').map(({r,state,why})=>[r.id,r.name,r.where,spec(r),r.q,state,why,state==='缺项'?'核实是否安装并拍全景':'对照定稿复核，必要时整改重拍'])]),'text/csv;charset=utf-8');
function orderChanges(jobs){
 const base=catalog(true);
 const diff=jobs.flatMap((m,i)=>{
  const src=base[i],s=v=>v.w+' × '+v.h+' mm / '+v.q+' 件 / 出血 '+v.b+' mm';
  return s(src)===s(m)?[]:[m.id+'　项目 '+s(src)+' → 印单 '+s(m)]
 });
 return diff.length?'<p class="note rejected">印单有 '+diff.length+' 处与项目不同，报价与施工仍按原规格。下单前请复核。<br>'+diff.map(E).join('<br>')+'</p>':''
}
