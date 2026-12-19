"use strict";
// Home view joins the estimate, artwork and live evidence by stable ID. No prices are recomputed here.
let orderTab="all",orderSearch="";
const isPress=()=>S.job.info.mode==="press";
const itemsOf=job=>[...job.points,...(job.batches||[])];
const printCode=p=>p.kind==="batch"?p.id:p.id+"-P";
const printQty=(job,p)=>!p.art||priceRow(job,p,true).supply?0:(p.qty||1)*(priceRow(job,p,true).once?1:job.info.sessions);
const argsFor=id=>`data-code="${esc(id)}"`;
const findBatch=(job,id)=>(job?.batches||[]).find(p=>p.id===id);
const receiptFor=id=>Object.hasOwn(S.receipts,id)?S.receipts[id]:{};
const homeRows=()=>[...itemsOf(S.job),...S.job.services.map(s=>({...s,kind:"service"}))];
const entryShortcuts=()=>`<div class="entryShortcuts"><span>已有文件可直接开始</span><div class="actions">${btn("客户采购清单","listInput","file","small dark")}${btn("核对供应商表","ledger","receipt","small")}${btn("只做印单","newPrint","printer","small")}${btn("已有点位表","newSite","clipboard","small")}</div></div>`;
const enquiryList=()=>`<h3>待补询价</h3>${S.enquiries.map(e=>`<button class="leadRow" data-action="resumeLead" data-id="${e.id}"><div class="grow"><b>${esc(e.body.title||e.body.client||e.body.notes.slice(0,32)||"待补活动资料")}</b>
 <small>${esc(minute(e.updated))} · ${esc(e.body.venue||"场地待定")}${e.body.photo?" · 照片":""}${e.body.plan?" · 底图":""}</small></div><span>继续补充</span>${icon("right",16)}</button>`).join("")}`;
