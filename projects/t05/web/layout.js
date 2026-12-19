"use strict";
let activePoint="",briefDraft=null,previewJob=null,layoutAction="move",drag=null,suppressPointClick=0;
const mm=(name,k,num,lo=0,hi=60000,more="")=>field(name,k,num,`required min="${lo}" max="${hi}" step="1" ${more}`,"number");
const uploadBox=(title,id,accept,selected=false)=>`<div class="input"><span>${esc(title)}</span><input type="file" id="${id}" accept="${accept}">${selected?`<label class="check"><input type="checkbox" name="remove-${id}">移除现有文件</label>`:""}</div>`;
const imgFormats="image/png,image/jpeg,image/webp";
function briefForm(isNew=false,enquiry=null){
 const i=isNew?{title:"",client:"",day:"",time:"",venue:"",mode:"market",count:"",width:"",depth:"",aisle:2000,budget:"",color:"#a0452e",sessions:1,notes:"",zones:[]} :copy(S.job.info);
 if(enquiry){
  const b=enquiry.body;
  Object.assign(i,b);
  for(const k of ["width","depth","aisle"])i[k]=b[k]?Math.round(+b[k]*1000):""
 }
 briefDraft={isNew,i,enquiry:enquiry?{id:enquiry.id,rev:enquiry.rev}:null};
 modal(isNew?(enquiry?"继续补充询价":"新建活动"):"编辑活动需求",`<form id="briefForm" class="stack">
  ${isNew&&!enquiry?newCases()+entryShortcuts()+(location.protocol==='file:'?'':'<p><a href="review/roadshow.html" target="_blank" rel="noopener">已有布置方案？导入 PDF 或多点位项目底稿 ↗</a></p>'):""}
  <div class="brief">
  ${area("客户发来的需求", "notes",i.notes,"例如，12月26日办《沿江手作市集》，场地 20 × 14 米，12 个摊位，含税预算 7200 元，通道 2.4 米。",3,'maxlength="800"')}
  <div class="rowbetween wrap mt8"><small>客户原话仅内部可见</small><div class="actions">${btn("生成追问","askClient","file","small light")}${btn("提取需求","parse","wand","small")}</div></div>
  <div id="parseResult"></div></div>
  <div class="formgrid">
  ${field("主要来宾","audience",i.audience||"",'list="visitorList" maxlength="24" placeholder="选择来宾或直接输入"')}
  ${field("希望来宾做什么","goal",i.goal||"",'list="targetList" maxlength="40" placeholder="选择到场目标或直接输入"')}
  </div>${visitOptions()}<small>来宾和目标用于生成客户提案。尚未问清时可留空。${isNew?"资料不齐可暂存，场次、主通道和颜色为可改建议值。":""}</small>
  <div class="formgrid three">
  ${field("活动名称","title",i.title,'required maxlength="32" placeholder="客户提案标题"',"text","mobile-span")}
  ${field("客户（内部）","client",i.client,'maxlength="40"')}
  ${field("场地","venue",i.venue,'maxlength="56" placeholder="场地与厅号"')}
  ${field("日期","day",i.day,"","date")}
  ${field("开场时间","time",i.time,"","time")}
  ${field("含税预算（元）","budget",i.budget,'min="0" step=".01" placeholder="不限可留空"',"number")}
  ${select("布置类型","mode",i.mode,{market:"市集 / 展售",forum:"发布会 / 会议"})}
  ${mm("摊位数 / 座席数","count",i.count,1,240)}
  ${mm("场次","sessions",i.sessions,1,100)}
  ${field("净宽（米）","width",i.width?i.width/1000:"",'required min="8" max="60" step=".001" placeholder="左右距离"',"number")}
  ${field("进深（米）","depth",i.depth?i.depth/1000:"",'required min="8" max="60" step=".001" placeholder="前后距离"',"number")}
  ${field("主通道（米）","aisle",i.aisle?i.aisle/1000:"",'required min="1" max="6" step=".001"',"number")}
  </div>
  <div class="formgrid three">${field("主色调","color",i.color,"","color")}
  ${uploadBox("场地照片","venuePhoto",imgFormats,i.photo)}
  ${uploadBox("净区平面图","venuePlan",imgFormats,i.plan)}</div>
  <small>照片仅内部参考。底图请裁至矩形净区，入口朝下，上传后可框选禁摆区。尺寸按实测填写，未传底图时按尺寸绘制。</small>
  ${!isNew&&i.zones.length?`<label class="check"><input name="removeZones" type="checkbox">清除原有 ${i.zones.length} 处禁摆区，按新场地重画</label>`:""}
  ${isNew?`<div class="stack">${select("物料价格表","priceSource",i.priceSource||"default",Object.fromEntries([["default","按示例价格试算"],...names().filter(p=>!["site","press"].includes(p.mode)).map(p=>[p.id,"沿用 "+p.title+" · "+(p.day||"日期未定")+(p.demo?"（示例）":"")])]))}
 <small>沿用本机项目只复制同类物料的名称、材质、单价和税率口径。运输、搭撤和复用条件请逐项重核。开工前请换成实际约定价。</small></div>`:box("改场地或规模会试排新点位。修改前后金额和点位差异将先供你核对。")}
  </form>`,btn("取消","close")+(isNew?btn("暂存询价","saveEnquiry","tray"):"")+btn(isNew?"生成布置方案":"预览调整","briefNext","arrow","primary"),"mid")
}
async function parseText(){
 const form=$("#briefForm"),{facts:values,questions}=await post("parse",{text:form.elements.notes.value,current:briefDraft.i.count||null,detail:true});
 const labels={title:"名称",venue:"场地",goal:"活动目标",audience:"来宾",width:"净宽",depth:"进深",client:"客户",mode:"类型",budget:"预算",count:"数量",day:"日期",time:"时间",sessions:"场次",aisle:"通道"};
 for(const [k,v] of Object.entries(values))if(form.elements[k])form.elements[k].value=["width","depth","aisle"].includes(k)?v/1000:v;
 $("#parseResult").innerHTML=`<div class="mt12">${box(Object.keys(values).length?"已填入"+Object.keys(values).map(k=>labels[k]).join("、")+"。请核实日期、数量和单位，其余条件保留在原话里。":"没找到明确的尺寸或数量，请手动填写下方信息。",Object.keys(values).length?"good":"warn")}${questions.map(q=>box(q+" 原有已填值未变。","warn")).join("")}</div>`
}
function applyPreview(res,reason,backAction){
 previewJob={job:res.job,reason,backAction,view:res,id:S.id,rev:S.rev};
 const d=res.delta;
 const before=S.bill.gross,after=res.bill.gross;
 const details=(isPress()?`<p class="mb">核对本批 ${res.job.batches.length} 款的规格、份数及交付处。确认后才会更新生产包。</p>`:`<div class="previewSummary"><div><small>当前报价</small><h2>${money(before)}</h2></div>${icon("arrow",21)}<div><small>调整后含税</small><h2>${money(after)}</h2></div>
 <div><small>费用变化</small><h2 class="${Number(d.diff)>0?"accent":"green"}">${Number(d.diff)>0?"+":""}${money(d.diff)}</h2></div></div>`)+`${res.warnings.map(m=>box(m,"warn")).join("")}${res.detached?.length?box("场地或稿件变化，旧现场对照图将停用。请按新版补充 "+res.detached.join("、"),"warn"):""}${quoteChanges(res)}${res.options?.length?previewOptions(res):""}
 ${isPress()?printBatchPreview(res.job):`<div class="previewMap">${drawMap(res.job,{uid:"preview",base:res.job.info.plan?asset(res.job.info.plan,"plan"):""})}</div>`}
 ${deltaInfo(d)}${(res.reminders||[]).map(s=>box(s)).join("")}${res.job.info.statement?box("这份客户提案用了自定义文案，改版后请核对描述与实际点位。","warn"):""}<small>以上与当前草稿比较。${S.version?"保存后仍使用 V"+S.version+"，确认改版才会更新施工单。":"保存草稿后仍可继续修改。"}</small>`;
 modal("调整前后对照",details,btn(backAction==="returnProposal"?"返回原试算":"返回修改",backAction)+btn("保存草稿","commitPreview","check","primary"),"mid")
}
async function nextBrief(){
 const {i,isNew}=briefDraft, f=formValues("#briefForm");
 const info={...i,title:f.title,goal:f.goal,audience:f.audience,venue:f.venue,notes:f.notes,client:f.client,day:f.day,time:f.time,
  color:f.color,mode:f.mode,count:+f.count,sessions:+f.sessions,width:Math.round(f.width*1000),depth:Math.round(f.depth*1000),
  aisle:Math.round(f.aisle*1000),budget:f.budget||"0",zones:f.removeZones?[]:i.zones};
 const uploads={};
 for(const [id,purpose] of [["venuePlan","plan"],["venuePhoto","photo"]]){
  const file=$("#"+id).files[0];if(f["remove-"+id])info[purpose]="";
  if(file){const content=await readFile(file);if(isNew)uploads[purpose]=content;else info[purpose]=(await post("upload",{purpose,file:content})).key}
 }
 if(isNew){
  const src=names().find(p=>p.id===f.priceSource);
  const r=await request("/api/create",{info,uploads,enquiry:briefDraft.enquiry,remove:[f["remove-venuePhoto"]?"photo":"",f["remove-venuePlan"]?"plan":""],rateSource:src?{id:src.id,rev:src.rev}:null});
  await loadState(r.id,"layout",true);
  toast("已生成初稿。请核对点位和价格，按现场情况调整。")
 }else{
  if(info.photo!==i.photo||info.width!==i.width||info.depth!==i.depth)info.calibrate=[];
  const res=await post("check",{info});
  briefDraft.i=info;
  applyPreview(res,"更新客户需求与布置","briefBack")
 }
}
function mapView(){
 const j=S.job;
 const active=j.points.find(p=>p.id===activePoint)||j.points[0];activePoint=active.id;
 return `${editTools()}<div class="mapTop"><div class="segment">
 <button data-action="mode" data-mode="move" class="${layoutAction==='move'?'on':''}">${icon("move",15)}移动点位</button>
 <button data-action="mode" data-mode="zone" class="${layoutAction==='zone'?'on':''}">${icon("square",15)}框选禁摆区</button></div>
 <div class="actions gap6">${btn("添加点位","addPoint","plus","small")}${tool("重新排布","autoArrange","refresh")}</div></div>
 <div id="floor" class="${layoutAction}">${drawMap(j,{active:active.id,uid:"edit",base:j.info.plan?asset(j.info.plan,"plan"):"",click:"pointSelect"})}</div>
 <div class="mapBottom"><span>${layoutAction==="zone"?"在图上拖出柱位或设备区，松手试排。":"点选或拖动点位，左上角为原点，每格 1 米。"}</span>
 <button class="goto" data-action="zones">禁摆区 ${j.info.zones.length}${icon("right",15)}</button></div>`
}
function layoutPage(){
 const {job:j}=S,i=j.info;
 const changed=inReview()?box("修改仅保存在草稿。现场仍使用 V"+S.version+"。","warn"):"";
 $("#content").innerHTML=head("布置点位",`<span>${esc(i.venue||"场地未定")}</span><span>${summarySpec(i)}</span><span>${j.points.length} 个点位</span>`,
 btn("编辑需求","brief","edit")+(i.photo?btn("照片定位","calibrate","camera"):"")+btn("效果预览","scenePreview","image","dark"),versionBadge())+changed+
 `<div class="workspace"><section class="card mapCard">${mapView()}</section><section class="card pad inspector" id="inspector"></section></div>
 <section class="card listCard"><div class="cardhead"><div><h2>点位清单</h2><p>定位按左距和上距，尺寸为宽 × 深 × 高，单位 mm。</p></div><div class="actions">${btn("分配小组","assign","people","small")}${pageBtn("cost","查看物料报价","receipt","small")}</div></div>
 <div class="tablebox"><table><thead><tr>${["编号","名称","小组","左距 / 上距","占地与高度","印刷画面","安装备注",""].map(h=>`<th>${h}</th>`).join("")}</tr></thead><tbody>
 ${j.points.map(p=>`<tr class="clickrow" data-action="rowPoint" data-code="${p.id}"><td><b class="mono">${p.id}</b></td><td>${esc(p.name)}</td><td>${esc(p.team)}</td><td>${p.x} / ${p.y}</td><td>${spec(p)}</td><td>${p.art?esc(p.id+"-P  "+p.art.text):"—"}</td><td><div class="shortText">${esc(p.note||"—")}</div></td><td>${icon("right",15)}</td></tr>`).join("")}
 </tbody></table></div></section>`;
 inspector();installDrag();refreshEdits()
}
function inspector(){
 const p=spot(activePoint),i=S.job.info;
 $("#inspector").innerHTML=`<div class="rowbetween"><h2>${p.id} · ${esc(p.name)}</h2>
 ${tool("移除点位","removePoint","trash",`data-code="${p.id}"`)}</div>
 <form id="pointForm" class="stack mt">
 <div class="formgrid">${field("点位名称","name",p.name,'required maxlength="24"')}${field("施工小组","team",p.team,'required maxlength="18"')}
 ${mm("左距 X（mm）","x",p.x)}${mm("上距 Y（mm）","y",p.y)}</div>
 <div class="formgrid three">${mm("宽 mm","w",p.w,30,12000)}${mm("深 mm","d",p.d,30,12000)}${mm("高 mm","h",p.h,30,12000)}</div>
 ${p.art?`<div class="linkItem"><div><b>${p.id}-P</b> <small>${p.art.w} × ${p.art.h} mm</small><p>${esc(p.art.text)} ${p.art.arrow?arrows[p.art.arrow]:""}</p></div>${btn("编辑画面","artEdit","edit","text small",`data-code="${p.id}"`)}</div>`:''}
 ${area("安装与验收要求","note",p.note,"师傅可见，例如贴在台面右前角",2,'maxlength="120"')}
 <details><summary>${p.ref?"已设置实景对照图":"上传现场对照图（可选）"}</summary><div class="mt8">${uploadBox("现场比对优先使用此图","customRef",imgFormats,p.ref)}</div></details>
 ${btn("保存点位","savePoint","check","primary wide")}</form>`
}
function installDrag(){
 const svg=$("#floor svg"),floor=$("#floor");
 const mmPos=e=>{const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());return [p.x,p.y].map(n=>Math.round(n/50)*50)};
 svg.addEventListener("pointerdown",e=>{
  const g=e.target.closest("g[data-point]");
  if(editState.busy||layoutAction==="move"&&!g||e.button!==0)return;
  const [x,y]=mmPos(e);
  drag={x,y,cx:e.clientX,cy:e.clientY,g,p:g?spot(g.dataset.point):null,pid:e.pointerId,moved:false};
  if(layoutAction==="zone"){
   const r=document.createElementNS("http://www.w3.org/2000/svg","rect");r.setAttribute("fill","#d56c4777");svg.appendChild(r);drag.r=r
  }
  if(layoutAction==="zone")svg.setPointerCapture(e.pointerId)
 });
 svg.addEventListener("pointermove",e=>{
  if(!drag||drag.pid!==e.pointerId||!e.buttons)return;
  if(!drag.moved&&Math.hypot(e.clientX-drag.cx,e.clientY-drag.cy)<5)return;
  if(!drag.moved)svg.setPointerCapture(e.pointerId);
  drag.moved=true;
  const [x,y]=mmPos(e);const j=S.job;
  if(drag.r){
   const zone={x:Math.min(x,drag.x),y:Math.min(y,drag.y),w:Math.abs(x-drag.x),d:Math.abs(y-drag.y)};
   for(const [k,attr] of [["x","x"],["y","y"],["w","width"],["d","height"]])drag.r.setAttribute(attr,zone[k]);
   drag.zone=zone;
  }else{
   drag.nx=Math.max(0,Math.min(j.info.width-drag.p.w,drag.p.x+x-drag.x));
   drag.ny=Math.max(0,Math.min(j.info.depth-drag.p.d,drag.p.y+y-drag.y));
   drag.g.setAttribute("transform",`translate(${drag.nx} ${drag.ny})`)
  }
 });
 svg.addEventListener("pointercancel",()=>{if(drag){drag=null;layoutPage()}});
 svg.addEventListener("pointerup",async e=>{
  const d=drag;if(!d||d.pid!==e.pointerId)return;drag=null;
  if(!d.moved){d.r?.remove();return}
  suppressPointClick=Date.now()+250;
  try{
   if(d.r){await zonePreview([...S.job.info.zones,d.zone]);d.r.remove()}
   else{
    const j=copy(S.job),p=j.points.find(p=>p.id===d.p.id);
    p.x=d.nx;p.y=d.ny;activePoint=p.id;
    await saveJob(j,`移动 ${p.id} 至 ${p.x} / ${p.y} mm`)
   }
  }catch(err){fail(err);layoutPage()}
 })
}
async function zonePreview(zones){
 const res=await post("check",{info:{...S.job.info,zones},force:true});
 applyPreview(res,"按新禁摆区重新排布","zones")
}
function zoneDialog(){
 modal("禁摆区与柱位",`<div class="stack"><p class="muted">按场地左上角量起，输入毫米。也可以在点位图上直接框选。</p>
 ${S.job.info.zones.map((z,n)=>`<div class="rowbetween"><span>禁 ${n+1}　左 ${z.x}　上 ${z.y}　${z.w} × ${z.d}</span>${btn("移除","delZone","trash","small",`data-n="${n}"`)}</div>`).join("")}
 <form class="formgrid" id="zoneForm">${mm("左距","x",0)}${mm("上距","y",0)}${mm("宽","w",800,50)}${mm("深","d",800,50)}</form></div>`,btn("关闭","close")+btn("添加并试排","addZone","plus","primary"))
}
function selectSpot(code){
 if(Date.now()<suppressPointClick||layoutAction==="zone")return;
 activePoint=code;layoutPage();
 if(innerWidth<950)$("#inspector").scrollIntoView({block:"start"})
}
Object.assign(actions,{
 new:()=>briefForm(true),brief:()=>briefForm(),briefNext:nextBrief,parse:parseText,
 briefBack:()=>{const i=S.job.info;S.job.info=briefDraft.i;briefForm();S.job.info=i},
 commitPreview:async()=>{const {job,reason}=previewJob;await saveJob(job,reason,isPress()?"印单草稿已更新，请核对校样和份数。":"草稿已更新，报价与印件已同步。")},
 scenePreview:()=>{hero="scene";actions.enlarge()},
 pointSelect:d=>selectSpot(d.code),rowPoint:d=>{layoutAction="move";selectSpot(d.code);if(innerWidth>=950)scrollTo(0,0)},
 mode:d=>{layoutAction=d.mode;layoutPage()},
 savePoint:async()=>{
  const j=copy(S.job),r=formValues("#pointForm"),p=j.points.find(p=>p.id===activePoint);
  for(const k of ["x","y","w","h","d"])p[k]=+r[k];
  for(const k of ["name","team","note"])p[k]=r[k];
  if(["wall","sign","board"].includes(p.kind)){p.art.w=p.w;p.art.h=p.h}
  if(r["remove-customRef"])p.ref="";
  const file=$("#customRef").files[0];if(file)p.ref=(await post("upload",{purpose:"ref",file:await readFile(file)})).key;
  await saveJob(j,p.id+" 点位调整","已保存点位并重算相关物料")
 },
 autoArrange:async()=>applyPreview(await post("check",{info:S.job.info,force:true}),"重新排布点位","close"),
 zones:zoneDialog,addZone:async()=>{const f=formValues("#zoneForm");await zonePreview([...S.job.info.zones,f])},
 delZone:d=>zonePreview(S.job.info.zones.filter((z,n)=>n!==+d.n)),
 addPoint:()=>modal("添加点位",`<div class="stack">${select("选择物料类型","kind","sign",Object.fromEntries(Object.entries(S.kindLabels).filter(([k])=>!["chair","booth"].includes(k)||k===(S.job.info.mode==="market"?"booth":"chair"))))}<p class="muted">自动寻找空位并按价表计入报价。添加摊位或座椅时也会调整活动规模。</p></div>`,btn("取消","close")+btn("添加到平面图","insertPoint","plus","primary")),
 insertPoint:async()=>{
  const j=copy(S.job),p=await post("add",{kind:$("#modal select").value});
  j.points.push(p);if(["chair","booth"].includes(p.kind))j.info.count++;
  activePoint=p.id;layoutAction="move";await saveJob(j,"新增 "+p.id)
 },
 removePoint:async d=>{
  const j=copy(S.job),p=spot(d.code);
  j.points=j.points.filter(q=>q.id!==d.code);if(["chair","booth"].includes(p.kind))j.info.count--;
  applyPreview(await post("check",{job:j}),"移除 "+p.id+" 和关联物料","close")
 },
 assign:()=>modal("批量分配施工小组",`<form class="stack" id="assignForm">${select("点位类型","kind","*",{"*":"全部点位",...Object.fromEntries([...new Set(S.job.points.map(p=>p.kind))].map(k=>[k,S.kindLabels[k]]))})}${field("小组名","team","","required maxlength=18")}</form>`,btn("取消","close")+btn("保存分配","saveTeam","check","primary")),
 saveTeam:async()=>{const f=formValues("#assignForm"),j=copy(S.job);j.points.filter(p=>p.kind===f.kind||f.kind==="*").forEach(p=>p.team=f.team);await saveJob(j,"分派给 "+f.team)}
});

