"use strict";
// The credential is kept in this tab, out of URLs sent to the service.
const token=location.hash.slice(1)||sessionStorage.getItem("cj-invite")||"";
if(location.hash){sessionStorage.setItem("cj-invite",token);history.replaceState({},'',location.pathname)}
const crewHeaders={Authorization:"Bearer "+token};
const api=(name,payload=null,blob=false)=>request("/crew-api/"+name,payload,crewHeaders,blob);
let C=null,actor="",team="",mode="open",keyword="",taking=null,retryFile=null,refUrl="",currentSeq=0,waiting=false;
function workerKey(){return "cj-person-"+C.id}
function matches(p){
 const s=C.tasks[p.id]?.status||'absent';
 return (!team||team===p.team)&&(!keyword||[p.id,p.name,p.team,p.note,p.location,p.expected].join('').toLowerCase().includes(keyword.toLowerCase()))&&
 (mode==="all"||mode==="open"&&["absent","redo","issue"].includes(s)||mode==="redo"&&s==="redo"||mode==="sent"&&["suspect","review","approved"].includes(s))
}
function personForm(){
 modal("你负责哪一组？",`<form id="whoForm" class="stack">${field("姓名或工号","worker",actor,'required maxlength="22" autocomplete="off" placeholder="例如，搭建 03"')}
 ${select("优先显示的班组","team",team,{"":"全部班组",...Object.fromEntries([...new Set(C.points.map(p=>p.team))].map(v=>[v,v]))})}
 <small>工号可由负责人预先设置，也可用临时设备代号进入。不要拍摄无关人员与证件。</small>${btn("免填进入 · 使用临时代号","anonymous","camera","wide")}</form>`,btn("进入任务单","setPerson","arrow","primary wide"))
}
function cards(){
 const rows=C.points.filter(matches).sort((a,b)=>orders.indexOf(C.tasks[a.id]?.status||"absent")-orders.indexOf(C.tasks[b.id]?.status||"absent"));
 if(!rows.length)return `<section class="empty card">${icon("check",28)}<b>当前没有这类任务</b>${btn("查看全部","all","","small")}</section>`;
 return rows.map(p=>{
  const t=C.tasks[p.id]||{status:"absent"};
  const ready=t.status!=="approved";
  const retry=["suspect","review"].includes(t.status);
  return `<article class="card task"><button data-action="details" data-code="${p.id}" class="taskInfo">
  <div class="rowbetween"><div class="row"><strong class="code">${p.id}</strong><h3 ${ready?`data-action="quickShoot" data-code="${p.id}" title="拍照打卡"`:""}>${esc(p.name)}</h3></div>${badge(t.status)}</div>
  <p>${esc(p.team)} · ${spec(p)}</p>
  ${p.expected?`<p class="face">核对「${esc(p.expected)}」</p>`:""}
  ${p.art?`<p class="face">核对「${esc(p.art.text)}」 ${p.art.arrow?arrows[p.art.arrow]:""}</p>`:""}
  ${p.note?`<p class="face">${esc(p.note)}</p>`:""}
  ${t.status==="redo"?box("整改要求　"+t.decision,"warn"):""}</button>
  <div class="taskActions"><button class="details" data-action="details" data-code="${p.id}">定位与参考${icon("right",15)}</button>
  ${ready?btn("选照片","choose","","small",`data-code="${p.id}"`)+btn(retry?"重新拍照":t.status==="redo"?"整改后拍照":"拍照打卡","shoot","camera",retry?"":"primary",`data-code="${p.id}"`):pill("已完成","approved")}</div></article>`
 }).join("")
}
function mainCrew(){
 $("#person").textContent=actor||"填写工号";
 const pts=C.points.filter(p=>!team||team===p.team);
 const count=countTasks(pts,C.tasks),i=C.info,open=count.absent+count.redo+count.issue;
 $("#crew").innerHTML=`<div class="crewTitle"><div class="rowbetween"><h1>${esc(i.title)}</h1>${pill("V"+C.version,"peach")}</div>
 <p>${icon("pin",15)} ${esc(i.venue)}　${esc(i.day)} ${esc(i.time)}</p></div>
 <div class="crewStatus"><div class="rowbetween"><b>${esc(team||"全部班组")} · 待处理 ${open}</b><span>验收 ${count.approved} / ${pts.length}</span></div>
 <div><i style="width:${pts.length?100*count.approved/pts.length:0}%"></i></div><small id="conn">已连接现场工作台 · 拍照预览后点提交</small></div>
 ${C.historical?box("历史资料复核，不能用作现场验收。","warn"):""}${C.handover?.updated?`<section class="handoverBox"><h3>现场交底</h3>${handoverInfo(C.handover)}</section>`:""}
 <div class="row gap6 crewSearch"><input id="keyword" type="search" aria-label="查找编号" placeholder="搜索点位，例如 B03" value="${esc(keyword)}">${C.info.mode==="site"?"":btn("总图","map","plan")}</div>
 <div class="segment crewTabs">${[["open","待处理"],["redo","返工 "+count.redo],["sent","已提交"],["all","全部"]].map(([v,k])=>`<button class="${mode===v?"on":""}" data-action="tab" data-id="${v}">${k}</button>`).join("")}</div>
 <section class="stack" id="cards">${cards()}</section><p class="crewTip">仅限项目内部验收使用。提交后由负责人核对，验收通过才计入完成。</p>`;
 $("#keyword").oninput=e=>{keyword=e.target.value.trim();$("#cards").innerHTML=cards()}
}
async function details(d){
 if(!actor)return personForm();
 const p=C.points.find(p=>p.id===d.code),t=C.tasks[d.code]||{status:"absent"},a=p.art;
 const id=++currentSeq;
 modal(d.code+" · "+p.name,`<div class="stack">
 <div class="rowbetween"><b>${esc(p.team)}</b>${badge(t.status)}</div>
 ${t.status==="redo"?box(t.decision,"warn"):""}
 ${p.location?`<div><b>${esc(p.location)}</b><p>${esc(p.note)}</p>${p.expected?`<p>核对「${esc(p.expected)}」</p>`:""}</div>`:`<p>左距 ${p.x}，上距 ${p.y} mm<br>宽 × 深 × 高　${spec(p)}<br>${esc(p.material||"")} ${esc(p.note)}</p>
 <div class="locate">${drawMap(C,{active:p.id,uid:"detail"})}</div>`}
 ${a?`<div><b>${p.id}-P　${esc(a.text)} ${a.arrow?arrows[a.arrow]:""}</b><p>${a.w} × ${a.h} mm · ${esc(a.material||"")}</p></div>`:""}
 ${p.hasRef?`<div id="crewRef"><small>正在读取对照图…</small></div>`:""}
 ${t.status!=="approved"?area("施工备注 / 受阻原因","note","","缺料、尺寸不符可写在这里",2,'maxlength="160"'):""}</div>`,
 t.status==="approved"?btn("完成","close"):btn("报受阻","issue","alert","light small left",`data-code="${p.id}"`)+btn("选照片","choose","","small",`data-code="${p.id}"`)+btn("拍照","shoot","camera","primary",`data-code="${p.id}"`));
 if(p.hasRef){
  const resp=await api("ref?"+qstr({code:p.id}),null,true),blob=await resp.blob();
  if(id!==currentSeq||!$("#crewRef"))return;
  if(refUrl)URL.revokeObjectURL(refUrl);
  refUrl=URL.createObjectURL(blob);$("#crewRef").innerHTML=`<img src="${refUrl}" alt="核对参考图">`
 }
}
function prepare(code){
 if(!actor){personForm();return false}
 const attempt=Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,"0")).join("");
 taking={code,attempt,seq:C.tasks[code]?.seq||0,worker:actor,note:($("#modal").open&&$("#modal [name=note]")?.value)||""};
 return true
}
function choose(code,id){if(prepare(code)){$(id).value="";$(id).click()}}
async function cameraData(file){
 if(file.size>50*1024*1024)throw Error("照片超过 50 MB，请选择较小的图片。");
 if(file.size<=3_500_000&&/^image\/(png|jpeg|webp)$/.test(file.type))return readFile(file);
 try{
  const img=await createImageBitmap(file,{imageOrientation:"from-image"}),canvas=document.createElement("canvas");
  const k=Math.min(1,1900/Math.max(img.width,img.height));canvas.width=Math.round(img.width*k);canvas.height=Math.round(img.height*k);
  const ctx=canvas.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
  img.close();return canvas.toDataURL("image/jpeg",.94).split(",")[1]
 }catch{throw Error("这张照片无法读取，请使用 JPG 或 PNG。")}
}
const ackKey=()=>workerKey()+"-pending-v"+C.version;
async function restoreAck(){
 const key=ackKey(),pending=sessionStorage.getItem(key);
 if(!pending||waiting||taking)return;
 try{
  const {attempt,code}=JSON.parse(pending),{submitted}=await api("ack?"+qstr({attempt}));
  if(pending!==sessionStorage.getItem(key)||waiting||taking)return;
  sessionStorage.removeItem(key);
  toast(submitted?code+" · 已找回提交回执，请以任务单当前状态为准。":code+" · 未查到回执，请核对状态后重新提交。",!submitted)
 }catch{if($("#conn"))$("#conn").textContent="上次提交回执待核实，请保持连接。"}
}
async function sendPunch(file,issue=false,retry=false){
 if(waiting||!taking)return;
 waiting=true;retryFile=file;
 clearTimeout(toastTimer);$("#toast").className="";$("#toast").textContent="";
 const meta={...taking},key=ackKey();
 modal(meta.code+" · 正在提交",`<p>正在提交到项目工作区，结束前请保持连接。</p>`);
 try{
  $("#modal .mhead button").disabled=true;
  let next;
  if(retry){
   const ack=await api("ack?"+qstr({attempt:meta.attempt}));
   if(ack.submitted)next={...await api("brief"),submitted:ack.submitted}
  }
  if(!next){
   const image=issue?"":await cameraData(file);
   sessionStorage.setItem(key,JSON.stringify({attempt:meta.attempt,code:meta.code}));
   next=await api("punch",{...meta,issue,image})
  }
  sessionStorage.removeItem(key);
  C=next;retryFile=null;taking=null;closeModal();mainCrew();
  toast(`${meta.code} · ${C.submitted.retrieved?"已找回提交回执，请以任务单当前状态为准。":issue?"已报告受阻":C.submitted.status==="suspect"?"已提交，提示负责人复核差异":"已提交，等待验收"}`);
 }catch(err){
  const canRetry=!!sessionStorage.getItem(key)&&(!err.status||err.status>=500);
  if(!canRetry)sessionStorage.removeItem(key);
  modal(meta.code+(canRetry?" · 未收到回执":" · 未提交成功"),box(err.message,"warn")+(canRetry?'<p class="mt">恢复连接后点重试，会先核对是否已送达。未送达的内容只留在本页，离开后须重新选择。</p>':""),
   btn("返回清单","reloadCrew","refresh")+(canRetry?btn("重试","retry","upload","primary"):""));
  if(canRetry)$("#modal .mhead button").disabled=true;
 }finally{waiting=false}
}
async function loadCrew(quiet=false){
 if(waiting||quiet&&(document.hidden||$("#modal").open||document.activeElement===$("#keyword")))return;
 try{
  const next=await api("brief");
  if(waiting||quiet&&$("#modal").open)return;
  const instruction=!!C&&JSON.stringify(C.handover)!==JSON.stringify(next.handover);
  const changed=!C||instruction||JSON.stringify(C.tasks)!==JSON.stringify(next.tasks);
  C=next;
  actor=sessionStorage.getItem(workerKey())||"";
  if(!actor){actor="临时-"+crypto.getRandomValues(new Uint32Array(1))[0].toString(36).toUpperCase();sessionStorage.setItem(workerKey(),actor)}
  team=sessionStorage.getItem(workerKey()+"-team")||"";
  if(!quiet||changed)mainCrew();
  if(instruction)toast("施工交底已更新，请查看任务单顶部。");
  if($("#conn"))$("#conn").textContent="已连接现场工作台 · 拍照预览后点提交";
  if(actor&&sessionStorage.getItem(ackKey()))await restoreAck()
 }catch(e){
  if(quiet&&![403,409].includes(e.status)){if($("#conn"))$("#conn").textContent="连接中断，请检查网络。若项目已换版，请重新扫码。";return}
  closeModal();$("#crew").innerHTML=`<div class="card empty">${icon("lock",25)}<h2>暂时无法打卡</h2><p>${esc(e.message)}</p>${[403,409].includes(e.status)?'<b>请向负责人索取最新二维码。</b>':btn("重新连接","reloadCrew","refresh")}</div>`;
  C=null
 }
}
Object.assign(actions,{
 anonymous:()=>{$("#whoForm [name=worker]").value="临时-"+crypto.getRandomValues(new Uint32Array(1))[0].toString(36).toUpperCase();actions.setPerson()},
 who:()=>C?personForm():loadCrew(),details,
 setPerson:()=>{const f=formValues("#whoForm");if(!f.worker.trim())throw Error("请填写姓名或工号");
  sessionStorage.setItem(workerKey(),actor=f.worker.trim());sessionStorage.setItem(workerKey()+"-team",team=f.team);closeModal();mainCrew()},
 tab:d=>{mode=d.id;mainCrew()},all:()=>{mode="all";keyword="";mainCrew()},
 map:()=>modal("点位总图",`<div class="locate">${drawMap(C,{tasks:C.tasks,click:"details",uid:"worker"})}</div><p class="mt muted">点选编号，查看安装位置和对照图。入口在图下方。</p>`,"","mid"),
 quickShoot:d=>choose(d.code,"#capture"),shoot:d=>choose(d.code,"#capture"),choose:d=>choose(d.code,"#choose"),
 issue:async d=>{if(prepare(d.code)){if(!taking.note.trim())throw Error("请写明缺少的材料或现场困难");await sendPunch(null,true)}},
 retry:()=>sendPunch(retryFile,!retryFile,true),
 reloadCrew:()=>{if(C&&taking&&sessionStorage.getItem(ackKey())&&!confirm("返回会清除本页待重传的内容。仍要返回核对记录吗？"))return;retryFile=null;taking=null;closeModal();loadCrew()}
});
let chosenFile=null,chosenUrl="";
function clearPreview(){
 if(chosenUrl)URL.revokeObjectURL(chosenUrl);
 chosenUrl="";chosenFile=null
}
for(const id of ["#capture","#choose"])$(id).onchange=async e=>{
 const file=e.target.files[0];if(!file||!taking)return;
 clearPreview();const pending=taking;
 try{
  if(!file.size||file.size>50*1024*1024)throw Error("请选择 50 MB 内的照片");
  const preview=new Image();chosenUrl=URL.createObjectURL(file);preview.src=chosenUrl;await preview.decode();
  if(taking!==pending||preview.src!==chosenUrl)return;
  chosenFile=file;
  modal(pending.code+" · "+C.points.find(p=>p.id===pending.code).name,`<img class="chosenPreview" src="${chosenUrl}" alt="待提交照片"><p>仅限项目内部验收使用。确认拍全画面、配件与底座，避开无关人员和证件。</p>`,
   btn("重选","choose","","small",'data-code="'+pending.code+'"')+btn("提交打卡","sendPhoto","check","primary"))
 }catch(err){clearPreview();fail(Error("照片无法预览，请使用 50 MB 内的 JPG、PNG 或 WebP。"))}
};
actions.sendPhoto=()=>{if(!chosenFile)return;const f=chosenFile;clearPreview();return sendPunch(f)};
$("#modal").addEventListener("close",()=>{if(!$("#modal").open)clearPreview()});
$("#modal").addEventListener("cancel",e=>{if(waiting||taking&&C&&sessionStorage.getItem(ackKey()))e.preventDefault()});
loadCrew();setInterval(()=>{if(C)loadCrew(true)},5000);