Object.assign(actions,{
 leads:()=>modal("需求收件箱",`<div class="stack">${enquiryList()}${box("资料齐全后生成方案，询价会转到活动项目，所附原照和底图一并保留。")}</div>`,btn("新建活动","new","plus","primary")),
 resumeLead:d=>briefForm(true,S.enquiries.find(e=>e.id===d.id)),
 saveEnquiry:async()=>{
  const values=Object.fromEntries(new FormData($("#briefForm"))),uploads={};
  for(const [id,k] of [["venuePhoto","photo"],["venuePlan","plan"]]){
   const f=$("#"+id).files[0];if(f)uploads[k]=await readFile(f);
   if(values["remove-"+id])values["remove-"+k]=true
  }
  await request("/api/intake",{enquiry:briefDraft.enquiry,values,uploads});
  await updated("已保存在待补询价，尚未计价。");
  actions.leads()
 }
});
function diffList(rows,title="报价明细变化"){
 if(!rows?.length)return "";
 return `<details class="lineDiff"><summary>${esc(title)} · ${rows.length} 行</summary><div>${rows.map(r=>`<p><b>${esc(r.code)}</b> ${r.changes.map(c=>`${esc(c.label)}　${esc(c.before||"—")} → ${esc(c.after||"—")}`).join("　 /　")}</p>`).join("")}</div></details>`
}
function quoteChanges(res){
 if(isPress()||!res.lines?.length)return "";
 const note=Number(res.delta.diff)===0?"总价没变，明细有变化。":"报价明细有变化。";
 return (S.audit.issues!=null?box(note+"保存后旧回签将过期。请导出新明细，取得新回签后重新核对。","warn"):
  (Number(res.delta.diff)===0?box(note+"请在定稿前核对规格与数量。"):""))+diffList(res.lines)
}
function orderStrip(){
 const i=S.job.info;
 const lead=i.goal||i.audience?`<b>${esc(i.audience||"活动目标")}</b>${i.goal?`<span>${esc(i.goal)}</span>`:""}`:`<span>来宾和活动目标待补充</span>`;
 return `<div class="orderPurpose"><button data-action="brief" title="编辑活动目标">${icon("people",17)}${lead}</button>
 ${S.enquiries.length?btn("待补询价 "+S.enquiries.length,"leads","file","small text"):btn("版本记录","versions","history","small text")}</div>`
}
function orderBlock(){
 const j=S.job,lots=j.batches||[],n=printList().length;
 const line=isPress()?`${n} 款印件 · ${lots.reduce((sum,p)=>sum+p.qty,0)} 份`:
  [j.points.length+" 个点位",...(lots.length?[lots.length+" 批物料"]:[]),j.services.length+" 项服务",n+" 款印件"].join(" · ");
 return `<section id="order" class="card">
 <div class="orderHead"><div><h2>${isPress()?"印单与交接":"整单清单"}</h2><p>${line}</p></div><div class="actions">
 ${isPress()?btnExport("sizes","尺寸表",0,"small"):btn("核对来表","audit","receipt","small light")}
 ${isPress()?btn("导入稿件","independentBatch","upload","small dark"):btn("添加批量物料","newLot","plus","small")}</div></div>
 <div class="orderTools"><div class="orderTabs">${[["all","全部"],["todo","待处理"],...(isPress()?[]:[["art","关联画面"],["logistics","批次与服务"]])].map(([key,title])=>`<button data-action="orderTab" data-tab="${key}" aria-pressed="${orderTab===key}">${title}</button>`).join("")}</div>
 <label class="search">${icon("search",17)}<input type="search" id="orderSearch" aria-label="查找整单" placeholder="编号、物料、班组" value="${esc(orderSearch)}"></label></div>
 <div id="orderRows">${orderRows()}</div>
 <div class="orderFoot"><span>${isPress()?"按本版总份数安排生产，到货另记。":"选中一行，查看费用、画面和现场依据。"}</span>${isPress()?goLink("print","看校样"):goLink("cost","共 "+S.bill.rows.length+" 行计价明细")}</div></section>`
}
function rowData(p,rows){
 const service=p.kind==="service",lot=p.kind==="batch",key=p.id;
 const part=rows.filter(r=>r.id===key||(!lot&&!service&&r.site===key));
 const r=p.art?priceRow(S.job,p,true):null,qty=printQty(S.job,p);
 const qtyLabel=qty?printCode(p)+" × "+qty:r?.supply||"无需印刷";
 const size=lot?`${p.qty} 份 · ${p.target||"交付处未填"}`:service?`${p.qty} ${p.unit} × ${part[0].times} 场`:`${p.team} · ${p.w} × ${p.d} mm`;
 const about=(lot?p.rate.material:service?p.material:part.map(r=>r.name).join("、"))||"";
 const amount=part.reduce((n,r)=>n+Math.round(Number(r.gross)*100),0)/100;
 const search=[p.id,p.name,p.team,p.art?.text,p.art?.file,about,size,qtyLabel,...part.flatMap(x=>[x.id,x.material,x.supply])].join(" ").toLowerCase();
 const mark=orderStatus(p);
 return {p,service,lot,part,amount,size,about,qty,qtyLabel,search,mark}
}
function orderStatus(p){
 const k=p.id,problem=!!S.audit.trigger?.some(r=>r.code===k||r.code===printCode(p));
 if(p.kind==="service")return {label:p.once?"全单一次":S.job.info.sessions>1?"按场计费":"全场服务",pending:problem};
 const batch=p.kind==="batch";
 if(!S.version)return {label:batch?"待定稿":"待开工",pending:problem||batch&&!p.art.source};
 if(batch){
  const current=findBatch(S.execution,k);
  if(!current||!S.delta.keepReceipts.includes(k))return {label:"改版待核",style:"peach",pending:true};
  const t=receiptFor(k),n=t.total||0;
  const closed=n===current.qty;
  return {label:`${n>current.qty?"超收":closed?"收齐":"实收"} ${n}/${current.qty}`,style:n>current.qty?"issue":closed?"approved":"review",pending:!closed||p.qty!==current.qty||problem,prior:p.qty!==current.qty}
 }
 if(!S.delta.keep.includes(k))return {label:S.delta.added.includes(k)?"新增待确认":"改后需复验",style:"peach",pending:true};
 const state=S.tasks[k]?.status||"absent";
 return {label:states[state],style:state,pending:state!=="approved"||problem}
}
function orderRows(){
 const q=orderSearch.trim().toLowerCase(),all=homeRows();
 const data=all.map(p=>rowData(p,S.bill.rows)).filter(r=>r.search.includes(q)&&
   (orderTab==="all"||orderTab==="todo"&&r.mark.pending||orderTab==="art"&&r.p.art||orderTab==="logistics"&&(r.service||r.lot)));
 if(!data.length)return `<div class="empty">${!all.length?"先选择尺寸表和对应稿件，保留原文件编号。":q?"没有找到匹配项。":orderTab==="todo"?"本筛选下暂无待处理项。草稿仍需人工核对。":"本单没有这类项目。"}</div>`;
 return `<div class="orderList ${isPress()?"printing":""}"><div class="orderRow orderHeader"><span>编号与名称</span><span>物料与安排</span>${isPress()?"":"<span>含税小计</span>"}<span>画面与份数</span><span>${S.version?"执行 V"+S.version:"现场 / 交接"}</span><span></span></div>
 ${data.map(({p,part,about,size,amount,qty,qtyLabel,mark})=>`<button class="orderRow" data-action="orderDetail" ${argsFor(p.id)}>
 <span class="idCell"><i>${esc(p.id)}</i><b>${esc(p.name)}</b></span>
 <span class="aboutCell"><span>${esc(about)}</span><small>${esc(size)}</small></span>${isPress()?"":`<strong>${money(amount)}</strong>`}
 <span class="linkedArtwork ${qty?"":"muted"}">${qty?icon("printer",15):""}${esc(qtyLabel)}</span>
 <span class="markCell">${pill(mark.label,mark.style)}</span>${icon("right",16)}</button>`).join("")}</div>`
}
function bindOrder(){
 $("#orderSearch").oninput=e=>{orderSearch=e.target.value;$("#orderRows").innerHTML=orderRows()}
}
actions.orderTab=d=>{
 orderTab=d.tab;
 document.querySelectorAll(".orderTabs button").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.tab===orderTab)));
 $("#orderRows").innerHTML=orderRows()
};

