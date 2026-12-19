"use strict";
let filterStatus="all",fieldTeam="",fieldText="",reviewCode="",currentSharing=null,fieldMode="list";
function crewQuery(code,key){
 return url("image",{key,type:"evidence"})
}
const liveJob=()=>S.execution||S.job;
function filterRows(){
 return liveJob().points.filter(p=>{
  const t=S.tasks[p.id]||{status:"absent"};
  return (!fieldTeam||fieldTeam===p.team)&&(!fieldText||[p.id,p.name,p.location,p.team,p.expected,t.worker].join(' ').toLowerCase().includes(fieldText.toLowerCase()))&&
  (filterStatus==="all"||t.status===filterStatus||(filterStatus==="needs"&&["review","suspect","issue","redo"].includes(t.status)))
 }).sort((a,b)=>orders.indexOf(S.tasks[a.id]?.status||"absent")-orders.indexOf(S.tasks[b.id]?.status||"absent"))
}
function siteRows(){
 if(fieldMode==="map")return `<div class="liveMap">${drawMap(liveJob(),{uid:"live",tasks:S.tasks,click:"review"})}</div>`;
 const ps=filterRows();
 if(!ps.length)return `<div class="empty">没有符合条件的点位${btn("查看全部","resetFilter","","small")}</div>`;
 return `<div class="tablebox tall"><table class="fieldTable"><thead><tr>${["点位 / 施工班组","核对要求","最新打卡","现场状态","处理说明","操作"].map(t=>`<th>${t}</th>`).join("")}</tr></thead><tbody>
 ${ps.map(p=>{const t=S.tasks[p.id]||{status:"absent"};
 const tip=t.decision||t.note||t.hints?.[0]||p.note||"—";
 return `<tr class="clickrow" data-action="review" data-code="${p.id}"><td><div class="row">
 <span class="thumb">${t.photo?`<img alt="${p.id} 现场照片" loading="lazy" src="${crewQuery(p.id,t.photo)}">`:icon("camera",19)}</span><div><b>${p.id} · ${esc(p.name)}</b><small>${esc(p.team)}</small></div></div></td>
 <td><div class="shortText">${p.art?esc(p.art.text)+" "+(p.art.arrow?arrows[p.art.arrow]:""):esc(p.expected||p.note||"核实位置与件数")}</div><small>${spec(p)}</small></td>
 <td>${esc(t.worker||"—")}<small>${minute(t.when)}</small></td><td>${badge(t.status)}</td><td><div class="shortText">${esc(tip)}</div></td>
 <td>${fieldUploadButton(p,t)}${btn(t.status==="absent"?"查看":"复核","review","","text small",`data-code="${p.id}"`)}</td></tr>`}).join("")}</tbody></table></div>`
}
function statusMarkup(){
 const j=liveJob(),counts=countTasks(j.points,S.tasks),n=j.points.length;
 const bars=orders.map(k=>`<div class="${k}" style="width:${100*counts[k]/n}%" title="${states[k]} ${counts[k]}"></div>`).join("");
 return `<div class="rowbetween wrap"><h2>已验收 <span class="green">${counts.approved}</span> / ${n}</h2><small id="syncState">${S.version?"自动同步中":"待确认开工"}</small></div>
 <div class="stagebar">${bars}</div><div class="actions statuses">
 ${[["all","全部",n],...["absent","review","suspect","issue","redo","approved"].map(k=>[k,states[k],counts[k]])].map(([k,v,n])=>`<button class="stat ${filterStatus===k?'on':''}" data-action="filter" data-status="${k}"><i class="dot ${k}"></i>${v} <b>${n}</b></button>`).join("")}</div>`
}
function refreshField(){
 if(page!=="field")return;
 $("#statusBlock").innerHTML=statusMarkup();
 $("#siteRows").innerHTML=siteRows();
 if($("#batchReceipts"))$("#batchReceipts").innerHTML=receiptSummary();
 $("#fieldFilters").hidden=fieldMode==="map"
}
function fieldPage(){
 const j=liveJob(),v=S.version,i=j.info;
 const buttons=btn("同步分工","syncSite","upload","small")+(v?handoff("accept",j.schedule?.archive?"资料复核页":"甲方确认页",v)+btnExport("report","进度 PDF",v)+btnExport("tasks","施工清单",v)+btn("施工打卡入口","share","qr","primary"):btn(isSite()?"确认施工单":"确认方案并开工","publish","check","primary"));
 $("#content").innerHTML=head("现场验收",`<span>${esc(i.venue||"场地未定")}</span><span>${esc(i.day)} ${esc(i.time)}</span><span>${esc(i.title)}</span>`,buttons,v?pill("执行版 V"+v,"approved"):pill("预览","review"))+
 (!v?`<div class="mb">${box("确认方案后可发放本项目入口。师傅拍照只代表已提交，负责人复核后才计入完成。")}</div>`:
 inReview()?`<div class="mb rowbetween wrap">${box("现场按 V"+v+" 施工。未确认的草稿不会改变打卡任务。","warn")}${btn("核对改版","publish","history")}</div>`:"")+
 `<div class="card pad mb rowbetween wrap"><div><b>照片核验</b><p>仅限项目内部验收使用 · 先比对主物、主色、数量与配件。${v?"提交到执行版后由负责人签收。":"草稿可本地试传，确认开工后可正式提交。"}</p></div><div class="actions">${btn("上传现场照片","fieldPhoto","upload","primary")+btn("一键试验错版","fieldTrial","","small")}</div></div><div class="rowbetween wrap handoverBox"><div class="grow"><h3>现场交底</h3>${handoverInfo(S.handover)||"<small>填写进撤场时间、卸货口和负责人。仅施工端和内部进度 PDF 可见。</small>"}</div>
 ${btn(S.handover?.updated?"更新交底":"安排进撤场","coordinate","calendar","small")}</div>
 <div id="batchReceipts">${receiptSummary()}</div><section class="card pad" id="statusBlock">${statusMarkup()}</section>
 <section class="card listCard"><div class="cardhead"><div class="row wrap"><h2>施工点位</h2>
 <div class="segment" ${isSite()?"hidden":""}><button class="${fieldMode==="list"?"on":""}" data-action="fieldMode" data-mode="list">${icon('list',16)}清单</button><button class="${fieldMode==="map"?"on":""}" data-action="fieldMode" data-mode="map">${icon('plan',16)}分布图</button></div></div>
 <div id="fieldFilters" class="actions" ${fieldMode==="map"?"hidden":""}><label class="search">${icon("search",16)}<input value="${esc(fieldText)}" id="fieldSearch" placeholder="点位或打卡人" aria-label="查找点位"></label>
 <select id="fieldTeam" aria-label="筛选施工班组"><option value="">全部班组</option>${[...new Set(j.points.map(p=>p.team))].map(t=>`<option ${fieldTeam===t?"selected":""}>${esc(t)}</option>`).join("")}</select></div></div>
 <div id="siteRows">${siteRows()}</div></section>
 <p class="tipline">现场照片仅供本项目内部查看。下载的进度 PDF 和施工清单都不含照片、源稿或报价。</p>`;
 $("#fieldTeam").onchange=e=>{fieldTeam=e.target.value;refreshField()};
 $("#fieldSearch").oninput=e=>{fieldText=e.target.value;refreshField()}
}
async function pollField(){
 if(!S||!S.version||reloading||document.hidden||!["home","field"].includes(page))return;
 reloading=true;const id=S.id;
 try{
  const status=await request(url("tick"));
  if(id!==S.id)return;
  if(status.rev!==S.rev){
   if(!$("#modal").open){await loadState(S.id);toast("项目已更新，正在显示最新记录。")}
   return
  }
  if(JSON.stringify(status.tasks)!==JSON.stringify(S.tasks)||JSON.stringify(status.receipts)!==JSON.stringify(S.receipts)){
   const fresh=await request(url("state"));
   if(id!==S.id||fresh.rev!==S.rev)return;
   S.tasks=fresh.tasks;S.receipts=fresh.receipts;S.events=fresh.events;
   if(page==="field")refreshField();
   else if(page==="home"){
    const focus=document.activeElement?.id==="orderSearch",offset=focus?$("#orderSearch").selectionStart:0;
    homePage();if(focus){$("#orderSearch").focus({preventScroll:true});$("#orderSearch").setSelectionRange(offset,offset)}
   }
   renderRail()
  }
  if($("#syncState"))$("#syncState").textContent="自动同步中"
 }catch{
  if($("#syncState"))$("#syncState").textContent="暂时离线，等待连接"
 }finally{reloading=false}
}
async function reviewDialog(code){
 const j=liveJob(),p=j.points.find(p=>p.id===code);
 if(!S.version)return openFieldPhoto(code);
 reviewCode=code;
 const hist=await request(url("history",{code}));
 const t=S.tasks[code]||{seq:0,status:"absent"};
 const ref=p.ref||(p.art&&(p.art.source||!priceRow(j,p,true).supply));
 const list=hist.map(h=>`<div class="historyRow">${h.photo?`<a href="${crewQuery(p.id,h.photo)}" target="_blank" rel="noopener"><img loading="lazy" alt="${p.id} 历史记录" src="${crewQuery(p.id,h.photo)}"></a>`:icon("alert",22)}
 <div class="grow"><div class="row wrap"><b>V${h.version}</b>${badge(h.status)}<small>${esc(h.reviewer||h.worker)} · ${minute(h.checked||h.when)}${h.fromVersion?" · 沿用 V"+h.fromVersion:""}</small></div><p>${esc(h.decision||h.note||h.hints?.join("。")||"")}</p></div></div>`).join("");
 const actionsHtml=btn("关闭","close")+(["review","suspect","approved","issue"].includes(t.status)?btn("退回整改","decision","undo","danger",`data-status="redo" data-seq="${t.seq}"`):"")+
 (!j.schedule?.archive&&["review","suspect"].includes(t.status)?btn("验收通过","decision","check","greenbtn",`data-status="approved" data-seq="${t.seq}"`):"");
 modal(`${code} · ${p.name}`,`<div class="stack">
 <div class="rowbetween wrap"><div class="row wrap"><b>V${S.version} · ${esc(p.team)}</b><span class="muted">${spec(p)}${p.location?"":`　左 ${p.x} / 上 ${p.y} mm`}</span></div>${badge(t.status)}</div>
 ${j.schedule?.archive?box("历史公开资料仅作复盘，不作为现场签收。","warn"):""}${p.expected?`<p>核对「${esc(p.expected)}」</p>`:""}
 ${p.note||p.art?`<p>${p.art?`核对「${esc(p.art.text)}」 ${p.art.arrow?arrows[p.art.arrow]:""}　`:""}${esc(p.note)}</p>`:""}
 ${p.art&&!ref?box("外部提供的画面未附样稿，请按实际到货、安装要求和编号人工核对。","warn"):""}
 <div class="compare">
 <div><h3>${p.ref?"现场参考":ref?"印刷画面":"点位位置"}</h3><div class="picture">${ref?`<img src="${url('ref',{code,v:S.version})}" alt="点位参考图">`:p.location?`<div class="empty">${esc(p.location)}<br>未附参考图，请按文字要求复核。</div>`:drawMap(j,{active:code,uid:"single"})}</div></div>
 <div><h3>现场照片  <small>${esc(t.worker||"")} ${minute(t.when)}</small></h3><div class="picture">${t.photo?`<a target="_blank" rel="noopener" href="${crewQuery(code,t.photo)}"><img src="${crewQuery(code,t.photo)}" alt="本次打卡照片"></a>`:`<div class="empty">${icon("camera",29)}${t.status==="issue"?"师傅已报告受阻":"等待师傅打卡"}</div>`}</div></div></div>
 ${t.photo?`<div id="reviewVision" class="diagnostic">正在比对现场照片…</div>`:""}
 ${t.note?`<p><b>现场说明　</b>${esc(t.note)}</p>`:""}
 ${t.hints?box(t.hints.join("。"),t.status==="suspect"?"warn":"hint"):""}
 ${t.ocr?`<small>本机识字片段（可能漏字，请对照原图）　${esc(t.ocr)}</small>`:""}
 ${t.decision?`<b>最近复核　${esc(t.decision)}</b>`:""}
 ${["review","suspect","issue","approved"].includes(t.status)?`<form id="reviewForm" class="formgrid">
 ${field("复核人","by",localStorage.getItem("cj-supervisor")||"",'required maxlength="22"')}
 ${field("处理意见","reason","","maxlength=160 placeholder='退回或人工放行疑似不符时必填'")}</form>`:""}
 ${list?`<details><summary>全部打卡与复核记录（${hist.length}）</summary>${list}</details>`:""}</div>`,actionsHtml,"big");
 if(t.photo)reviewVision(p,t,ref)
}
async function share(){
 const details=await request(url("interfaces"));
 const local=await post("share",{v:S.version,ip:"127.0.0.1"});
 currentSharing=local;
 const choices=Object.fromEntries(details.ips.map(k=>[k,k]));
 modal("施工打卡入口",`<div class="stack">
 <section class="shareLocal"><div class="grow"><h3>本机体验师傅端</h3><p class="subline">打开独立窗口试拍，数据将进入本项目 V${S.version}。</p></div><a class="btn" id="localCrew" href="${esc(local.url)}" target="_blank" rel="noopener">打开打卡页 ${icon('next',15)}</a></section>
 <hr><div><h3>手机扫码打卡</h3><p class="subline">电脑和手机连接同一个可信的局域网。选择电脑所用的无线网卡地址，二维码 8 小时有效。</p></div>
 ${details.ips.length?`<div class="row wrap shareIP">${select("电脑内网地址","ip",details.enabled[0]||details.ips[0],choices)}${btn("开启并显示二维码","openLan","qr","primary")}</div>`:box("没有检测到可用的内网地址，连接同一 Wi-Fi 后重试。","warn")}
 <div id="shareBody"></div>
 ${box("持链接者可查看本版任务和低清参考图并提交打卡。内网 HTTP 未加密，勿在公共网络开放或外传二维码。负责人入口、原稿、报价和打卡照片不共享。","warn")}
 </div>`,btn("关闭全部入口","revoke","lock","danger left")+btn("完成","close"),"mid");
 if(details.enabled.length)await openLan()
}
async function openLan(){
 const ip=$('#modal [name="ip"]').value;
 const data=await post("share",{ip,v:S.version});
 currentSharing=data;
 $("#shareBody").innerHTML=`<div class="qrwrap"><img alt="内部施工打卡二维码" src="${data.qr}"><div class="grow stack">
 <b>执行版 V${data.version} · ${data.expires} 前有效</b>
 <small>仅在项目组内使用。电脑请保持开机，若系统询问网络访问，仅为可信的专用网络放行。</small>
 <input class="shareInput" readonly aria-label="打卡链接" value="${esc(data.url)}">
 ${btn("复制内部链接","copyShare","link","small")}</div></div>`
}
Object.assign(actions,{
 filter:d=>{filterStatus=d.status;fieldMode="list";fieldPage()},
 resetFilter:()=>{filterStatus="all";fieldText="";fieldTeam="";fieldPage()},
 fieldMode:d=>{fieldMode=d.mode;fieldPage()},
 review:d=>reviewDialog(d.code),
 decision:async d=>{
  const f=formValues("#reviewForm");
  await post("review",{v:S.version,code:reviewCode,seq:+d.seq,by:f.by,decision:d.status,reason:f.reason});
  localStorage.setItem("cj-supervisor",f.by);
  await updated(reviewCode+(d.status==="approved"?" 已验收":" 已退回，师傅端会显示整改要求"))
 },
 share,openLan,
 revoke:async()=>{await post("close");currentSharing=null;closeModal();toast("本项目打卡入口已关闭，旧二维码失效。")},
 copyShare:async()=>{
  try{await navigator.clipboard.writeText(currentSharing.url);$("#modal .shareInput").select();$("#modal .modalError").innerHTML=box("已复制，仅限项目组内部使用。","good")}
  catch{$(".shareInput").select();throw Error("已选中链接，请复制。")}
 }
});

