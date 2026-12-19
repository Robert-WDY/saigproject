"use strict";
let tenderDraft=null,tenderPreview=null;
const handoff=(kind,title,v=0,style="small",code="")=>btn(title,"handoff","download",style,`data-kind="${kind}" data-v="${v}" data-code="${esc(code)}"`);
function intakeList(){
 tenderDraft=null;
 modal("客户已有采购清单",`<div class="stack">
 ${box("直接读取原表，一行对应一项核对任务。保留原数量、规格、金额。报价截止日不作活动日期，预算价不作成本价。")}
 ${uploadBox("采购文件 · 单表 Excel、CSV 或已保存的网页 HTML","listFile",".csv,.xls,.xlsx,.htm,.html")}
 <small>需有名称和数量。可带编号、规格、单位、材质、单价和合计。网页只取表格文字，不运行脚本。只上传经授权的资料。</small>
 <div id="listFormArea"></div></div>`,btn("取消","close")+btn("读取来表","listRead","arrow","primary"),"big")
}
async function listRead(){
 const f=$("#listFile").files[0];
 if(!f)throw Error("请选择一份客户清单");
 const data=/\.html?$/i.test(f.name)?{html:await readFile(f)}:{grid:(await readTable(f,{display:true})).data};
 const s=await post("listRead",data);
 tenderDraft={...s,source:f.name};
 $("#listFormArea").innerHTML=`<form id="listInfo" class="stack">
 ${box(`读到 ${s.rows.length} 行${s.deadline?" · 报价截止 "+s.deadline:""}${s.survey?" · 原文要求踏勘":""}。请与原件核对金额及单位。`,"good")}
 ${s.terms?box("公告摘录 · "+s.terms):""}
 ${siteInfoFields({title:s.title.length<=32?s.title:"",venue:s.venue||"场地待确认"})}
 <div class="formgrid">${field("原预算上限（元）","budget",s.budget,'min="0" step=".01"',"number")}${field("采购编号","code",s.code,'maxlength="48"')}</div>
 ${field("文件名或来源网址（内部）","source",s.source||f.name,'maxlength="220" required')}
 <label class="check"><input type="checkbox" name="outside">户外活动，核对固定与天气条件</label>
 <label class="check"><input type="checkbox" name="archive">历史资料复盘，只整理证据，不允许签发报价或通过验收</label>
 <small>复盘用途创建后锁定。真实项目需核对工艺、分区、报价和现场条件再派发。清单项目名和规格会进入任务，请先移除敏感信息。</small>
 ${sourceRows(s.rows)}</form>`;
 $("#listFile").onchange=()=>intakeList();
 $("#modal .mfoot").innerHTML=btn("重新选表","listInput")+btn("核对并建立项目","listCreate","check","primary")
}
function sourceRows(rows){
 return `<div class="tablebox listPreview"><table><thead><tr><th>编号</th><th>原项目</th><th>数量</th><th>原规格及材质</th><th>原表金额</th></tr></thead><tbody>
 ${rows.map(r=>`<tr><td>${esc(r.id)}</td><td>${esc(r.name)}</td><td>${esc(r.qty+r.unit)}</td><td>${esc(r.material+" "+r.spec)}</td><td>${r.amount?money(r.amount):"待定"}</td></tr>`).join("")}</tbody></table></div>`
}
async function listCreate(){
 const {title,venue,day,time,outside,archive,source,budget,code}=formValues("#listInfo");
 if(!archive&&venue==="场地待确认")throw Error("请填写实际场地");
 const data={info:{title,venue,day,time},schedule:{...tenderDraft,code,budget,source,outside:!!outside,archive:!!archive}};
 const r=await post("listCreate",data);tenderDraft=null;await loadState(r.id,"home",true)
}
function pendingList(a){
 return `<div class="stack">${a.issues.map(x=>`<div class="auditLine"><b>${esc(x.id+" · "+x.name)}</b><p>${esc(x.issues.join("。"))}</p>${x.resolved?`<small>记录　${esc(x.resolved)}</small>`:""}</div>`).join("")}
 ${a.actions.map(t=>box(t)).join("")}${a.pending.length>a.issues.filter(x=>!x.resolved).length?box(a.pending.join(" · "),"warn"):""}</div>`
}
function schedulePanel(){
 const a=S.scheduleAudit,s=S.job.schedule;if(!a)return "";
 return `<section class="card tender mb"><div class="rowbetween wrap"><h2>${s.archive?"原单复盘":"客户来表"}　${esc(s.code)}</h2>
 <div class="actions">${handoff("concept","布置确认稿",0,"small")}${handoff("questions","客户澄清单 PDF",0,"small dark")}${btn("对照另一版","diffList","search","small")}${btn("原表与核价","listCost","receipt","small")}${btn("踏勘与配套","listConditions","plan","small")}${btn("设计交底","listArt","printer","small")}</div></div>
 <div class="sourceStats">${[["原预算",s.budget?money(s.budget):"待确认"],["原表汇总",a.sourceSum?money(a.sourceSum):"未列全"],["本方含税报价",a.offer?money(a.offer):"未完成"],["未关闭疑点",a.pending.length+" 项"],["待核条件",a.checks.length+" 项"]].map(([k,v])=>`<div><small>${k}</small><b>${v}</b></div>`).join("")}</div>
 <p class="muted">${esc(s.source)}${s.deadline?"　报价截止 "+esc(s.deadline):""}</p>
 ${jobPath(a,s)}${s.terms?`<p class="auditLine"><b>原文条件</b>　${esc(s.terms)}</p>`:""}
 ${s.archive?box("历史资料只用于流程复盘。公开报道图片不等于施工验收，禁止签发报价或通过验收。","warn"):""}
 ${a.pending.length?`<div class="mt8">${pendingList(a)}</div>`:a.actions.map(x=>box(x)).join("")}
 <details class="mt"><summary>踏勘、配套与成本核对</summary><p class="mt8">${esc([...a.checks,...a.costFlags].join(" · ")||"已登记，仍须按实际资料复核。")}</p></details></section>`
}
function listConditions(){
 const s=S.job.schedule;
 modal("原表疑点与进场条件",`<form class="stack" id="conditionForm">
 ${pendingList(S.scheduleAudit)}
 ${S.scheduleAudit.issues.map(t=>field(t.id+" "+t.name+" · 书面澄清依据","resolved_"+t.id,t.resolved,'maxlength="150"')).join("")}
 ${field("原表总额差异依据（如适用）","sourceCheck",s.sourceCheck,'maxlength="150"')}
 <label class="check"><input type="checkbox" name="outside" ${s.outside?"checked":""}>户外活动</label>
 <div class="formgrid">${[["width","实测净宽 m"],["depth","实测进深 m"],["height","可用净高 m"],["door","最窄进场门 m"]].map(([k,l])=>field(l,k,s[k],'min=".01" step=".01"',"number")).join("")}</div>
 ${[["surveyNote","现场复尺日期、人员和图纸依据",180],["route","柱位、禁摆区、疏散与动线",160],["power","供电容量、电源点与布线",100],["wind","配重、防风、停工与天气预案",120],["structure","画面对应的结构和安装责任",120],["labor","运输、搭建、拆除及清场由谁承担",120],["artNote","定稿、分片、工艺、打样和印厂确认记录",150],["settle","验收与结算凭据",160]].map(([k,l,n])=>field(l,k,s[k],`maxlength="${n}"`)).join("")}
 <small>记录只用于核实依据，结构、供电、承重和安全均由现场专业人员确认。未做测量请留空。</small>
 </form>`,btn("取消","close")+btn("保存并复核","saveConditions","check","primary"),"mid")
}
function marginHint(a){
 return `<div class="stack">${a.offer?box("含税报价 "+money(a.offer)+" · 未税毛利 "+money(a.profit)+" · 毛利率 "+(a.margin?a.margin+"%":"待定"),a.costFlags.length?"warn":"good"):""}
 ${a.costFlags.length?box(a.costFlags.join(" · "),"warn"):""}${a.pending.length?box(a.pending.join(" · "),"warn"):""}</div>`
}
function listCost(){
 const s=S.job.schedule,a=S.scheduleAudit;
 modal("逐项核价与替代材质",`<form class="stack" id="bidForm">
 <div class="rowbetween wrap"><p>销售单价含税，单位成本未税，分项按分四舍五入。只对完整数据计算毛利。</p>${handoff("internal","内部核价表")}</div>
 <div class="formgrid">${field("公司毛利下限 %","margin",s.margin,'min="0" max="100" step=".01"',"number")}${field("成本依据和价表版本","basis",s.basis,'maxlength="140"')}</div>
 ${a.exposure?.length?box("按原单价测算，不改原表。原列金额减展开金额　"+a.exposure.map(x=>x.id+" 号 "+money(x.difference)).join("　")+"。展开量只用于询证，差额不能视为利润。"):""}
 <label class="input"><span>回填内部核价表（选填，按原编号、名称与数量匹配）</span><input id="bidPrices" type="file" accept=".csv,.xlsx,.xls"></label>
 <div class="tablebox listPreview"><table><thead><tr><th>原项目及规格</th><th>原数量 / 行金额</th><th>含税单价</th><th>未税成本</th><th>税率 %</th><th>替代方案</th><th>毛利率</th></tr></thead><tbody>
 ${s.rows.map((r,n)=>`<tr><td><b>${esc(r.id+" "+r.name)}</b><small>${esc(r.material+" "+r.spec+" "+(r.remark||""))}</small></td><td>${esc(r.qty+r.unit)}<small>${r.rate?"原单价 "+money(r.rate)+" · ":""}${r.amount?money(r.amount):"待定"}</small></td>
 ${["offer","cost","tax","option"].map((k,z)=>`<td><input aria-label="${esc(r.id)} ${["含税单价","未税成本","税率","替代方案"][z]}" name="${k}${n}" type="${z===3?"text":"number"}" value="${esc(r[k])}" ${z===3?'maxlength="72"':'min="0" step=".01"'}></td>`).join("")}
 <td id="margin${n}">—</td></tr>`).join("")}</tbody></table></div>
 ${a.checks.length?box("正式报价前还需确认 · "+a.checks.join("、"),"warn"):""}<div id="pricePreview">${marginHint(a)}</div></form>`,
 (!s.archive&&!a.costFlags.length&&!a.pending.length&&!a.checks.length?handoff("offer","已保存版报价 PDF"):"")+btn("取消","close")+btn("试算毛利","tryPrices","receipt")+btn("复算并保存","storePrices","check","primary"),"big");
 $("#bidPrices").onchange=async e=>{
  try{
   const {data}=await readTable(e.target.files[0]);const [h,...rows]=data;
   if(!["编号","名称","数量","对客含税单价","未税单位成本","销项税率%","替代方案","原规格","单位","材质"].every(k=>h.indexOf(k)>=0))throw Error("请使用本单的内部核价表。");
   const set=new Set(),values=[];
   for(const row of rows){
    if(!row.join("").trim())continue;
    const v=k=>String(row[h.indexOf(k)]??"").trim();
    const id=v("编号"),n=s.rows.findIndex(r=>r.id===id),r=s.rows[n];
    if(!r||set.has(id)||r.name!==v("名称")||r.spec!==v("原规格")||r.material!==v("材质")||r.unit!==v("单位")||+r.qty!==+v("数量"))throw Error("编号重复、原规格或数量不一致 · "+id);
    set.add(id);
    for(const [k,l] of [["offer","对客含税单价"],["cost","未税单位成本"],["tax","销项税率%"],["option","替代方案"]]){
     if(k!=="option"&&v(l)&&!/^\d+(\.\d{1,2})?$/.test(v(l)))throw Error(id+" "+l+" 需填普通数字");
     values.push([k+n,v(l)])
    }
   }
   if(set.size!==s.rows.length)throw Error("回填表缺行，原价未改动");
   for(const [k,v]of values)$("#bidForm").elements[k].value=v;
   await tryPrices(false)
  }catch(e){fail(e)}
 };
 $("#bidForm").oninput=()=>{$("#pricePreview").textContent="调整后请重新试算，导出仅使用已保存值。";for(const el of $("#bidForm").querySelectorAll('[id^=margin]'))el.textContent="—"}
}
async function tryPrices(save){
 const f=formValues("#bidForm"),job=copy(S.job),s=job.schedule;
 s.margin=f.margin;s.basis=f.basis;
 s.rows.forEach((r,n)=>{for(const k of ["offer","cost","tax","option"])r[k]=f[k+n]});
 const res=await post("check",{job}),a=res.scheduleAudit;
 if(save)return saveJob(res.job,"更新内部成本与报价依据","已保存内部核价，原始来表保留");
 $("#pricePreview").innerHTML=marginHint(a);
 for(const v of a.margins){const n=s.rows.findIndex(r=>r.id===v.id);$("#margin"+n).textContent=v.margin?v.margin+"%":"—"}
}
function listArt(){
 const a=S.scheduleAudit.art;
 modal("设计交底与分稿",`<div class="stack">${box("按实际工艺复核。底板为成品净尺寸 SVG。可直接在原行检查送审稿、给施工端绑定预览。须补签样和工艺后才可制作。")}
 ${a.map(r=>`<div class="rowbetween wrap auditLine"><div class="grow"><b>${esc(r.id+" · "+r.name)}</b><p>${esc(r.shapes.join("，")||"规格待定")}</p><small>${esc(r.flags.join(" · "))}</small></div>
 ${r.size?.length?`<div class="row wrap"><small>${esc(r.quality||"未关联图稿")}</small>${handoff("drawing","编辑底板",0,"small",r.id)}${r.attached?handoff("sheet","取回校样",0,"small",r.id):""}${btn(r.attached?"更换对照稿":"核稿并关联","linkSheet","printer","small dark",`data-code="${esc(r.id)}"`)}</div>`:""} </div>`).join("")||"本单未识别到画面，请按原表复核。"}
 </div>`,handoff("art","导出设计交底")+btn("完成","close","check","primary"),"mid")
}
Object.assign(actions,{listInput:intakeList,listRead,listCreate,listCost,listConditions,listArt,
 handoff:d=>downloadUrl(url("handoff",{kind:d.kind,v:d.v,code:d.code||""})),
 tryPrices:()=>tryPrices(false),storePrices:()=>tryPrices(true),
 saveConditions:async()=>{
  const f=formValues("#conditionForm"),job=copy(S.job),s=job.schedule;s.outside=!!f.outside;
  for(const [k,v] of Object.entries(f))if(k.startsWith("resolved_"))s.rows.find(r=>r.id===k.slice(9)).resolved=v;else if(k!=="outside")s[k]=v;
  await saveJob(job,"更新踏勘与配套核对","已保存核对依据")
 }
});

