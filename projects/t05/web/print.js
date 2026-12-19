"use strict";
let printFilter="",artCode="";
function productionControls(){
 const v=S.version,delta=S.versions[0]?.delta,
  notice=v>1&&delta&&(delta.prints.length||delta.stop.length||delta.reduced?.length);
 if(!S.pending)return `<div class="rowbetween wrap mt"><div class="row">${icon("shield",19)}<span>按 V${v} 出稿。生产包内包含清单与原尺寸 PDF。</span></div>
 <div class="actions">${notice?btnExport("delta",delta.prints.length?"改版通知及增改 "+delta.prints.length+" 款":"下载减量或停印通知",v):""}${printList().length?btnExport("press","下载生产包",v,"primary"):""}</div></div>`;
 return `<div class="rowbetween wrap"><div class="grow">${box((v?"当前为草稿，现场仍使用 V"+v+"。":"")+ (isPress()?"请逐张核对校样。确认印单后可下载生产包。":"可先逐张检查校样。确认开工后，再打包下载印刷 PDF。"))}</div>${btn(v?"核对改版":isPress()?"确认印单":"确认开工","publish","check","primary")}</div>`
}
function gallery(){
 const items=printList().filter(p=>[printCode(p),p.name,p.art.text,p.art.file].join(" ").toLowerCase().includes(printFilter.toLowerCase().trim()));
 if(!items.length)return `<div class="empty span">没有匹配画面</div>`;
 return items.map(p=>`<button class="card printCard" data-action="artEdit" data-code="${p.id}">
 <div class="artThumb"><img loading="lazy" alt="${esc(printCode(p))} 画面预览" src="${imgProof(p.id)}">${S.version&&S.delta.prints.includes(printCode(p))?pill("有变更","peach"):""}</div>
 <div class="artCaption"><div class="rowbetween"><b>${esc(printCode(p))}</b><small>${p.art.source?"自带稿":"联动矢量"}</small></div>
 <div class="trunc">${esc(p.art.text)}</div><small>${p.art.w} × ${p.art.h} mm · 出血 ${p.art.b} mm</small>
 <small class="trunc">${esc(priceRow(S.job,p,true).material)} · ${printQty(S.job,p)} 份</small></div></button>`).join("")
}
function printPage(){
 const items=printList().length;
 const supplied=itemsOf(S.job).filter(p=>p.art&&priceRow(S.job,p,true).supply).map(printCode);
 $("#content").innerHTML=head("印刷出稿",`<span>${items} 款画面</span><span>成品 1:1</span><span>含出血与裁切线</span>`,
 btnExport("sizes","下载尺寸表")+(isPress()?btn("导入或替换","independentBatch","upload","dark"):btn("批量换稿","batch","upload","dark")),versionBadge())+
 (supplied.length?`<div class="mb">${box("客户或场地提供，不进生产包。请另核到货和安装。 "+supplied.join("、"))}</div>`:"")+
 productionControls()+
 (!S.pending&&S.version>1?`<div class="mt12">${box("全套按本版总量。增改包按上版全数完工计算，若已部分下单，请先对照改版通知核实已印数与停印项。","warn")}</div>`:"")+
 `<section class="proofTools rowbetween wrap"><label class="search">${icon("search",17)}<input id="printSearch" aria-label="搜索印件" value="${esc(printFilter)}" placeholder="编号或画面文字"></label>
 <div class="row">${btn("一键试印前检查","dpiLab","","small")}${btn("检查规格","quality","clipboard","small")}${isPress()?pageBtn("home","交接清单","clipboard","small"):btn("核对物料","rates","receipt","small")}</div></section>
 <div class="artGrid" id="gallery">${gallery()}</div>
 <p class="tipline">上传设计稿会替代联动排版。画面和原稿留在本机，导出后请按项目权限保管。RGB 样稿请与印厂核实颜色与拼接。</p>`;
 $("#printSearch").oninput=e=>{printFilter=e.target.value;$("#gallery").innerHTML=gallery()}
}
function artEdit(code){
 artCode=code;const p=spot(code),a=p.art,i=S.job.info;
 const lock=["sign","wall","board"].includes(p.kind);
 modal("画面与成品尺寸",`<div class="artEdit">
 <div><div class="largeArt"><img alt="印刷校样" src="${imgProof(p.id,0,{marks:1,large:1})}"></div>
 <div class="rowbetween wrap mt8"><small>当前版本 · 四边含工单与裁线</small>${btn("下载校样","proofFile","download","small light",`data-code="${p.id}"`)}</div></div>
 <form class="stack" id="artForm">
 <div class="rowbetween"><h2>${esc(printCode(p))} · ${esc(p.name)}</h2>${pill(a.source?"自带稿":"联动矢量","approved")}</div>
 <div class="formgrid three">${mm("成品宽 mm","w",a.w,30,5000)}${mm("成品高 mm","h",a.h,30,5000)}${mm("出血 mm","b",a.b,1,10)}</div>
 <small>${esc(priceRow(S.job,p,true).material)} · ${lock?"改宽高同步修改支架尺寸和报价。":"修改尺寸后重算相关物料。"}</small>
 ${field(a.source?"现场应核对的文字":"画面标题 / 现场核对文字","text",a.text,'required maxlength=32')}
 ${select("方向","arrow",a.arrow,arrows)}
 ${uploadBox("替换为自带稿（单页 PDF / PNG / JPG）","artFile",".pdf,.jpg,.jpeg,.png",a.source)}
 ${a.source?`<small>当前文件　${esc(a.file)}</small>`:""}
 ${specPolicy(a)}
 ${box("自带稿按文件原画面出稿，文字和方向只用于核对。比例应与成品或带出血尺寸一致。成品比例稿将居中扩边，位图和 PDF 内图片均检查最终尺寸的有效分辨率。PDF 请嵌入字体或转曲，合并透明图层。")}
 </form></div>`,
 btn("取消","close")+btn("保存并重算","saveArt","check","primary"),"big")
}
function adjustArt(p,sizes){
 Object.assign(p.art,sizes);
 if(["wall","sign","board"].includes(p.kind)){
  p.w=p.art.w;p.h=p.art.h
 }
}
async function saveArt(){
 const f=formValues("#artForm"),j=copy(S.job),p=itemsOf(j).find(p=>p.id===artCode);
 adjustArt(p,{w:+f.w,h:+f.h,b:+f.b,text:f.text,arrow:f.arrow});
 if(f["remove-artFile"]){p.art.file="";p.art.source=""}
 const file=$("#artFile").files[0];
 if(f["remove-artFile"]&&!file){p.art.minPpi=300;p.art.ppiNote=""}else applyPolicy(p.art,!!file);
 if(file){
  p.art.source=(await post("upload",{purpose:"design",file:await readFile(file)})).key;
  p.art.file=file.name
 }
 if(S.audit.issues!=null||isPress()){
  const res=await post("check",{job:j});
  if(res.lines.length||isPress())return applyPreview(res,printCode(p)+" 更新稿件与规格","backArt")
 }
 await saveJob(j,printCode(p)+" 更新稿件与规格","已生成新校样，并核对点位和计价尺寸。");
 artEdit(p.id)
}
async function quality(){
 const q=await request(url("quality"));
 modal("印前规格检查",`<div class="stack">${box("检查页面比例、尺寸、出血和图片分辨率。印刷色差、拼接、字体授权与裁切后构图需人工签样。")}
 <div class="tablebox"><table><thead><tr><th>编号</th><th>成品 mm</th><th>含出血 mm</th><th>材质</th><th>画质</th><th>份数</th></tr></thead><tbody>
 ${printList().map(p=>{
 const a=p.art;return `<tr><td><b>${esc(printCode(p))}</b></td><td>${a.w} × ${a.h}</td><td>${a.w+2*a.b} × ${a.h+2*a.b}</td><td>${esc(priceRow(S.job,p,true).material)}</td><td>${esc(q[printCode(p)])}</td><td>${printQty(S.job,p)}</td></tr>`}).join("")}</tbody></table></div></div>`,
 btnExport("sizes","导出尺寸表")+btn("完成","close","check","primary"),"big")
}
function batch(){
 modal("按尺寸表批量换稿",`<div class="stack">
 <p>下载尺寸表，在“设计稿”列填入文件名。保留这次需要更换的行，再选择对应设计稿。编号必须与点位画面或物料批次匹配。</p>
 <div>${btnExport("sizes","下载当前尺寸表",0,"small")}</div>
 ${uploadBox("尺寸表（CSV 或单张 Excel）","sizesFile",".csv,.xlsx,.xls")}
 <label class="input"><span>设计稿（可多选，单页 PDF / JPG / PNG）</span><input id="batchFiles" type="file" accept=".png,.jpg,.jpeg,.pdf" multiple></label>
 ${specPolicy()}<div id="batchProgress"></div>
 ${box("自动按编号核对尺寸、材质和文件名。材质需与价格表一致。若任一行不通过，整批不会替换当前画面。")}</div>`,
 btn("取消","close")+btn("检查并预览","batchCheck","check","primary"))
}
async function checkBatch(){
 const {data}=await readTable($("#sizesFile").files[0]);
 const files=[...$("#batchFiles").files];
 if(!files.length)throw Error("请同时选择对应的设计稿");
 if(files.reduce((sum,f)=>sum+f.size,0)>180000000)throw Error("本次文件超过 180 MB，请分批选择");
 const labels=["编号","设计稿","宽mm","高mm","出血mm","材质"];
 if(!data.length||labels.some((h,n)=>normalize(data[0][n])!==h))throw Error("表头请使用本项目的尺寸表格式");
 const j=copy(S.job),seen=new Set(),selected=new Set();
 const rows=data.slice(1).filter(r=>r.some(c=>normalize(c)));
 if(!rows.length||rows.length>300)throw Error("尺寸表应含 1 到 300 行");
 const queued=rows.map((r,n)=>{
  const [code,name,w,h,b,mat]=r.map(normalize);
  const p=itemsOf(j).find(a=>printCode(a)===code&&a.art);
  if(p&&priceRow(j,p,true).supply)throw Error(code+" 已标为自备，不参与出稿");
  if(!p||seen.has(code))throw Error("编号重复或不属于本项目，检查第 "+(n+2)+" 行");
  seen.add(code);
  if(mat!==normalize(priceRow(j,p,true).material))throw Error(code+" 材质不符，请先更新对应价格表");
  const file=files.find(f=>f.name===name);if(!file)throw Error(code+" 找不到 "+name);
  if([w,h,b].some(val=>!/^\d+$/.test(val)))throw Error(code+" 尺寸须为整数毫米");
  if(r[6]&&r[6]!== (p.kind==="batch"?p.target:p.id))throw Error(code+" 点位编号不一致");
  if(r[7]!==undefined&&+r[7]!==printQty(j,p))throw Error(code+" 份数与本项目数量不一致");
  applyPolicy(p.art,true);adjustArt(p,{w:+w,h:+h,b:+b,file:name});selected.add(file);
  return {p,file}
 });
 if(selected.size!==files.length)throw Error("选择了尺寸表外的文件，请移除多余稿件");
 const loaded=new Map();
 for(const [idx,{p,file}] of queued.entries()){
  $("#batchProgress").textContent=`正在导入 ${idx+1} / ${queued.length}  ·  ${p.id}`;
  if(!loaded.has(file))loaded.set(file,(await post("upload",{purpose:"design",file:await readFile(file)})).key);
  p.art.source=loaded.get(file)
 }
 const r=await post("check",{job:j});applyPreview(r,`批量换稿 ${queued.length} 款`,"batch")
}
Object.assign(actions,{artEdit:d=>artEdit(d.code),saveArt,quality,batch,batchCheck:checkBatch,
 proofFile:d=>downloadUrl(imgProof(d.code,0,{file:1}))});