actions.coordinate=()=>{
 const v=S.handover||{},i=liveJob().info;
 modal("施工交底",`<form id="coordForm" class="stack">
 <div><h3>${esc(i.venue||"场地待定")} · ${S.version?"执行版 V"+S.version:"开工准备"}</h3>
 <p class="subline">${esc((i.day||"日期待定")+" "+i.time)} 开场</p></div>
 <div class="formgrid">${field("进场时间","arrive",v.arrive||"","","datetime-local")}
 ${field("撤场时间","leave",v.leave||"","","datetime-local")}</div>
 ${field("集合与卸货地点","gate",v.gate||"",'placeholder="例如，南门货梯旁集合" maxlength="50"')}
 ${field("现场负责人","contact",v.contact||"",'placeholder="例如，搭建组陈工" maxlength="22"')}
 ${area("现场注意事项","note",v.note||"","例如，工具箱放在签到台后，装好后按编号拍照。",3,'maxlength="160"')}
 ${box(S.version?"更新后当前执行版的打卡页会同步显示，原二维码继续有效。请勿填入客户隐私、价格或门禁密码。":"确认开工后才会显示在打卡页。更换场地或开场时间需重新填写。")}
 </form>`,btn("取消","close")+btn(S.version?"更新施工端":"保存安排","saveCoord","check","primary"),"mid")
};
actions.saveCoord=async()=>{
 const content=formValues("#coordForm");
 await post("coordinate",{v:S.version,content});
 await updated(S.version?"交底已更新，施工端将自动同步。":"已保存交底，确认开工后将与任务一起发放。")
};