actions.askClient=async()=>{
 const f=$("#briefForm"),val=k=>f.elements[k].value.trim(),known=val("notes")?await post("parse",{text:val("notes"),current:briefDraft.i.count||null}):{};
 function v(key){return val(key)||known[key]}
 const ask=[];
 if(!v("audience")||!v("goal"))ask.push(!v("audience")&&!v("goal")?"主要邀请哪些人？希望来宾到场后做什么，最重要的一件事是什么？":!v("goal")?"希望来宾到场后做什么，最重要的一件事是什么？":"主要邀请哪些人？");
 const needs=[!v("title")?"活动名称":"",!v("day")?"具体日期":"",!v("time")?"开场时间":"",!/(进场|搭建).{0,6}\d+[点时:]|\d+[点时:].{0,6}(进场|搭建)/.test(val("notes"))?"可以进场搭建的时段":""].filter(Boolean);
 if(needs.length)ask.push("麻烦确认一下"+needs.join("、")+"。");
 if(!v("venue")||!v("width")||!v("depth"))ask.push((!v("venue")?"场地在哪个厅？":"")+(!v("width")||!v("depth")?"能否给一下可用区域的净宽和进深？":""));
 if(!v("count"))ask.push("大概有多少座席或摊位，需要分哪些区？");
 if(!Number(v("budget")))ask.push("这次含税总预算是多少？哪些费用需要包含在内？");
 const attachments=[(!briefDraft.i.photo||f.elements["remove-venuePhoto"]?.checked)&&!$("#venuePhoto").files.length?"从入口朝里拍的现场照":"",
 (!briefDraft.i.plan||f.elements["remove-venuePlan"]?.checked)&&!$("#venuePlan").files.length?"带尺寸的平面图":""].filter(Boolean);
 if(attachments.length)ask.push("麻烦补一下"+attachments.join("和")+"，标一下柱子、出入口和不能摆放的区域。");
 const intent=[v("goal"),val("notes")].join(" ");
 if(/拍照|合影|打卡|朋友圈/.test(intent))ask.push("预计多少人同时合影？有没有指定取景面，排队可以留在哪一侧？");
 if(/发布|后排|投影|大屏|音响/.test(intent))ask.push("最后一排需要看清哪些内容？屏幕、音响、供电和调试由谁负责？");
 if(/成交|选购|销售|试吃|用电/.test(intent))ask.push("哪些摊位需要用电、试吃或排队？收款、补货位置有哪些要求？");
 if(!/搭建|运费|运输|装卸|场租|自备|自供|自带/.test(val("notes")))ask.push("场地方会提供哪些设备或桌椅？运输、搭建和撤场需要一起报价吗？");
 if(!/标志|标识|logo|品牌|主视觉|主色|设计稿/i.test(val("notes")))ask.push("如果有主视觉、品牌标志或指定颜色，方便一并发来吗？");
 const result=`您好，${v("title")?"关于《"+v("title")+"》，":""}为了给您一份能直接核对的布置方案和报价，想再确认几件事。\n`+
 (ask.length?ask.map((s,n)=>(n+1)+". "+s).join("\n"):"烦请确认现有场地信息与物料范围是否有更新，尤其是进撤场时间和印刷定稿时间。");
 $("#parseResult").innerHTML=`<div class="stack mt12">${area("可编辑后复制，不会自动发送","followup",result,"",7)}
 <div class="rowbetween"><small id="copyState">按当前已填内容整理</small>${btn("复制给客户","copyQuery","file","small")}</div></div>`
};
actions.copyQuery=async()=>{
 const el=$('[name="followup"]');el.select();
 try{await navigator.clipboard.writeText(el.value);$("#copyState").textContent="已复制，发送前请核对。"}catch{$("#copyState").textContent="已选中，请手动复制。"}
};


