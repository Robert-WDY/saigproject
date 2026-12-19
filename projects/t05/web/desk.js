"use strict";
const navs=[["home","项目总览","grid"],["layout","布置点位","plan"],["cost","物料报价","receipt"],["print","印刷出稿","printer"],["field","现场验收","clipboard"]];
let S=null,page="home",hero="",undoJob=null,editing=false,boot=0,watchId=0,activeProject="",reloading=false;
const meta=()=>({pid:S.id,rev:S.rev});
const post=(type,data={})=>request("/api/"+type,{...meta(),...data});
const url=(path,extra={})=>"/api/"+path+"?"+qstr({...meta(),...extra});
const asset=(key,type)=>url("image",{type,key});
const imgProof=(code,v=0,options={})=>url("proof",{code,v,...options});
const spot=code=>itemsOf(S.job).find(p=>p.id===code);
const priceRow=(job,p,art=false)=>p.kind==="batch"?p.rate:job.overrides?.[p.id+(art?"-P":"")]||job.prices[p.kind+(art?"-P":"")];
const printList=()=>itemsOf(S.job).filter(p=>p.art&&!priceRow(S.job,p,true).supply);
const scaleText=i=>i.count+(i.mode==="market"?" 个摊位":" 个座席");
const names=()=>S.projects.filter(p=>!p.archived);
const inReview=()=>S.pending&&S.version>0;
const stageTitle=()=>S.job.schedule?.archive?(S.version?"资料复核 V"+S.version:"历史来表"):S.pending?(S.version?`V${S.version+1} 待确认`:isSite()?"施工草稿":isPress()?"印单草稿":"方案草稿"):`执行版 V${S.version}`;
const btnExport=(kind,name,v=0,cls="",ico="download")=>btn(name,"download",ico,cls,`data-kind="${kind}" data-v="${v}"`);
const pageBtn=(key,label,ico='',cls='')=>btn(label,"go",ico,cls,`data-page="${key}"`);
const goLink=(key,label)=>`<button class="goto" data-page="${key}" data-action="go">${esc(label)}${icon("right",15)}</button>`;
const versionBadge=()=>pill(stageTitle(),S.pending?"peach":"approved");
function openPage(name,replace=false){
 const route=name;
 if(name==='check'||name==='scan')name='cost';
 joint.mode=name==='cost'&&pageAllowed('cost')?route:'cost';
 if(!navs.some(v=>v[0]===name)||!pageAllowed(name))name="home";
 page=name;
 if($("#modal").open)closeModal();
 const link=`#${S.id}/${page==='cost'?joint.mode:page}`;
 if(location.hash!==link)history[replace?"replaceState":"pushState"]({},'',link);
 render();window.scrollTo(0,0)
}
async function loadState(id,pageName=page,nav=false){
 const n=++boot;
 const d=await request("/api/state?"+qstr({pid:id}));
 if(n!==boot)return;
 if(S?.id!==d.id){undoJob=null;hero="";activePoint='';filterStatus="all";fieldTeam="";fieldText="";costFilter="";printFilter="";orderTab="all";orderSearch="";fieldMode="list";siteSearch=""}
 S=d;
 if(activeProject!==id){activeProject=id;localStorage.setItem("cj-project",id)}
 if(nav){openPage(pageName,true)}else render()
}
async function start(){
 try{
 const projects=await request("/api/projects");
 const [key,current,example]=location.hash.substring(1).split("/");
 joint.launch=current==='check'?example:'';
 const id=[key,localStorage.getItem("cj-project")].find(k=>projects.some(p=>p.id===k&&!p.archived))||projects.find(p=>!p.archived)?.id||projects[0]?.id;
 await loadState(id,current||"home",true)
 }catch(e){$("#content").innerHTML=`<div class="card empty"><h2>暂时无法打开项目</h2><p>${esc(e.message)}</p>${btn("重新加载","reload","refresh")}</div>`}
}
async function updated(msg,pageName=page){
 await loadState(S.id,pageName,pageName!==page);if($("#modal").open)closeModal();if(msg)toast(msg)
}
async function saveJob(job,reason,msg=reason,back=true){
 const previous=copy(S.job);
 await post("save",{job,reason});
 hero="";
 await updated(msg);
 if(back&&JSON.stringify(previous)!==JSON.stringify(S.job))undoJob={job:previous,rev:S.rev,id:S.id};
 else undoJob=null;
 renderTop()
}
function renderRail(){
 const pending=Object.values(S.tasks).filter(t=>["suspect","review","issue","redo"].includes(t.status)).length;
 $("#rail").innerHTML=`<button class="brand" data-action="go" data-page="home"><img src="logo.svg" width="38" height="38" alt=""><span>场记</span></button>
 <div class="railTitle">项目工作台</div>
 <nav aria-label="主要功能">${navs.filter(([k])=>pageAllowed(k)).map(([key,label,ico])=>`<button data-action="go" data-page="${key}" class="${key===page?'selected':''}" ${key===page?'aria-current="page"':''}>${icon(ico,20)}<span>${isPress()&&key==="home"?"印单总览":isSite()&&key==="home"?(S.job.schedule?"项目总览":"施工单"):label}</span>${key==="field"&&pending?`<i class="count">${pending}</i>`:''}</button>`).join('')}</nav>
 <div class="projects"><div class="railTitle">近期项目${tool('新建项目','new','plus')}</div>
 ${[names().find(p=>p.id===S.id),...names().filter(p=>p.id!==S.id)].filter(Boolean).slice(0,5).map(p=>`<button class="project ${p.id===S.id?'active':''}" data-action="switch" data-id="${p.id}"><i class="projectMark ${p.mode}"></i><span class="trunc">${esc(p.title)}</span></button>`).join('')}
 ${S.enquiries.length?`<button class="project leadLink" data-action="leads">${icon("file",15)}待补询价 · ${S.enquiries.length}</button>`:""}<button class="allProjects" data-action="projects">全部项目${icon("right",14)}</button></div>
 <div class="below"><button data-action="versions">${icon("history")}版本与记录</button><button data-action="backup">${icon("tray")}本机备份</button><a href="/help" target="_blank" rel="noopener">${icon("help")}使用帮助${icon("next",14)}</a></div>
 <div class="private">${icon("shield",19)}<div>本机工作区<small>项目数据留在这台电脑</small></div></div>`
}
function renderTop(){
 const info=S.job.info;
 $("#top").innerHTML=`<div class="row crumb"><button class="mobilebrand" data-action="go" data-page="home"><img src="logo.svg" width="31" height="31" alt="">场记</button>
 <button class="allcrumb" data-action="projects">${icon('folder',17)}活动项目</button><span class="desktop slash">/</span>
 <button class="picker" data-action="projects"><b class="trunc">${esc(info.title)}</b>${icon("down",15)}</button>
 ${S.demo?pill("示例","sample"):""}</div>
 <div class="row topActions">${undoJob?.id===S.id&&undoJob.rev===S.rev?btn("撤销修改","undo","undo","light small desktop"):""}
 <span class="saved">${icon("check",15)}已保存</span><span class="vline"></span>
 ${btn("新建项目","new","plus","dark desktop")}${tool("更多操作","projects","more",'class="morebtn"')}</div>`
}
function render(){
 if(!S)return;
 document.title=S.job.info.title+" · "+navs.find(n=>n[0]===page)[1]+" - 场记";
 renderRail();renderTop();clearInterval(watchId);
 if(S.projects.find(p=>p.id===S.id)?.archived){$("#content").innerHTML=`<section class="card empty"><h2>项目已归档</h2>${btn('选择项目','projects','folder')}${btn('新建项目','new','plus','primary')}</section>`;return}
 ({home:homePage,layout:layoutPage,cost:costPage,print:printPage,field:fieldPage})[page]();
 joint.mount(page);
 if(page==="home"||page==="field")watchId=setInterval(pollField,4200)
}
function head(t,sub,tools="",tag=""){
 return `<div class="pagehead"><div class="grow"><div class="row wrap title"><h1>${esc(t)}</h1>${tag}</div><div class="meta">${sub}</div></div><div class="actions">${tools}</div></div>`
}
function picModes(){
 const i=S.job.info;
 const a=i.concept?[["concept","效果示意"]]:[["front","入口示意"]];
 a.push(["map","点位图"],["scene","空间示意"]);
 if(i.photo)a.push(["photo","场地照片"]);
 return a
}
function heroInner(enlarged=false){
 const i=S.job.info,modes=picModes();
 if(!modes.some(([key])=>key===hero))hero=i.concept?'concept':'front';
 const urlImage=hero==='front'?url("scene",{front:1}):hero==='scene'?url('scene'):hero==='map'?'':asset(i[hero],hero);
 return `<div class="visual ${hero} ${enlarged?'large':''}">
 ${hero==='map'?drawMap(S.job,{uid:enlarged?'full':'hero',base:i.plan?asset(i.plan,"plan"):"",click:enlarged?null:"mapTo"}):`<img alt="${esc(modes.find(m=>m[0]===hero)[1])}" src="${urlImage}">`}
 ${hero==='photo'?`<div class="photoTag">${i.photo.endsWith('.jpg')?'场地参考 · 非实测':'内部场地照片'}</div>`:""}
 <div class="sceneTools"><div class="switcher" aria-label="切换预览">${modes.map(([key,label])=>`<button data-action="hero" data-mode="${key}" class="${hero===key?'on':''}">${label}</button>`).join("")}</div>
 ${enlarged?'':tool("全屏查看","enlarge","expand")}</div></div>`
}
function budgetBox(){
 const {bill:b,job:{info:i}}=S,delta=Number(b.left),over=b.left!==null&&delta<0,np=Number(i.budget)>0;
 const pct=np?Number(b.gross)/i.budget*100:0;
 return `<div class="pricebox">
 <div class="rowbetween"><h3>含税报价</h3>${goLink("cost","查看明细")}</div>
 <div class="bigPrice"><span>¥</span>${cnNum(b.gross)}</div>
 ${np?`<div class="meter ${over?'over':''}"><div style="width:${Math.min(100,pct)}%"></div></div><div class="rowbetween tiny wrap"><span>预算 ${money(i.budget)}</span><b class="${over?'error':'green'}">${over?"超出":"余"} ${money(Math.abs(delta))}</b></div>`:`<div class="tiny">未设预算上限</div>`}
 </div>`
}
function nextArea(){
 const b=S.bill,delta=S.delta;
 if(!S.pending){
 const stats=countTasks(S.job.points,S.tasks);const n=S.job.points.length;
 return `<div class="nextSummary"><div class="rowbetween"><h3>现场进度</h3>${pill("执行版 V"+S.version,"approved")}</div><p>已验收 ${stats.approved} / ${n}，${stats.issue+stats.redo?`${stats.issue+stats.redo} 处受阻或返工`:`${stats.absent} 个点位未打卡`}</p>
 ${pageBtn("field","进入现场验收","clipboard","wide primary")}</div>`
 }
 const unready=S.warnings.length||S.audit.issues||S.audit.stale;
 const msg=S.warnings[0]||(S.audit.issues||S.audit.stale?"报价核对尚未完成，请复核回签单。":S.version?`改版将新增 ${delta.added.length} 处，变更 ${delta.changed.length} 处，撤销 ${delta.removed.length} 处。`:"核对场地尺寸、画面和报价后，生成施工任务单。");
 return `<div class="nextSummary"><div class="rowbetween"><h3>${unready?"需要处理":S.version?"确认改版":"开工准备"}</h3>${inReview()?pill("现场仍用 V"+S.version,"review"):""}</div>
 <p class="${unready?'accent':''}">${esc(msg)}</p>
 ${btn(unready?"查看待处理项":S.version?"核对改版内容":"确认方案并开工","publish",unready?"alert":"check","wide primary")}</div>`
}
function homePage(){
 if(isSite())return siteOrderPage();
 if(isPress())return printOrderPage();
 const i=S.job.info;
 $("#content").innerHTML=head(i.title,[
 ["calendar",(i.day||"日期待定")+" "+i.time],["pin",i.venue||"场地待定"],["people",scaleText(i)]].map(([k,v])=>`<span>${icon(k,16)}${esc(v)}</span>`).join(""),
 btn("编辑需求","brief","edit")+btnExport("proposal","客户提案 PDF",0,"")+btn("交付文件","deliver","tray","dark"),versionBadge())+
 `<div class="overview"><section id="overviewVisual" class="card cover">${heroInner()}</section>
 <section class="card overviewSide">${budgetBox()}<hr>${nextArea()}</section></div>
 ${orderStrip()}${orderBlock()}
 <div class="homeFoot"><div class="card pad"><div class="cardhead"><h2>布置思路</h2>${btn("编辑客户文案","proposal","edit","text small")}</div>
 <p>${esc(S.explain)}</p><div class="briefMemo"><b>客户需求 · 内部</b><p>${esc(i.notes||"尚未记录，可在编辑需求里补充。")}</p></div></div>
 <div class="card pad"><div class="cardhead"><h2>最新动态</h2>${goLinkVersion()}</div>${eventsMarkup(S.events.slice(0,3))}</div></div>
 ${S.demo?`<p class="tipline">示例项目使用自拟尺寸和价格。${heroCredit(i)}</p>`:""}`;
 bindOrder()
}
function heroCredit(i){
 return i.mode==="market"?"场地参考及氛围示意源自 Cory Doctorow 的展厅照片，采用 CC BY-SA 2.0。详细来源见使用帮助。":"参考照片来自 Jdforrester，采用 CC BY 4.0。空间示意仅用于讨论布置。"
}
function goLinkVersion(){return `<button class="goto" data-action="versions">全部记录${icon("right",14)}</button>`}
function eventsMarkup(events){return `<div class="events">${events.map(e=>`<div><i></i><span>${esc(e.message)}<small>${esc(minute(e.created))}</small></span></div>`).join("")}</div>`}
function deltaInfo(d){
 return (isPress()?`<p class="mb">增印或换稿 ${d.prints.length} 款，减量 ${d.reduced?.length||0} 款，停印 ${d.stop.length} 款。</p>`:`<div class="deltaGrid">${[["新增点位",d.added],["需要复验",d.changed],["撤销点位",d.removed],["需要出稿",d.prints]].map(([key,arr])=>`<div><small>${key}</small><b>${arr.length}</b></div>`).join('')}</div>`)+`
 ${[["新增",d.added],["复验",d.changed],["撤销",d.removed],["增印 / 重印",d.prints],["减量",d.reduced||[]],["停印",d.stop]].filter(x=>x[1].length).map(([t,l])=>`<div class="deltaRow"><b>${t}</b><span>${esc(l.join("、"))}</span></div>`).join("")}`
}
function publish(){
 if(isSite())return signSiteOrder();
 if(isPress())return signPrintOrder();
 if(!S.pending)return actions.versions();
 const v=S.version,d=S.delta;
 const issues=[...S.warnings];
 if(S.audit.issues||S.audit.stale)issues.push("对照报价存在差异或已过期，请先在物料报价中复核。");
 const short=`<div class="rowbetween mb"><div><h3>${esc(S.job.info.title)}</h3><p class="muted">${S.job.points.length} 个点位 · ${printList().length} 款印件</p></div><div><h2>${money(S.bill.gross)}</h2>${v?`<small>较 V${v}   ${Number(d.diff)>=0?'+':''}${money(d.diff)}</small>`:''}</div></div>`;
 if(issues.length)return modal("开工前还要处理",short+`<div class="stack">${issues.map(i=>box(i,"warn")).join("")}${S.audit.stale?diffList(S.audit.trigger,"触发重新核对的明细"):""}</div>`,
 (S.audit.stale||S.audit.issues)?pageBtn("cost","物料报价","receipt")+btnExport("quote","导出新明细")+btn("重新核对","audit","clipboard","primary"):
 pageBtn("cost","物料报价","receipt")+pageBtn("layout","核对点位","plan")+(S.warnings.some(s=>s.includes("占位示意"))?pageBtn("print","补充定稿","printer","primary"):S.bill.left<0?btn("比较预算方案","options","wand","primary"):btn("编辑需求","brief","edit","primary")));
 modal(v?`确认执行版 V${v+1}`:"确认方案并开工",short+(v?deltaInfo(d)+box(`${d.keep.length} 个未变点位将沿用记录。旧打卡链接失效，请重新发放。已下载的旧稿需自行通知停用。`,"warn"):box("确认后生成带版本号的印刷包和施工单。后续修改会另存为草稿。"))+
 `${(S.reminders||[]).map(s=>box(s)).join("")}
 <form id="releaseForm" class="stack mt">
 ${field("项目负责人","who",localStorage.getItem("cj-supervisor")||"",'required maxlength="20" placeholder="姓名或工号"')}
 ${area("确认依据","note","",S.demo?"例如，本机方案演练":"记录客户确认的时间、方式或单号，供内部追溯",2,'required maxlength="160"')}
 <label class="check"><input type="checkbox" name="confirm" required>${S.demo?"当前为示例，我已核对示例尺寸、报价和印刷校样，仅用于演练。":"我已核对净尺寸、点位、单价、印刷校样并取得客户确认。"}</label>
 </form>`,btn("取消","close")+btn("生成执行版 V"+(v+1),"publishNow","check","primary"),"mid")
}
function versions(){
 if(isSite())return siteVersions();
 if(isPress())return printVersions();
 modal("版本与记录",`<div class="stack">${S.pending?box("当前有未确认的草稿，现场只使用已确认的执行版。"):""}
 ${S.versions.map(v=>`<section class="version"><div class="rowbetween wrap"><h3>执行版 V${v.version}</h3><small>${esc(minute(v.created))} · ${esc(v.by)}</small></div><p class="mt8">${esc(v.note)}</p><div class="actions mt12">
 ${btnExport("proposal","客户提案",v.version,"small")}${btnExport("quote","物料报价",v.version,"small")}${btnExport("report","进度表",v.version,"small")}${v.version===S.version&&(v.delta.prints.length||v.delta.stop.length||v.delta.reduced?.length)?btnExport("delta",v.version>1?"改版通知与增改":"印刷全套",v.version,"small"):""}</div><details class="mt12"><summary>变更清单</summary>${deltaInfo(v.delta)}</details></section>`).join("")}
 <h3>项目动态</h3>${eventsMarkup(S.events)}</div>`,btn("关闭","close"),"mid")
}
async function downloadUrl(path){
 const response=await request(path,null,{},true);
 const name=decodeURIComponent((response.headers.get("Content-Disposition")||"").split("''").pop()||"场记文件");
 const link=Object.assign(document.createElement("a"),{href:URL.createObjectURL(await response.blob()),download:name});
 document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),60000);
 if(!$("#modal").open)toast("已生成 "+name)
}
function projects(){
 modal("活动项目",`<div class="stack">
 ${entryShortcuts()}${S.enquiries.length?enquiryList():""}${S.projects.map(p=>`<div class="projectRow"><button class="grow" data-action="switch" data-id="${p.id}" ${p.archived?'disabled':''}><div class="row wrap"><b>${esc(p.title)}</b>${p.demo?pill('示例'):''}${p.archived?pill("已归档"):p.id===S.id?pill("当前","approved"):""}</div><div class="subline">${p.mode==="site"?"施工单 · ":p.mode==="press"?"印单 · ":""}${esc(p.day||"日期未定")}${p.mode==="press"?"":" · "+esc(p.venue||"场地待定")}</div></button>
 ${btn(p.archived?"恢复":"归档","archive",p.archived?"undo":"archive","light small",`data-id="${p.id}"`)}</div>`).join('')}
 <div class="actions">${btn("版本记录","versions","history","small")}${btn("本机备份","backup","tray","small")}<a class="btn small" href="/help" target="_blank">使用帮助</a>${btn("退出工作台","endDesk","","small light")}</div></div>`,btn("新建项目","new","plus","primary"))
}
Object.assign(actions,{
 go:d=>openPage(d.page),
 switch:async d=>{await loadState(d.id,"home",true)},
 undo:async()=>{if(undoJob&&S.rev===undoJob.rev)await saveJob(undoJob.job,"撤销上次草稿修改","已恢复上次草稿",false)},
 projects,versions,publish,
 endDesk:()=>modal("退出这台电脑上的工作台？",box("所有项目的打卡链接会失效。请先确认工人都拿到了提交回执，其他页面没有未保存的编辑。已保存的项目留在本机。","warn"),btn("继续工作","close")+btn("结束本机服务","endNow","","danger")),
 endNow:async()=>{
  await request("/api/shutdown",{confirm:true});clearInterval(watchId);closeModal();
  $("#rail").innerHTML="";$("#top").innerHTML="";$("#content").innerHTML='<section class="card empty"><h2>正在关闭场记</h2><p>可以关闭本页。下次双击“启动场记.cmd”继续工作。</p></section>'
 },
 archive:async d=>{
  const p=S.projects.find(p=>p.id===d.id);
  if(!p.archived&&!confirm(`归档“${p.title}”并关闭现有打卡入口？数据会保留，可在全部项目中恢复。`))return;
  await request("/api/archive",{pid:p.id,rev:p.rev});closeModal();
  const all=await request("/api/projects");
  await loadState(p.archived?p.id:(all.find(j=>j.id===S.id&&!j.archived)||all.find(j=>!j.archived)||p).id,"home",true)
 },
 hero:d=>{hero=d.mode;if($("#modal").open)$("#modal .mbody").innerHTML=heroInner(true);else $("#overviewVisual").innerHTML=heroInner()},
 enlarge:()=>modal("布置预览",heroInner(true),"","full"),
 mapTo:d=>orderDetail(d.code),
 download:d=>downloadUrl(url("export",{kind:d.kind,v:d.v||0})),
 publishNow:async()=>{
  const input=formValues("#releaseForm");
  await post("publish",{who:input.who,note:input.note,confirm:input.confirm==="on"});
  localStorage.setItem("cj-supervisor",input.who);undoJob=null;
  await updated(isSite()?(S.job.schedule?.archive?"已建立资料复核版，仅供内部复盘。":"已确认施工单，可分派施工任务。"):isPress()?"已确认印单，可下载生产包。":`执行版 V${S.version+1} 已就绪，可以下载生产包和分派施工任务。`,isPress()?"print":"field")
 },
 backup:()=>modal("本机备份",`<p>生成当前所有项目的完整副本，包含历史版本、报价、设计稿和施工照片。保存在工作台目录的 <b>state / backups</b> 内。</p>
 <div class="mt">${box("只在授权电脑上保管备份。不要将工作目录或备份当作客户交付包。","warn")}</div>`,btn("取消","close")+btn("生成备份","confirmBackup","tray","primary")),
 confirmBackup:async()=>{const r=await post("backup");modal("备份已保存",box("完整性检查通过","good")+`<p class="mt">state/backups/${esc(r.name)}</p>`,btn("完成","close","","primary"))}
});
window.addEventListener('popstate',()=>{closeModal();start()});
start();