function orderDetail(id){
 const p=homeRows().find(p=>p.id===id);
 if(!p)throw Error("当前草稿已移除此项，请刷新查看");
 const {service,lot,part,amount,mark,qtyLabel}=rowData(p,S.bill.rows),a=p.art,t=S.tasks[id],live=S.version;
 const actionArgs=argsFor(id),onSite=S.execution?.points.some(item=>item.id===id);
 const pricePanel=isPress()?"":`<section class="linkSection"><div class="rowbetween"><h3>含税小计</h3><h2>${money(amount)}</h2></div>
 ${part.map(r=>`<button class="itemCalc" data-action="oneRate" ${argsFor(r.id)}><div class="grow"><b>${esc(r.name)}　${esc(r.id)}</b>
 <small>${esc(r.material)}${r.w?` · ${r.w} × ${r.h} mm`:""} · ${r.qty} × ${r.times} 场</small>
 <small>${r.measure} ${esc(r.unit)} × ${money(r.price)} ${r.mode}　${r.mode==="含税"?"其中税额":"另计税额"} ${money(r.vat)}（${r.tax}%）</small></div>
 <b>${money(r.gross)}</b>${icon("edit",15)}</button>`).join("")}</section>`;
 const image=a&&priceRow(S.job,p,true).supply&&!a.source?box(qtyLabel+" · 未附实际稿件，不送印。验收按实物核对。"+(lot?"":"如需照片对照，请在点位中上传参考图。")):a?`<div class="itemProof"><img src="${imgProof(id)}" alt="${esc(printCode(p))} 校样"><div class="grow">
 <h3>${esc(qtyLabel)}${priceRow(S.job,p,true).supply?" · 不送印":""}</h3><p>${a.w} × ${a.h} mm · 出血 ${a.b} mm</p>
 <small>${esc(a.file||a.text)} · ${esc(priceRow(S.job,p,true).material)}</small>
 <div class="actions mt8">${btn("查看与换稿","artEdit","printer","small",actionArgs)}${btn("下载校样","proofFile","download","small light",actionArgs)}</div></div></div>`:"";
 const location=service?`<div class="stack">${box("此项按整单核算，无独立安装点。"+(S.handover?.gate?"现有交底的卸货地点为 "+S.handover.gate:"进场运输请另核装卸和集合地点。"))}</div>`:lot?
    `<div class="rowbetween wrap"><div><h3>本单共 ${p.qty} 份</h3><p>${esc(p.target||"交付处未填写")} · 按总份数交接，不另乘场次</p></div>${btn("编辑批次","editLot","edit","small",actionArgs)}</div>`:
    `<div class="linkMap"><div>${drawMap(S.job,{uid:"related",active:id})}</div><div class="stack"><h3>${esc(p.team)}</h3><p>左距 ${p.x} mm · 上距 ${p.y} mm<br>${spec(p)}</p>${p.note?`<p>${esc(p.note)}</p>`:""}${btn("在图上调整","jumpPoint","plan","small",actionArgs)}</div></div>`;
 const evidence=service?(isPress()?"":btn("查看进撤场交底","coordinate","calendar","small")):
  lot?lotDetail(p):
  onSite?`<div class="linkEvidence">${t?.photo?`<img alt="已交照片" src="${crewQuery(id,t.photo)}">`:""}<div class="grow"><div class="row wrap"><b>现场 V${live}</b>${badge(t?.status)}</div>
  <p>${esc([t?.reviewer||t?.worker,t?.decision||t?.note||t?.hints?.join(" · ")].filter(Boolean).join(" · ")||"等待现场记录")}</p>
  ${S.delta.changed.includes(id)?box("草稿已改动，当前照片属于原执行版。新版确认后须重新打卡。","warn"):""}</div>${btn("验收记录","review","clipboard","small",actionArgs)}</div>`:
  box(live?"该点位还未下发，确认改版后可打卡。":"核对后确认开工，师傅将按同一个编号提交照片。");
 modal(id+" · "+p.name,`<div class="stack">${location}${pricePanel}${image}${evidence}</div>`,
 btn("返回整单","close")+(isPress()?"":btn("交付文件","deliver","tray","primary")),"mid")
}
function deliver(){
 const v=S.version,active=!!v,nowLabel=stageTitle(),update=S.versions[0]?.delta;
 const section=(title,desc,buttons)=>`<section class="toGroup"><div><h3>${title}</h3><p>${esc(desc)}</p></div><div class="actions">${buttons}</div></section>`;
 modal("交付文件",`<div class="stack">${inReview()?box("有修改尚未确认。客户文件用当前草稿，现场仍执行 V"+v+"。定稿前不重复下单。","warn"):""}
 ${S.audit.stale||S.audit.issues?box("报价对照未完成，发出前请先复核。","warn"):""}
 ${section("给客户",nowLabel+" · 布置、点位、示意与报价，不含内部原话和现场照片",btn("编辑文案","proposal","edit","small")+btnExport("proposal","提案 PDF",0,"small"))}
 ${section("给核价人",nowLabel+" · 逐行计价和税额，可供 Excel 打开",btnExport("quote","报价明细",0,"small")+btn("核对回签","audit","clipboard","small"))}
 ${section("给印厂",S.pending?"先核尺寸与校样，确认后再按版生产。":`V${v} · 全套为总量，追加前先确认已印数。`,
 btnExport("sizes","尺寸表",0,"small")+(S.pending?pageBtn("print","看校样","printer","small"):((v>1&&(update.prints.length||update.stop.length||update.reduced?.length))?btnExport("delta","改版包",v,"small"):"")+(printList().length?btnExport("press","全套生产包",v,"small"):"")))}
 ${section("给施工和验收组",active?"V"+v+" · 现场交底、任务与实际进度，不含报价":"确认执行版后可分派和打卡。",
 active?btn("打卡入口","share","qr","small")+btnExport("tasks","施工清单",v,"small")+btnExport("report","进度 PDF",v,"small")+(S.execution.batches?.length?btnExport("received","实收清单",v,"small"):""):btn("填写现场交底","coordinate","calendar","small"))}
 </div>`,btn("版本记录","versions","history")+btn("完成","close","","primary"),"mid")
}
Object.assign(actions,{
 orderDetail:d=>orderDetail(d.code),jumpPoint:d=>{activePoint=d.code;layoutAction="move";openPage("layout")},deliver
});
function lotDetail(p){
 const cur=findBatch(S.execution,p.id);
 if(!cur)return box("确认版本后按实际到货数登记，可分批签收。");
 const n=receiptFor(p.id).total||0;
 return `<div class="linkEvidence"><div class="grow"><h3>V${S.version}　实收 ${n} / ${cur.qty} 份</h3>
 <p>${esc(cur.target||"交付处待定")} · ${n>cur.qty?"超收 "+(n-cur.qty)+" 份，请核实":n===cur.qty?"已收齐":"还有 "+(cur.qty-n)+" 份未交齐"}</p>
 ${S.pending&&!S.delta.keepReceipts.includes(p.id)?box("交付要求或画面有变，原版收货记录不跨版沿用。","warn"):""}</div>
 ${btn("登记与历史","openReceipt","clipboard","small",argsFor(p.id))}</div>`
}
let lotSource=null;
function lotForm(id="",draft=null){
 let n=1;const all=homeRows(),defaultID=()=>"M"+String(n).padStart(2,"0");
 while(all.some(p=>p.id.toUpperCase()===defaultID()))n++;
 const p=draft||findBatch(S.job,id)||{id:defaultID(),name:"",target:"",qty:"",rate:{material:"",price:"",mode:"含税",tax:""},art:{w:"",h:"",b:3}};
 const r=p.rate,a=p.art;lotSource=draft?.art||null;
 modal(id?"编辑物料批次":"添加批量物料",`<form class="stack" id="lotForm">${box("适合折页、胸卡、手册等。每个编号对应一款单面稿，按整单总份数计价和交接，不增加安装点位。")}
 <div class="formgrid three">
 ${field("原编号","id",p.id,'required maxlength="30" '+(id?"readonly":""))}
 ${field("物料名称","name",p.name,'required maxlength="30" placeholder="活动折页"')}
 ${field("交付位置","target",p.target,isPress()?'maxlength="32"':'required maxlength="32" placeholder="签到处"')}
 ${mm("整单总份数","qty",p.qty,1,1000000)}
 ${field("材质 / 工艺","material",r.material,'required maxlength="42" placeholder="如 157g 铜版纸"')}
 ${mm("出血 mm","b",a.b,1,10)}
 ${mm("展开宽 mm","w",a.w,30,5000)}
 ${mm("展开高 mm","h",a.h,30,5000)}
 ${isPress()?"":select("来源","supply",r.supply||"",{"":"本单制作","客户自备":"客户自备","场地提供":"场地提供"})}</div>
 ${isPress()?"":`<div class="formgrid three" id="lotPrices">
 ${field("每份单价（元）","price",r.price,'min="0" step=".01" required',"number")}
 ${select("口径","mode",r.mode,{"含税":"已含税","未税":"未含税"})}
 ${field("税率（%）","tax",r.tax,'min="0" max="100" step=".01" required',"number")}</div>`}
 ${uploadBox("定稿（可后补，单页 PDF / PNG / JPG）","lotFile",".pdf,.jpg,.jpeg,.png",!!a.source)}
 ${specPolicy(a)}
 ${a.source?`<small>现有稿件　${esc(a.file)}</small>`:box("未上传文件时仅生成排版占位示意，正式印刷须换入实际定稿。","warn")}
 </form>`,
 (id?btn("移除批次","removeLot","trash","danger left",argsFor(id)):"")+btn("取消","close")+btn("检查并预览","saveLot","check","primary",argsFor(id)),"mid");
 if(!isPress()){
  const input=$("#lotForm [name=supply]");
  const toggle=()=>{const off=!!input.value;$("#lotPrices").hidden=off;$("#lotPrices").querySelectorAll("select,input").forEach(el=>el.disabled=off)};
  input.onchange=toggle;toggle()
 }
}
Object.assign(actions,{
 newLot:()=>lotForm(),editLot:d=>lotForm(d.code),lotBack:()=>lotForm(previewJob.lot,previewJob.batchDraft),
 removeLot:async d=>{
  const job=copy(S.job);job.batches=job.batches.filter(p=>p.id!==d.code);
  applyPreview(await post("check",{job}),"移除批次 "+d.code,"lotBack");previewJob.lot=d.code
 },
 saveLot:async d=>{
  const job=copy(S.job),data=formValues("#lotForm"),current=findBatch(job,d.code),art={...(lotSource||current?.art),w:+data.w,h:+data.h,b:+data.b,text:current?.art?.text||data.name};
  const id=data.id.trim();
  if(!current&&homeRows().some(p=>p.id===id))throw Error("此编号已占用，请改用其他编号");
  if(data["remove-lotFile"]){art.file="";art.source=""}
  const f=$("#lotFile").files[0];
  if(data["remove-lotFile"]&&!f){art.minPpi=300;art.ppiNote=""}else applyPolicy(art,!!f);
  if(f){art.source=(await post("upload",{purpose:"design",file:await readFile(f)})).key;art.file=f.name}
  const item={id,name:data.name,kind:"batch",target:data.target,qty:+data.qty,art,
   rate:{supply:data.supply||"",material:data.material,price:data.price||"0",mode:data.mode||"含税",tax:data.tax||"0"}};
  job.batches??=[];
  if(current)Object.assign(current,item);else job.batches.push(item);
  applyPreview(await post("check",{job}),(current?"更新":"新增")+"物料批次 "+id,"lotBack");previewJob.lot=d.code;previewJob.batchDraft=findBatch(previewJob.job,id)
 }
});