function independentBatch(){
 const header="编号,设计稿,宽mm,高mm,出血mm,材质,交付处,份数";
 modal("按原编号导入印单",`<div class="stack">
 <p>首行使用下列列名，顺序可调整。交付处可留空，其余请按实际工单填写。编号和稿件文件名不要用 Excel 数值格式省略前导零。</p>
 <div class="rowbetween wrap"><small>${header}</small>${btn("空白模板","sizeTemplate","download","small")}</div>
 ${uploadBox("尺寸表（CSV 或单张 Excel）","sizesFile",".csv,.xlsx,.xls")}
 <label class="input"><span>稿件（多选单页 PDF / JPG / PNG）</span><input id="batchFiles" type="file" accept=".pdf,.png,.jpg,.jpeg" multiple></label>
 ${specPolicy()}<div id="batchProgress"></div>${box("同一编号会替换原稿和份数，未列出的编号继续保留。若要停用，请在整单清单内移除对应批次。数量指本单总份数。")}
 </div>`,btn("稍后再填","close")+btn("检查并预览","checkIndependent","check","primary"),"mid")
}
async function checkIndependent(){
 const {data}=await readTable($("#sizesFile").files[0]);
 const files=[...$("#batchFiles").files];
 if(!files.length)throw Error("请选择对应稿件");
 if(files.reduce((sum,f)=>sum+f.size,0)>180000000)throw Error("本次文件超过 180 MB，请分批导入");
 const headers=(data[0]||[]).map(k=>normalize(k).replaceAll("毫米","mm").replace(/[()（）\s]/g,"").toLowerCase());
 const names=[["编号","物料编号","稿件编号"],["设计稿","文件名","稿件","设计稿文件名"],["宽mm","成品宽mm","宽度mm"],
 ["高mm","成品高mm","高度mm"],["出血mm","出血量mm"],["材质","材料"],["交付处","点位","位置","交付位置"],["份数","数量","印量"]];
 const columns=names.map((labels,n)=>{
  const ids=headers.flatMap((h,i)=>labels.includes(h)?[i]:[]);
  if(ids.length>1)throw Error("表头重复，请核对 "+labels[0]);
  if(!ids.length&&n!==6)throw Error("缺少列 "+labels[0]+"，尺寸列名应标明毫米单位");
  return ids[0]
 });
 const job=copy(S.job),used=new Set(),seen=new Set(),entries=[];
 for(const [idx,r] of data.slice(1).entries()){
  if(!r.some(k=>normalize(k)))continue;
  const [code,name,w,h,b,material,target,qty]=columns.map(i=>i==null?"":normalize(r[i]));
  if(!code||seen.has(code.toLowerCase()))throw Error("请核对第 "+(idx+2)+" 行，编号重复或为空");
  seen.add(code.toLowerCase());
  if([w,h,b,qty].some(x=>!/^\d+$/.test(x)||+x<1)||!material)throw Error(code+" 请填入材质、整数毫米尺寸、出血和份数");
  const matches=files.filter(f=>normalize(f.name)===name);
  if(matches.length!==1)throw Error(code+" 无法唯一对应文件 "+name);
  const file=matches[0];used.add(file);
  const exists=findBatch(job,code),item={id:code,name:exists?.name||name.replace(/\.[^.]+$/,"").slice(0,30)||code,kind:"batch",target,qty:+qty,
   rate:{material},art:{w:+w,h:+h,b:+b,file:file.name,text:exists?.art.text||code}};
  const profile=chosenPolicy();
  if(exists&&profile.minPpi===150&&exists.art.ppiNote===profile.ppiNote)throw Error(code+" 请重新确认这批标牌的印刷依据");
  Object.assign(item.art,profile);
  if(exists)Object.assign(exists,item);else job.batches.push(item);
  entries.push({file,item})
 }
 if(!entries.length||job.batches.length>300)throw Error("尺寸表不能为空，同一印单最多 300 款");
 if(files.length!==used.size)throw Error("有设计稿没在表中找到，请核对文件名或移除多余稿件");
 const loaded=new Map();
 for(const [n,{file,item}] of entries.entries()){
  $("#batchProgress").textContent=`检查 ${n+1} / ${entries.length} · ${item.id}`;
  if(!loaded.has(file))loaded.set(file,(await post("upload",{purpose:"design",file:await readFile(file)})).key);
  item.art.source=loaded.get(file)
 }
 applyPreview(await post("check",{job}),"导入 "+entries.length+" 款印稿","independentBatch")
}
Object.assign(actions,{
 independentBatch,checkIndependent,backArt:()=>artEdit(artCode),
 sizeTemplate:()=>{
  const file=new Blob(["\ufeff编号,设计稿,宽mm,高mm,出血mm,材质,交付处,份数\r\n"],{type:"text/csv;charset=utf-8"});
  const link=Object.assign(document.createElement("a"),{href:URL.createObjectURL(file),download:"印单尺寸表.csv"});
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000)
 }
});

