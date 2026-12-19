"use strict";
// Reuse the same release, photo and review trail for an existing work order.
const isSite=()=>S.job.info.mode==="site";
const pageAllowed=k=>isPress()?["home","print"].includes(k):isSite()?["home","field"].includes(k):true;
let siteSearch="",sitePending=null;
const siteCols={
 id:["点位","点位编号","编号","点位ID"],name:["说明","点位名","点位名称","名称","安装项目"],location:["安装位置","具体位置","位置","区域","所在位置"],
 team:["小组","施工组","班组","施工班组","施工小组","负责班组"],note:["安装备注","安装要求","验收要求","施工要求","安装说明"],
 expected:["核对文案","画面文字","核对文字"],version:["版本","执行版本"],
 x:["左距mm"],y:["上距mm"],w:["宽mm"],h:["高mm"],d:["深mm"]
};
const siteLabels={id:"编号",name:"点位名称",location:"安装位置",team:"班组",note:"安装要求",expected:"核对文案"};
const siteTrim=v=>String(v??"").trim().replace(/^'(?=[=+\-@])/,"");
function readSiteRows(data,sync){
 const headers=row=>row.map(v=>{const name=normalize(v).replace(/\s+/g,"");return Object.keys(siteCols).find(k=>siteCols[k].includes(name))});
 const header=data.findIndex((row,n)=>n<15&&headers(row).includes("id")&&headers(row).some(k=>k&&k!=="id"));
 if(header<0)throw Error("找不到表头，请检查点位编号列，或下载模板填入。");
 const names=headers(data[header]);
 const cols=names.filter(Boolean);
 if(cols.length!==new Set(cols).size)throw Error("表头重复，例如同时有点位和编号。每项请只留一列。");
 const need=sync?["id"]:["id","name","location","team"];
 if(need.some(k=>!cols.includes(k)))throw Error("表头缺少"+need.filter(k=>!cols.includes(k)).map(k=>siteLabels[k]).join("、"));
 if(sync&&!names.includes("team")&&!names.includes("note"))throw Error("同步需要班组或安装要求列。");
 const seen=new Set(),rows=[],errors=[];
 for(let i=header+1;i<data.length;i++){
  const raw=data[i];if(!raw.some(v=>siteTrim(v)))continue;
  const r={}; names.forEach((k,j)=>{if(k)r[k]=siteTrim(raw[j])});
  const code=r.id.toLowerCase(), line=`第 ${i+1} 行${r.id?" · "+r.id:""}`;
  if(need.some(k=>!r[k]))errors.push(line+" 缺少"+need.filter(k=>!r[k]).map(k=>siteLabels[k]).join("、"));
  else if(seen.has(code))errors.push(line+" 编号重复");
  else if(!/^[a-zA-Z0-9一-龥][a-zA-Z0-9一-龥_-]{0,23}$/.test(r.id)||r.id in Object.prototype||r.id==="prototype")errors.push(line+" 编号限 24 字内，可用中文、字母、数字、下划线和短横线");
  else if(!sync&&["x","y","w","h","d"].some(k=>r[k]))errors.push(line+" 含实测坐标或尺寸，需先转为安装位置与要求，避免漏发");
  else rows.push({r,line});
  seen.add(code)
 }
 if(errors.length)throw Error(errors.slice(0,4).join("。")+(errors.length>4?` 等 ${errors.length} 处`:"")+"，整表尚未导入。");
 if(!rows.length||rows.length>300)throw Error("一次可读取 1 至 300 个点位。");
 return {rows,unused:data[header].filter((v,n)=>!names[n]&&siteTrim(v)).map(siteTrim)}
}
function mergeAssignments(rows){
 const job=copy(S.job),points=new Map(job.points.map(p=>[p.id,p])),errors=[],lines=[];
 for(const {r,line} of rows){
  const p=points.get(r.id);
  if(!p){errors.push(line+" 在本单找不到，编号须完全一致");continue}
  if(r.version){
   const v=r.version.match(/V(\d+)\s*$/i);
   if(!v||+v[1]!==S.version){errors.push(line+" 版本与当前执行版不符");continue}
  }
  const match={name:p.name,location:p.location,expected:p.art?.text||p.expected};
  const mismatch=Object.keys(match).filter(k=>r[k]&&r[k]!==match[k]).map(k=>siteLabels[k]);
  for(const k of ["x","y","w","h","d"])if(r[k]&&Number(r[k])!==p[k])mismatch.push(siteCols[k][0]);
  if(mismatch.length){errors.push(line+" "+mismatch.join("、")+" 不一致，请核对原表");continue}
  const changes=[];
  for(const k of ["team","note"])if(r[k]&&p[k]!==r[k]){
   changes.push({label:siteLabels[k],before:p[k]||"未填",after:r[k]});p[k]=r[k]
  }
  if(changes.length)lines.push({code:p.id,changes})
 }
 if(errors.length)throw Error(errors.slice(0,4).join("。")+(errors.length>4?` 等 ${errors.length} 处`:"")+"，未修改任何点位。");
 if(!lines.length)throw Error("本表没有需要同步的变化。空白格保留原值，完成状态以现场记录为准。");
 return {job,lines}
}
function downloadSiteTemplate(){
 const csv="点位编号,点位名称,安装位置,施工班组,安装要求,核对文案\r\nE01,入口导视,东门内侧立柱旁,标识组,正面朝东门，箭头向左,签到处\r\n展区-02,合影背景板,二层中庭北墙,搭建组,左侧预留通道，检查接缝,\r\n";
 const link=Object.assign(document.createElement("a"),{download:"场记-点位表模板.csv",href:URL.createObjectURL(new Blob(["\ufeff",csv],{type:"text/csv;charset=utf-8"}))});
 document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),60000)
}
function siteInfoFields(i={}){
 return `<div class="formgrid">${field("施工单名称","title",i.title||"",'required maxlength="32" placeholder="东区冬季展 · 安装"')}
 ${field("场地","venue",i.venue||"",'required maxlength="56" placeholder="展览中心 B 馆"')}
 ${field("活动日期","day",i.day||"","","date")}${field("开场时间","time",i.time||"","","time")}</div>`
}
function siteIntake(sync=false){
 sitePending=null;
 modal(sync?"按编号同步分工":"从点位表开工",`<form class="stack" id="siteIn">
 ${sync?box("只更新本单草稿的班组和安装要求。空白沿用旧值，不会删点、改价或将表上的状态转为已验收。"):
 box("适合已有点位表、只负责施工的项目。按原编号和文字位置开工，不编造坐标、报价或印件。")+siteInfoFields()}
 <div class="rowbetween wrap"><b>${sync?"点位编号 + 班组或安装要求":"点位编号、点位名称、安装位置、施工班组"}</b>
 ${sync?S.version?btnExport("tasks","下载在用清单",S.version,"small"):"":btn("下载模板","siteTemplate","download","small")}</div>
 <label class="input"><span>点位表 · CSV 或单工作表 Excel</span><input type="file" id="workSheet" accept=".csv,.xls,.xlsx" required></label>
 <small>${sync?"有版本、名称、位置、文案或尺寸时一并核对。已交底后，变更须再次确认。":"可另填安装要求和核对文案。每个编号占一行。有前导零的编号请设为文本。建单后可以逐项附图。"}</small>
 <div id="siteParsed"></div></form>`,btn("取消","close")+btn("读取并预览","parseSite","arrow","primary",`data-sync="${+sync}"`),"mid")
}
function siteDelta(d){
 return `<div class="deltaGrid">${[["新增",d.added],["需复验",d.changed],["撤销",d.removed],["沿用",d.keep]].map(([k,v])=>`<div><span>${k}</span><h3>${v.length} 处</h3></div>`).join("")}</div>`+
 [["新增点位",d.added],["变更要求",d.changed],["撤销点位",d.removed]].filter(([,v])=>v.length).map(([k,v])=>`<p class="mt8">${k}　${esc(v.join("、"))}</p>`).join("")
}
function sitePreview(res,reason,lines=[]){
 sitePending={id:S.id,rev:S.rev,job:res.job,reason};
 const details=lines.length?diffList(lines,"逐项更改"):"";
 modal("核对施工变更",`<div class="stack">${siteDelta(res.delta)}${details.replace("<details ","<details open ")}
 ${res.detached?.length?box("旧对照图已解除关联，请重新核对 "+res.detached.join("、"),"warn"):""}
 ${box("以上与当前草稿比较。只换班组会保留打卡和验收，改变安装要求需要复验。已开工项目在确认新版本前，师傅仍看原执行版。")}
 </div>`,btn("取消","close")+btn("保存草稿","saveSite","check","primary"),"mid")
}
async function parseSite(d){
 const sync=d.sync==="1",info=formValues("#siteIn"),file=$("#workSheet").files[0];
 const el=$("#siteParsed"),target=S.id;
 const {data}=await readTable(file,{display:true});
 if(target!==S.id||!el.isConnected)return;
 const {rows,unused}=readSiteRows(data,sync);
 if(sync){
  const {job,lines}=mergeAssignments(rows);
  const res=await post("check",{job});
  if(el.isConnected)sitePreview(res,"按编号同步施工分工 · "+lines.length+" 处",lines);return
 }
 // Copy only task columns. Status, staff history, other sheet columns and the file itself stay out.
 const points=rows.map(({r})=>Object.fromEntries(Object.keys(siteLabels).map(k=>[k,r[k]||""])));
 sitePending={points,info,id:S.id};
 el.innerHTML=`<div class="stack">${box(`读取 ${points.length} 个点位 · ${new Set(points.map(p=>p.team)).size} 个班组。请核对下面将要派发的内容。`,"good")}
 ${unused.length?box("以下列不导入 · "+unused.join("、")):""}${siteList(points,false)}</div>`;
 $("#modal .mfoot").innerHTML=btn("取消","close")+btn("建立施工单","startSite","check","primary");
 $("#siteIn").oninput=()=>{sitePending=null;el.innerHTML="";$("#modal .mfoot").innerHTML=btn("取消","close")+btn("读取并预览","parseSite","arrow","primary",'data-sync="0"')};
 el.scrollIntoView({block:"nearest"})
}
function siteList(points,edit=true){
 if(!points.length)return '<div class="empty">没有对应的点位，请调整搜索词。</div>';
 return `<div class="siteList ${edit?"":"siteRead"}">${points.map(p=>{
  const state=!S.version||S.delta.added.includes(p.id)?pill("待派工","review"):S.delta.changed.includes(p.id)?pill("待复验","redo"):badge(S.tasks[p.id]?.status);
  return `<${edit?'button data-action="sitePoint" '+argsFor(p.id):'div'} class="siteLine">
   <span><b>${esc(p.id)}　${esc(p.name)}</b><small>${esc(p.team)} · ${esc(p.location)}</small></span>
   <span>${p.expected?`<strong>核对「${esc(p.expected)}」</strong>`:""}${esc(p.note||(!p.expected?"按实际位置核对":""))}</span>
   ${edit?`<span class="siteRef">${p.ref?`<img alt="参考图" src="${asset(p.ref,"ref")}" loading="lazy">`:"可附图"}</span>${state}${icon("right",15)}`:""}</${edit?"button":"div"}>`
 }).join("")}</div>`
}
const showSiteLines=()=>siteList(S.job.points.filter(p=>Object.keys(siteLabels).some(k=>p[k].toLowerCase().includes(siteSearch.toLowerCase()))));
function siteOrderPage(){
 const i=S.job.info,pts=S.job.points,teams=new Set(pts.map(p=>p.team).filter(t=>t&&t!=="待分工")).size,done=countTasks(liveJob().points,S.tasks).approved;
 $("#content").innerHTML=head(i.title,`<span>${esc(i.venue)}</span><span>${esc(i.day||"日期待定")} ${esc(i.time)}</span><span>${teams?teams+" 个班组":"班组待分配"}</span>`,
 btn("施工资料","siteInfo","edit")+btn("同步分工","syncSite","upload")+(S.pending?btn(S.job.schedule?.archive?"开始资料复核":"确认施工单","publish","check","primary"):pageBtn("field","进入现场验收","clipboard","primary")),versionBadge())+schedulePanel()+
 `<section class="card pad mb"><div class="rowbetween wrap"><div><h2>${S.job.schedule?.archive?"历史资料 · 仅核对原表与证据":S.version?`V${S.version} 现场已验收 ${done} / ${liveJob().points.length} 处`:"先核对点位与安装要求"}</h2>
 <p class="muted mt8">${S.job.schedule?.archive?"一项可包含多件物料。已收照片不代表每件均已核验。":S.pending?(S.version?"草稿尚未派发，施工仍按原版本。":"按原编号和文字位置开工。点击一行补充参考图、备注或调整责任班组。"):"最新任务已生效。变更点位前请与现场负责人确认。"}</p></div>
 ${S.version?btnExport("report","进度 PDF",S.version,"small"):btn("安排进撤场","coordinate","calendar","small")}</div>
 ${S.pending&&S.version?siteDelta(S.delta):""}${S.reminders.map(t=>`<p class="muted mt8">${esc(t)}</p>`).join("")}</section>
 <section class="card"><div class="orderHead"><div><h2>${S.job.schedule?"分项清单":"安装清单"}</h2><p>${pts.length} ${S.job.schedule?"项":"个点位"} · ${pts.filter(p=>p.ref).length} 个参考图</p></div>
 <div class="actions"><label class="search">${icon("search",16)}<input type="search" aria-label="查找施工点位" id="orderSearch" value="${esc(siteSearch)}" placeholder="编号、位置或班组"></label>${S.job.schedule?"":btn("添加点位","sitePoint","plus","small dark")}</div></div>
 <div id="siteLines">${showSiteLines()}</div><div class="orderFoot"><span>收到照片后，由项目负责人复核。</span>${goLink("field","现场进度与交底")}</div></section>`;
 $("#orderSearch").oninput=e=>{siteSearch=e.target.value;$("#siteLines").innerHTML=showSiteLines()}
}
function sitePoint(code){
 const p=(code&&spot(code))||{};
 modal(code?"修改施工点位":"添加施工点位",`<form class="stack" id="pointEdit"><div class="formgrid">
 ${field("点位编号","id",p.id||"",`required maxlength="24" ${code?"readonly":""}`)}
 ${field("点位名称","name",p.name||"",'required maxlength="24"')}
 ${field("安装位置","location",p.location||"",'required maxlength="64"')}
 ${field("施工班组","team",p.team||"",'required maxlength="18"')}</div>
 ${field("要求出现在画面上的文案","expected",p.expected||"",'maxlength="48" placeholder="没有文字时可留空"')}
 ${area("安装与验收要求","note",p.note||"","方向、件数或易错点",2,'maxlength="120"')}
 ${p.ref?`<img src="${asset(p.ref,"ref")}" class="siteThumb" alt="原参考图"><label class="check"><input type="checkbox" name="removeRef">移除参考图</label>`:""}
 <label class="input"><span>现场对照图 · PNG 或 JPEG，仅限施工内部</span><input id="workRef" type="file" accept="image/jpeg,image/png"></label></form>`,
 (!S.job.schedule&&code&&S.job.points.length>1?btn("撤销点位","dropSitePoint","x","danger left",argsFor(code)):"")+btn("取消","close")+btn("核对变更","editSitePoint","check","primary",code?argsFor(code):""),"mid")
}
async function editSitePoint(d,remove=false){
 const job=copy(S.job),p=d.code?job.points.find(t=>t.id===d.code):{ref:""};
 let reason;
 if(remove){
  job.points=job.points.filter(t=>t.id!==p.id);reason="撤销施工点位 "+p.id
 }else{
  const val=formValues("#pointEdit"),file=$("#workRef").files[0];
  if(file&&val.removeRef)throw Error("请选择移除旧图或上传新图中的一项");
  if(val.removeRef)p.ref="";
  delete val.removeRef;Object.assign(p,val);
  if(file)p.ref=(await post("upload",{file:await readFile(file),purpose:"ref"})).key;
  if(!d.code)job.points.push(p);
  reason=(d.code?"更新":"新增")+"施工点位 "+p.id
 }
 const res=await post("check",{job});
 const old=d.code&&spot(d.code),current=res.job.points.find(t=>t.id===p.id);
 const changes=old&&current?[...Object.keys(siteLabels),"ref"].filter(k=>old[k]!==current[k]).map(k=>k==="ref"?{label:"对照图",before:old.ref?"原图":"空",after:current.ref?"新图":"空"}:{label:siteLabels[k],before:old[k],after:current[k]}):[];
 if(old&&current&&!changes.length)throw Error("当前内容没有变化。");
 sitePreview(res,reason,changes.length?[{code:p.id,changes}]:[])
}
function signSiteOrder(){
 if(!S.pending)return siteVersions();
 if(S.warnings.length)return modal("开工前还需核对",S.warnings.map(w=>box(w,"warn")).join(""),(S.job.schedule?btn("核价","listCost","receipt")+btn("配套","listConditions","plan"):"")+btn("编辑施工资料","siteInfo","edit","primary"));
 const n=S.version+1,i=S.job.info;
 const replay=S.job.schedule?.archive;
 modal((replay?"建立资料复核版 V":"确认施工单 V")+n,`<div class="stack"><b>${esc(i.venue)} · ${esc(i.day)} ${esc(i.time)}</b>
 ${siteDelta(S.delta)}${S.reminders.map(t=>box(t)).join("")}
 <form id="releaseForm" class="stack">${field("项目负责人","who",localStorage.getItem("cj-supervisor")||"",'required maxlength="20"')}
 ${field("确认依据","note","",'required maxlength="160" placeholder="交底会议、派工单或现场核实情况"')}
 <label class="check"><input required type="checkbox" name="confirm">${replay?"仅内部复盘公开资料，不代表正式派工、施工或验收。":"我已核对安装位置、现场要求及负责班组，确认可向施工人员派发。"}</label></form></div>`,
 btn("取消","close")+btn((replay?"开始资料复核 V":"确认派工 V")+n,"publishNow","check","primary"),"mid")
}
function siteVersions(){
 modal("施工版本与记录",`<div class="stack">${S.versions.map(v=>`<section class="version"><b>执行版 V${v.version} · ${esc(v.by)}</b>　${esc(minute(v.created))}<p>${esc(v.note)}</p>
 <div class="actions mt8">${btnExport("report","进度 PDF",v.version,"small")}${btnExport("tasks","施工清单",v.version,"small")}</div>
 <details><summary>变更</summary>${siteDelta(v.delta)}</details></section>`).join("")}${eventsMarkup(S.events)}</div>`,btn("完成","close","","primary"),"mid")
}
Object.assign(actions,{
 newSite:()=>siteIntake(false),syncSite:()=>siteIntake(true),parseSite,siteTemplate:downloadSiteTemplate,
 startSite:async()=>{
  if(!sitePending?.points||S.id!==sitePending.id)throw Error("请重新选择点位表。");
  const {info,points}=sitePending;
  const r=await request("/api/siteOrder",{info,points});sitePending=null;await loadState(r.id,"home",true);toast("施工单已建立，核对后再派工。")
 },
 sitePoint:d=>sitePoint(d.code),editSitePoint:d=>editSitePoint(d),dropSitePoint:d=>editSitePoint(d,true),
 siteInfo:()=>modal("施工资料",`<form class="stack" id="siteEdit">${siteInfoFields(S.job.info)}${box("更换时间或地点后，已开工项目需要重新交底和验收。")}</form>`,btn("取消","close")+btn("核对变更","editSiteInfo","arrow","primary")),
 editSiteInfo:async()=>{
  const job=copy(S.job),vals=formValues("#siteEdit");
  Object.assign(job.info,vals);
  const keys={title:"施工单",venue:"场地",day:"日期",time:"时间"};
  const changes=Object.keys(keys).filter(k=>S.job.info[k]!==job.info[k]).map(k=>({label:keys[k],before:S.job.info[k],after:job.info[k]}));
  if(!changes.length)throw Error("资料没有变化。");
  sitePreview(await post("check",{job}),"修改施工资料",[{code:"本单",changes}])
 },
 saveSite:async()=>{
  const p=sitePending;
  if(!p?.job||p.id!==S.id||p.rev!==S.rev)throw Error("草稿已更新，请重新核对。");
  await saveJob(p.job,p.reason,"施工草稿已保存。确认新版本后再派工。");sitePending=null
 }
});