actions.diffList=()=>{
 modal("对照另一版清单",`<div class="stack">${uploadBox("第二份原表 · 只核对，不改变项目","compareFile",".csv,.xls,.xlsx,.htm,.html")}
 ${box("按编号匹配。无编号的来表按行生成编号，遇到换序、增删项或规格变化时请手动核对。金额变动为第二份减当前原表。")}
 <div id="compared"></div></div>`,btn("关闭","close")+btn("逐行对照","doCompare","search","primary"),"big");
 $("#compareFile").onchange=()=>$("#compared").replaceChildren()
};
actions.doCompare=async()=>{
 const f=$("#compareFile").files[0];if(!f)throw Error("请先选择要对照的表格");
 const other=await post("listRead",/\.html?$/i.test(f.name)?{html:await readFile(f)}:{grid:(await readTable(f,{display:true})).data});
 const result=await post("listCompare",{current:S.job.schedule,other});
 if(!$("#compareFile")||$("#compareFile").files[0]!==f)return;
 const amount=v=>v===""?"—":money(v);
 $("#compared").innerHTML=`<div class="rowbetween wrap"><b>${result.rows.length} 项 · ${result.changed} 项金额变化 · ${result.delta===""?"口径不齐，暂不合计":"差额 "+amount(result.delta)}</b><button id="saveDiff" class="small">下载对照表</button></div>
 <div class="tablebox listPreview"><table><thead><tr><th>编号</th><th>项目</th><th>原表金额</th><th>对照金额</th><th>差额</th><th>核对</th></tr></thead>
 <tbody>${result.rows.map(r=>`<tr><td>${esc(r.id)}</td><td>${esc(r.name)}</td><td>${amount(r.old)}</td><td>${amount(r.new)}</td><td>${amount(r.diff)}</td><td>${esc(r.status)}</td></tr>`).join("")}</tbody></table></div>`;
 $("#saveDiff").onclick=()=>{
  const link=Object.assign(document.createElement("a"),{download:"两版对照.csv",href:URL.createObjectURL(new Blob(["\ufeff",result.csv],{type:"text/csv;charset=utf-8"}))});
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),3000)
 }
};