// An editable customer-facing summary is intentionally separate from the internal intake.
actions.proposal=()=>{
 const i=S.job.info;
 modal("编辑客户提案",`<form id="proposalText" class="stack">
 <div class="rowbetween wrap"><h3>${esc(i.title)}</h3>${versionBadge()}</div>
 ${field("提案署名（选填）","company",i.company||"",'maxlength="28" placeholder="团队或公司名称，留空显示场记"')}
 ${area("布置思路（选填，留空按点位自动生成）","statement",i.statement||"",S.autoText,4,'maxlength="108"')}
 <small>自动文案随方案更新。自己填写的文字需要在改版时复核。</small>
 ${area("报价范围（选填）","scope",i.scope||"","例如，报价含运输及当日搭撤，场租、音响和展品由主办方提供。",3,'maxlength="58"')}
 ${box("对外版包括活动名称、日期、场地、布置图和明细报价。不会放入客户原话、内部备注、场地原照、设计源稿或施工照片。")}
 </form>`,btn("取消","close")+btn("保存文案","proposalSave","check")+btn("保存并导出","proposalDownload","download","primary"),"mid")
};
async function saveText(download){
 const f=formValues("#proposalText"),job=copy(S.job);Object.assign(job.info,f);
 await saveJob(job,"调整对外提案文案");
 if(download)await downloadUrl(url("export",{kind:"proposal"}))
}
actions.proposalSave=()=>saveText(false);
actions.proposalDownload=()=>saveText(true);