async function openReceipt(code){
 const p=findBatch(S.execution,code),v=S.version;
 if(!p)throw Error("请先确认这一批次");
 const history=await request(url("receipts",{code})),last=history.find(e=>e.version===v)||{};
 const total=last.total||0,remain=p.qty-total;
 modal("收货登记 · "+code,`<div class="stack"><div class="rowbetween wrap"><div><h3>V${v} · ${esc(p.name)}</h3><p>${esc(p.target||"交付处未填写")} · ${esc(p.rate.material)}</p></div>
 <h2>${total} / ${p.qty} 份</h2></div>
 ${box((remain>0?"还缺 "+remain+" 份。":remain<0?"超收 "+(-remain)+" 份，需核实。":"已收齐。")+"登记只更新实收数，不改变订单金额和送印份数。",remain<0?"warn":"hint")}
 <form id="receiveForm" class="stack"><div class="formgrid three">
 ${select("操作","mode",remain>0?"add":"correct",{add:"追加本次到货",correct:"更正累计实收"})}
 ${mm(remain>0?"本次到货份数":"更正后累计份数","qty","",remain>0?1:0,10000000)}
 ${field("经手人","by",localStorage.getItem("cj-supervisor")||"",'required maxlength="20"')}</div>
 ${field("收货依据或更正原因","note","",'required maxlength="120" placeholder="送货单号、交接人或核实依据"')}</form>
 <h3>收货历史</h3><div class="events">${history.map(e=>`<div><i></i><span><b>V${e.version} · ${e.fromVersion?"沿用 V"+e.fromVersion:e.correction?"更正":"收到 "+e.delta+" 份"}</b> · 累计 ${e.total} 份　${esc(e.by)}<small>${esc(e.note)}　${esc(minute(e.at))}</small></span></div>`).join("")||"<p>未登记收货</p>"}</div></div>`,
 btn("关闭","close")+btnExport("received","实收清单",v)+btn("登记","saveReceipt","check","primary",argsFor(code)+` data-seq="${last.seq||0}" data-v="${v}"`),"mid");
 $("#receiveForm [name=mode]").onchange=e=>{
  const input=$("#receiveForm [name=qty]"),fix=e.target.value==="correct";
  input.previousElementSibling.textContent=fix?"更正后累计份数":"本次到货份数";
  input.min=fix?0:1;input.value=""
 }
}
Object.assign(actions,{
 openReceipt:d=>openReceipt(d.code),
 saveReceipt:async d=>{
  const f=formValues("#receiveForm"),correction=f.mode==="correct";
  await post("receive",{v:+d.v,code:d.code,seq:+d.seq,qty:+f.qty,by:f.by,note:f.note,correction});
  await updated("实收记录已更新");if(page==="home"&&findBatch(S.job,d.code))orderDetail(d.code)
 }
});
function printOrderPage(){
 const i=S.job.info;
 $("#content").innerHTML=head(i.title,
 `<span>独立印单</span><span>${esc(i.day?"交付 "+i.day:"交付日待定")}</span><span>${esc(i.client||"客户待定")}</span>`,
 btn("印单资料","printInfo","edit")+pageBtn("print","看校样与出稿","printer","dark"),versionBadge())+
 `<div class="card pad mb">${productionControls()}${S.version&&S.execution.batches.length?`<div class="mt12 rowbetween wrap"><small>按执行版 V${S.version} 登记到货。选择下方批次查看收货差额。</small>${btnExport("received","导出实收",S.version,"small")}</div>`:""}</div>`+
 orderBlock()+`<div class="card pad mt"><div class="cardhead"><h2>最新动态</h2>${goLinkVersion()}</div>${eventsMarkup(S.events.slice(0,6))}</div>`;
 bindOrder()
}
function printForm(edit=false){
 const i=edit?S.job.info:{};
 modal(edit?"印单资料":"只做一笔印单",`<form class="stack" id="pressOrder">
 ${box("适合已拿到设计稿和尺寸表的订单。保留原编号，按份数直接交给印厂，无须填写场地或编制报价。")}
 ${field("印单名称","title",i.title||"",'required maxlength="32" placeholder="例如 冬日展会导视"')}
 <div class="formgrid">${field("客户（内部）","client",i.client||"",'maxlength="40"')}${field("交付日期","day",i.day||"","","date")}</div>
 ${edit?box("更换交付日期后需重新核对收货记录。","warn"):""}</form>`,
 btn("取消","close")+btn(edit?"预览更改":"建立印单并导入","startPrint","arrow","primary",`data-edit="${edit?1:0}"`))
}
function printBatchPreview(job){
 return `<div class="tablebox batchPreview"><table><thead><tr><th>编号</th><th>尺寸 mm</th><th>材质</th><th>份数</th><th>交付处</th></tr></thead><tbody>${job.batches.map(p=>`<tr><td>${esc(p.id)}</td><td>${p.art.w} × ${p.art.h}</td><td>${esc(p.rate.material)}</td><td>${p.qty}</td><td>${esc(p.target||"待定")}</td></tr>`).join("")}</tbody></table></div>`
}
function signPrintOrder(){
 if(!S.pending)return printVersions();
 const n=S.version+1;
 if(S.warnings.length)return modal("请先补齐稿件",S.warnings.map(s=>box(s,"warn")).join(""),btn("导入稿件","independentBatch","upload","primary"));
 modal("确认印单 V"+n,`<div class="stack">${(S.reminders||[]).map(s=>box(s,"warn")).join("")}${printBatchPreview(S.job)}${S.version?deltaInfo(S.delta):""}
 <form id="releaseForm" class="stack">${field("项目负责人","who",localStorage.getItem("cj-supervisor")||"",'required maxlength="20"')}
 ${field("签样依据","note","",'required maxlength="160" placeholder="确认日期、方式或签样单号"')}
 <label class="check"><input required type="checkbox" name="confirm">我已对照实际定稿确认尺寸、份数、出血、颜色和用料。</label></form></div>`,
 btn("取消","close")+btn("确认执行 V"+n,"publishNow","check","primary"),"mid")
}
function printVersions(){
 modal("印单版本与记录",`<div class="stack">${S.versions.map(v=>`<section class="version"><b>执行版 V${v.version} · ${esc(v.by)}</b>　${esc(minute(v.created))}<p>${esc(v.note)}</p>
 <div class="actions mt8">${btnExport("sizes","尺寸表",v.version,"small")}${btnExport("received","实收",v.version,"small")}</div>
 <details><summary>变更</summary>${deltaInfo(v.delta)}</details></section>`).join("")}${eventsMarkup(S.events)}</div>`,btn("完成","close","","primary"),"mid")
}
Object.assign(actions,{
 newPrint:()=>printForm(false),printInfo:()=>printForm(true),
 startPrint:async d=>{
  const f=formValues("#pressOrder");
  if(+d.edit){const job=copy(S.job);Object.assign(job.info,f);return applyPreview(await post("check",{job}),"更新印单资料","printInfo")}
  const r=await request("/api/printOrder",f);await loadState(r.id,"home",true);independentBatch()
 }
});