// A supplier-specific exception is opt-in and scoped to the selected artwork, never the full project.
function specPolicy(a={}){
 return `<details class="specialPpi" ${a.minPpi===150?"open":""}><summary>位图分辨率 · ${a.minPpi===150?"已约定标牌 150 ppi":"常规 300 ppi"}</summary>
 <div class="stack mt8">
 ${box("常规检查 300 ppi。仅在印厂确认这批大幅标牌适用时，才可改为 150 ppi。混合物料请分批提交。每次换稿需重新核实。","warn")}
 <label class="check"><input type="checkbox" id="signProfile" ${a.minPpi===150?"checked":""}>本次选中的标牌已与印厂确认，可按 150 ppi 检查</label>
 ${field("印厂确认依据（仅内部，选用 150 时必填）","ppiNote",a.ppiNote||"",'maxlength="96" placeholder="记录工单号、确认人或约定时间"')}
 </div></details>`
}
function chosenPolicy(){
 if(!$("#signProfile")?.checked)return {minPpi:300,ppiNote:""};
 const value=$("#modal [name=ppiNote]").value.trim();
 if(!value)throw Error("改用 150 ppi 前请记录印厂确认依据");
 return {minPpi:150,ppiNote:value}
}
function applyPolicy(art,newFile=false){
 const profile=chosenPolicy();
 if(profile.minPpi===150&&newFile&&art.source&&art.ppiNote===profile.ppiNote)
  throw Error("正在替换原稿。请为此次换稿更新确认依据，或恢复 300 ppi 常规检查。");
 Object.assign(art,profile)
}