let corners=[];
const cornerNames=["左上 · 背景侧左角","右上 · 背景侧右角","右下 · 入口侧右角","左下 · 入口侧左角"];
function projectToPhoto(corners) {
 const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]]=corners;
 const dx1=x1-x2,dx2=x3-x2,dx3=x0-x1+x2-x3;
 const dy1=y1-y2,dy2=y3-y2,dy3=y0-y1+y2-y3;
 const det=dx1*dy2-dx2*dy1;
 if(!det)throw Error("标点重合，请重新标记");
 const g=(dx3*dy2-dx2*dy3)/det,h=(dx1*dy3-dx3*dy1)/det;
 const a=x1-x0+g*x1,b=x3-x0+h*x3,d=y1-y0+g*y1,e=y3-y0+h*y3;
 return (u,v)=>[(u*a+v*b+x0)/(1+g*u+h*v),(u*d+v*e+y0)/(1+g*u+h*v)]
}
function overlayPhoto(){
 const base=$("#photoCal"),canvas=$("#projected"),img=$("#venueImage");
 if(!base||!img.naturalWidth)return;
 const w=1200,h=1200*img.naturalHeight/img.naturalWidth;
 canvas.setAttribute("viewBox",`0 0 ${w} ${h}`);
 const pixel=([x,y])=>[x*w/10000,y*h/10000];
 const label=([x,y],txt,bg="#142722",wide=43)=>`<g transform="translate(${x} ${y})"><rect x="${-wide/2}" y="-13" height="26" width="${wide}" rx="6" fill="${bg}"/><text text-anchor="middle" dominant-baseline="central" font-weight="700" font-size="15" fill="white">${esc(txt)}</text></g>`;
 let result=`<polyline points="${corners.map(p=>pixel(p).join(",")).join(" ")}" fill="none" stroke="#fff" stroke-width="3"/>`;
 const done=corners.length===4,info=S.job.info;
 if(done){
  for(let n=0;n<4;n++){
   const [a,b,c]=[corners[n],corners[(n+1)%4],corners[(n+2)%4]];
   if((b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0])<30000){
    corners.pop();overlayPhoto();throw Error("四角顺序或间距有误，不能重合或交叉。")
   }
  }
  const to=projectToPhoto(corners);
  const pt=(x,y)=>pixel(to(x/info.width,y/info.depth));
  function polygon(r,color,fill=.6){
   const {x,y,w,d}=r;
   const quad=[[x,y],[x+w,y],[x+w,y+d],[x,y+d]].map(p=>pt(...p).join(","));
   return `<polygon points="${quad.join(" ")}" stroke="#fff" stroke-width="1.6" fill="${color}" fill-opacity="${fill}"/>`
  }
  result=polygon({x:0,y:0,w:info.width,d:info.depth},"#16261d",.25);
  const start=info.mode==="forum"?3200:1400;
  result+=polygon({x:(info.width-info.aisle)/2,y:start,w:info.aisle,d:info.depth-start},"#8cdbb9",.35);
  for(const z of info.zones)result+=polygon(z,"#d0351e",.85);
  for(const p of S.job.points)result+=polygon(p,p.kind==="chair"?"#244472":"#ed8f37",.84);
  const labels=[];
  for(const p of S.job.points){
   const pos=pt(p.x+p.w/2,p.y+p.d/2);
   if(labels.every(q=>Math.abs(q[0]-pos[0])>45||Math.abs(q[1]-pos[1])>27)){
    result+=label(pos,p.id);labels.push(pos)
   }
  }
 }
 result+=corners.map((p,n)=>label(pixel(p),n+1,"#c4471c",27)).join("");
 canvas.innerHTML=result;
 $("#calText").textContent=done?"点位投影示意 · 只核对地面占位，密集处隐藏部分编号。":"依次点击净区四角。下一处是 "+cornerNames[corners.length];
 $("#modal [data-action=saveCal]").disabled=!done;
 $("#photoCal").classList.toggle("drawing",!done)
}
function calibrate(){
 const i=S.job.info;corners=copy(i.calibrate||[]);
 modal("对照照片定位",`<div class="stack">
 <p>按实测净区 ${summarySpec(i)} 标定地面四角，系统会把本版点位投到同一张照片上。若四角不可见，请改用平面图。照片不会写入客户提案。</p>
 <div class="rowbetween wrap"><b id="calText"></b><div class="actions">${btn("退一步","undoCal","undo","small")}${btn("重新标记","clearCal","refresh","small")}</div></div>
 <div id="photoCal"><img id="venueImage" alt="待标定的现场照片" draggable="false" src="${asset(i.photo,'photo')}"><svg id="projected"></svg></div>
 <small>标记顺序为背景侧左角、背景侧右角、入口侧右角、入口侧左角。仅作内部定位参考，实际施工以复尺为准。</small></div>`,
 btn("取消","close")+btn("保存定位","saveCal","check","primary","disabled"),"big");
 $("#venueImage").onload=overlayPhoto;overlayPhoto();
 $("#photoCal").onclick=e=>{
  if(corners.length===4)return;
  $(".modalError").innerHTML="";
  const r=$("#photoCal").getBoundingClientRect();
  corners.push([Math.round((e.clientX-r.left)*10000/r.width),Math.round((e.clientY-r.top)*10000/r.height)]);
  try{overlayPhoto()}catch(err){fail(err)}
 }
}
Object.assign(actions,{
 calibrate,undoCal:()=>{corners.pop();overlayPhoto()},clearCal:()=>{corners=[];overlayPhoto()},
 saveCal:async()=>{const job=copy(S.job);job.info.calibrate=copy(corners);await saveJob(job,"保存现场照片定位","已保存标定，调整点位后将重新投影。")}
});