function previewOptions(res){
 return `<div class="budgetChoices"><div class="rowbetween wrap"><b>不改变原单，先比较可选方案</b>${btn("拟给客户的回复","draftOffer","file","small light")}</div>
 ${res.options.map((o,n)=>`<button data-action="previewOption" data-index="${n}"><div><b>${esc(o.title)}</b><small>${esc(o.note)}</small></div>
 <strong>${money(o.gross)}<small class="${o.left<0?"error":"green"}">${o.left<0?"仍超":"余"} ${money(Math.abs(o.left))}</small></strong>${icon("right",16)}</button>`).join("")}</div>`
}
function returnToPreview(prev){
 applyPreview(prev.view,prev.reason,prev.backAction);
 Object.assign(previewJob,prev)
}
Object.assign(actions,{
 previewOption:async d=>{
  const prev=previewJob;
  if(prev.id!==S.id||prev.rev!==S.rev)throw Error("项目已更新，请重新试算");
  const opt=prev.view.options[+d.index];
  const res=await post("check",{job:opt.job});
  applyPreview(res,"条件调整 · "+opt.title,"returnProposal");
  previewJob.prev=prev;
  $("#modal .mbody").insertAdjacentHTML("afterbegin",box(opt.title+"。"+opt.note,"warn"))
 },
 returnProposal:()=>returnToPreview(previewJob.prev),
 backOffer:()=>returnToPreview(previewJob),
 draftOffer:()=>{
  const res=previewJob.view,i=res.job.info,b=res.bill;
  const alternatives=res.options.map((o,n)=>{
   let condition=o.note;
   if(o.title.includes("运输"))condition="贵方另行安排并承担运输，另确认装卸和到场时间。";
   if(o.title.includes("减少到"))condition="同步减少对应物料。已下单部分的退改费用另核。";
   return `${n+1}. ${o.title}，含税 ${money(o.gross)}，${o.left<0?"仍超预算":"预算内余"} ${money(Math.abs(o.left))}。${condition}`
  });
  const msg=[`您好，《${i.title}》按 ${scaleText(i)} 试算，含税 ${money(b.gross)}，比 ${money(i.budget)} 的预算多 ${money(-b.left)}。可以一起比较以下做法。`,...alternatives,
  "您更希望保留规模，还是先控制总费用？确认范围后，我们再发更新的点位图和报价明细。"].join("\n");
  modal("给客户的回复草稿",`<div class="stack">${box(S.demo?"这是虚构市集和示例价格，仅供演练。":"请核准实际单价、运输及退改条件。文字可编辑，复制后由你决定是否发送。","warn")}
   ${area("只写客户需要决定的条件，未包含原始需求和内部记录","followup",msg,"",10)}
   <small id="copyState">复制不会更改项目或确认方案。</small></div>`,
   btn("返回试算","backOffer")+btn("复制回复","copyQuery","file","primary"),"mid")
 }
});
function receiptSummary(){
 const lots=S.execution?.batches||[];
 if(!lots.length)return "";
 return `<section class="card pad mb"><div class="cardhead"><h2>批量物料交接</h2>${btnExport("received","实收清单",S.version,"small")}</div>
 <div class="deliveries">${lots.map(p=>{const total=receiptFor(p.id).total||0,diff=p.qty-total;
 return `<button data-action="openReceipt" ${argsFor(p.id)}><b>${esc(p.id)} · ${esc(p.name)}</b><span>${esc(p.target)}　${total} / ${p.qty} 份</span>${pill(!diff?"已收齐":diff>0?"还缺 "+diff:"超收 "+(-diff),!diff?"approved":diff>0?"review":"issue")}${icon("right",16)}</button>`}).join("")}</div></section>`
}