function jobPath(a,s){
 const g=a.arrangement,linked=a.art.filter(r=>r.attached).length;
 const row=r=>`<tr><td>${esc(r.id+" · "+r.name)}</td><td>${esc(r.qty+r.unit)}${r.remark?`<small>${esc(r.remark)}</small>`:""}</td><td>${r.amount?money(r.amount):"待核"}</td><td>${esc(a.art.find(x=>x.id===r.id)?.quality||(a.art.some(x=>x.id===r.id)?"待分稿":"—"))}</td><td>${esc((S.tasks[r.id]?.status&&({review:"待复核",approved:"已复核",suspect:"待复查",redo:"需整改",issue:"受阻"})[S.tasks[r.id].status])||"未核实")}</td></tr>`;
 return `<div class="journey"><div class="rowbetween wrap"><b>同单跟进 · ${s.rows.length} 个采购项</b><small>${linked} / ${a.art.length} 项已关联校样　·　${Object.keys(S.tasks).length} 项有现场记录</small></div>
 ${g?`<div class="stageBlock"><strong>舞台布置推算</strong><div class="stageStrip">${g.sw?`<span style="flex:${g.sw}">左翼</span>`:""}<b style="flex:${g.w}">主台 ${g.w} × ${g.d} m</b>${g.sw?`<span style="flex:${g.sw}">右翼</span>`:""}</div>
 <small>${g.sw?`按左右各 ${g.sw} m 并排，`:""}台面宽约 ${Number(g.span.toFixed(3))} m${g.bw?` · 主背景 ${g.bw} × ${g.bh} m`:""}${g.chairs!=="0"?" · 座椅合计 "+esc(g.chairs):""}。未含台阶、后撑与通道，须复尺。</small></div>`:""}
 <details><summary>按编号核对预算、图稿和现场记录</summary><div class="tablebox listPreview"><table><thead><tr><th>项目</th><th>原数量</th><th>原金额</th><th>印前</th><th>当前执行版</th></tr></thead><tbody>${s.rows.map(row).join("")}</tbody></table></div></details></div>`
}
actions.linkSheet=d=>{
 const r=S.scheduleAudit.art.find(x=>x.id===d.code),p=S.job.points.find(x=>x.id===d.code);
 const raw=S.job.schedule.rows.find(x=>x.id===d.code);
 const caption=p.expected||S.job.info.title.replace(/(?:项目)?(?:比选单|询价单|采购需求表)$/,"");
 modal("核稿并关联施工点位",`<div class="stack"><b>${esc(d.code+" · "+r.name)}　${r.size.join(" × ")} mm</b>
 <p>清单列量 ${esc(raw.qty+raw.unit)}　·　${esc(raw.spec+" "+raw.material)}。不按计价量缩放画面。</p>
 ${box(r.flags.join(" · ")+"。本次仅查净面比例、有效分辨率和可读文字安全边。分片、色样、签字与出血另核。","warn")}
 ${field("给现场核对的文案（请按图稿核实）","sheetCaption",caption,'maxlength="48"')}
 ${uploadBox("送审稿 · 单页 PDF、PNG、JPEG","linkedFile",".pdf,.png,.jpg,.jpeg")}
 <small>还没拿到设计稿时，可用上方文案生成标有“禁止生产”的版式校样，便于核对长宽关系。送审稿和示意稿均不代表签样。</small>
 ${p.ref?'<label class="check"><input id="replaceRef" type="checkbox">确认替换现有对照图，原执行版不变</label>':""}
 </div>`,btn("返回","listArt")+btn("用文案生成示意","makeStudy","plan","",`data-code="${esc(d.code)}"`)+btn("检查并关联文件","attachFile","upload","primary",`data-code="${esc(d.code)}"`),"mid")
};
async function saveSheet(d,mode){
 const f=$("#linkedFile").files[0],caption=$('#modal [name="sheetCaption"]').value.trim();
 if(mode==="file"&&!f)throw Error("请先选择送审稿");
 if(mode==="study"&&f)throw Error("已选文件，请用“检查并关联文件”或先移除文件");
 const res=await post("sheetProof",{mode,code:d.code,caption,replace:!!$("#replaceRef")?.checked,file:f?await readFile(f):""});
 undoJob=null;await updated("已绑定 "+d.code+" 号施工对照图，确认版本后生效");listArt()
}
actions.makeStudy=d=>saveSheet(d,"study");
actions.attachFile=d=>saveSheet(d,"file");

