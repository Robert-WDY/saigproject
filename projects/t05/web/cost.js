"use strict";
let costFilter="",auditDraft=null,auditPid="",auditRevision=0;
function costTable(){
 const rows=S.bill.rows.filter(r=>[r.site,r.id,r.name,r.material,r.spot].join(" ").toLowerCase().includes(costFilter.trim().toLowerCase()));
 if(!rows.length)return '<div class="empty">没有匹配的物料，请换一个编号或名称。</div>';
 return `<table class="billTable"><thead><tr>${["物料编号","名称 / 材质","尺寸 mm","数量 × 场","计价量","单价 / 口径","税点","未税金额","税额","含税金额",""].map((t,k)=>`<th class="${k>=3?'numeric':''}">${t}</th>`).join("")}</tr></thead><tbody>
 ${rows.map(r=>`<tr class="clickrow" data-action="oneRate" data-code="${r.id}"><td><b class="mono">${r.id}</b>${S.job.overrides?.[r.id]?pill(r.supply||"单独计价","peach"):""}<small>${esc(r.spot)}</small></td>
 <td>${esc(r.name)}<small>${esc(r.material)}</small></td><td>${r.w?r.w+' × '+r.h:'—'}</td><td class="numeric">${r.qty} × ${r.times}${r.once&&S.job.info.sessions>1?"<small>跨场复用</small>":""}</td>
 <td class="numeric">${r.measure} ${esc(r.unit)}</td><td class="numeric">${cnNum(r.price)}<small>${r.mode}</small></td>
 <td class="numeric">${r.tax}%</td><td class="numeric">${cnNum(r.net)}</td><td class="numeric">${cnNum(r.vat)}</td><td class="numeric"><b>${cnNum(r.gross)}</b></td>
 <td>${tool("修改本项","oneRate","edit",`data-code="${r.id}"`)}</td></tr>`).join("")}</tbody></table>`
}
function costPage(){
 if(joint.mode!=='cost')return joint.open();
 const b=S.bill,i=S.job.info,a=S.audit;
 const msg=b.left===null?"未设上限":(b.left<0?"超出预算 ":"预算余量 ")+money(Math.abs(b.left));
 $("#content").innerHTML=head("物料报价",`<span>${esc(i.title)}</span><span>${i.sessions} 场</span><span>按点位逐行取分</span>`,
 btnExport("quote","导出明细")+btn("核对回签单","audit","clipboard")+pageBtn("check","在线编辑与检测","receipt","dark"),versionBadge())+
 `<section class="card totals"><div class="sumcell"><span>未税金额</span><b>${money(b.net)}</b></div>
 <div class="sumcell"><span>税额</span><b>${money(b.vat)}</b></div>
 <div class="sumcell total"><span>含税合计</span><b>${money(b.gross)}</b></div>
 <div class="limit"><span class="${b.left<0?'error':'green'}">${msg}</span><div>人民币大写</div><strong>${b.upper}</strong></div></section>
 <div class="billingAlert">
 ${b.left<0?`<div class="rowbetween wrap">${box("报价超出已设预算。可以复核运费、场次或客户自供的物料，也可与客户重新确认预算。","warn")}${btn("比较预算方案","options","wand","small primary")}${btn("编辑需求","brief","edit","small")}</div>`:""}
 ${a.stale||a.issues!=null?`<div class="rowbetween wrap">${box(a.stale?"明细或规格已改，旧回签已过期。导出新明细，取得新回签后重新核对。":a.issues?`回签单还有 ${a.issues} 处差异。定稿前请修正原单或改用系统报价。`:"本版核对无差异。原文件未保存，工作台仅记核对状态。",a.stale||a.issues?"warn":"good")}<div class="actions">${a.stale?btnExport("quote","导出新明细",0,"small"):""}${btn("重新核对","audit","clipboard","small")}${btn("改用系统报价","clearAudit","","small light")}</div></div>`:""}
 </div>
 <section class="card listCard"><div class="cardhead"><div><h2>物料与服务 <small>${b.rows.length} 行</small></h2><p>点击明细单独计价或标记自备。同类统一改价请用价格表。</p></div>
 <div class="actions"><label class="search">${icon("search",17)}<input id="costSearch" aria-label="查找物料" value="${esc(costFilter)}" placeholder="编号、名称或材质"></label>
 ${btn("添加批量物料","newLot","plus","small")}${btn("价格表","rates","receipt","small")}${btn("添加费用","extra","plus","small")}</div></div>
 <div class="tablebox tall" id="costRows">${costTable()}</div><div class="tablefoot">全单合计  ${money(b.gross)}<span>面积按宽 × 高，地台按宽 × 深。跨场复用只计一次。单价和税率由项目自行约定。</span></div></section>
 <div class="actions end mt">${!(b.left<0)?btn("比较预算方案","options","wand","small"):""}${pageBtn("layout","修改点位","plan")}${pageBtn("print","核对印刷画面","printer","primary")}</div>`;
 $("#costSearch").oninput=e=>{costFilter=e.target.value;$("#costRows").innerHTML=costTable()}
}
function rateForm(rate,extra){
 return `<div class="formgrid">${field("物料或服务","name",rate.name,'required maxlength=30')}
 ${field("材质或服务范围","material",rate.material,'required maxlength=42')}
 ${extra?field("单位","unit",rate.unit,'required maxlength=6')+mm("数量","qty",rate.qty,1,10000):''}
 ${field("单价（元 / "+rate.unit+"）","price",rate.price,'required min=0 max=99999999 step=.01',"number")}
 ${field("税率（%）","tax",rate.tax,'required min=0 max=100 step=.01',"number")}
 ${select("单价口径","mode",rate.mode,{"未税":"未税，另计税额","含税":"含税，反算税额"})}
 <label class="check span"><input type="checkbox" name="once" ${rate.once?'checked':''}>跨场复用，只算一次。印刷物也只生产一份。</label></div>`
}
function rateDialog(code){
 const extra=code.startsWith("X");
 const r=S.job.prices[code]||S.job.services.find(v=>v.id===code)||{name:"",material:"",unit:"项",qty:1,mode:"未税",tax:"6",price:""};
 const n=S.bill.rows.filter(x=>x.sku===code&&!S.job.overrides?.[x.id]).length;
 modal(extra?"服务与费用":"修改价格表",`<form id="rateForm" class="stack">${rateForm(r,extra)}
 ${box(extra?"默认按场次计算。单价可填 0，注明自供或已含。":`本项目 ${n} 行同类物料一起更新，其他项目不受影响。材质变化会同步到出稿和验收。`)}</form>`,
 (extra&&n?btn("移除","delRate","trash","danger left",`data-code="${code}"`):"")+btn("取消","close")+btn("重算报价","saveRate","check","primary",`data-code="${code}"`))
}
function ratesDialog(){
 modal("本项目价格表",`<div class="stack">${box("统一调整同类价格。已单独计价或自备的物料保持原设定。点击物料名可修改材质和名称。")}
 <form id="ratesForm"><div class="tablebox"><table class="rates"><thead><tr><th>物料与材质</th><th>单位</th><th>单价（元）</th><th>税率 %</th><th>口径</th><th>只计一次</th></tr></thead>
 <tbody>${Object.entries(S.job.prices).map(([k,r])=>`<tr><td><button type="button" data-action="rate" data-code="${k}"><b>${esc(r.name)}</b> ${icon("edit",13)}<small>${esc(r.material)}</small></button></td><td>${r.unit}</td><td><input aria-label="${esc(r.name)}单价" type="number" name="p${k}" min="0" step=".01" required value="${r.price}"></td><td><input aria-label="${esc(r.name)}税率" type="number" name="t${k}" min="0" max="100" step=".01" required value="${r.tax}"></td><td>${select("","m"+k,r.mode,{"未税":"未税","含税":"含税"})}</td><td><input type="checkbox" aria-label="${esc(r.name)}跨场复用" name="o${k}" ${r.once?'checked':''}></td></tr>`).join("")}</tbody></table></div></form></div>`,
 btn("取消","close")+btn("重算全部物料","saveRates","check","primary"),"mid")
}
function readTable(file,options={}){
 return new Promise((resolve,reject)=>{
  if(!file||file.size>12582912){reject(Error("请选择 12 MB 以内的 CSV 或 Excel"));return}
  const w=new Worker("audit-worker.js");
  const close=()=>{clearTimeout(timer);w.terminate()};
  const timer=setTimeout(()=>{close();reject(Error("读取超时，请仅保留目标表格区域"))},12000);
  w.onmessage=e=>{close();e.data.error?reject(Error(e.data.error)):resolve(e.data)};
  w.onerror=()=>{close();reject(Error("读取程序无法运行，请刷新再试"))};
  file.arrayBuffer().then(buf=>w.postMessage({file:buf,kind:/\.csv$/i.test(file.name)?'csv':'excel',...options},[buf])).catch(err=>{close();reject(err)})
 })
}
const normalize=s=>String(s??'').normalize("NFKC").trim().replace(/\s+/g," ").replace(/^'(?=[=+\-@])/,"");
function numericValue(v,key){
 const clean=normalize(v).replace(/^[¥￥]/,"").replace(/元$/,"").replace(/%$/,key==="tax"?"":"%");
 if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(clean)||clean.length>24)return null;
 return clean.replaceAll(",","").replace(/^0+(?=\d)/,"").replace(/(\.\d*?)0+$/,"$1").replace(/\.$/,"")
}
function checkSheet(data,fields,b){
 const head=Object.values(fields),keys=Object.keys(fields);
 const issues=[], byId=new Map(b.rows.map(r=>[r.id,r])), seen=new Set();
 const index=data.slice(0,25).findIndex(row=>row.some(cell=>["物料编号","编号"].includes(normalize(cell))));
 if(index<0)throw Error("没找到物料编号，请按导出的明细表头整理回签单。");
 const h=data[index].map(v=>normalize(v).replace(/^编号$/,"物料编号").replace(/^税率$/,"税率%"));
 const cols=head.map(k=>h.indexOf(normalize(k)));
 const missing=head.filter((_,n)=>cols[n]<0);
 if(missing.length)throw Error("缺少列 "+missing.join("、")+"。请使用本项目导出的表头。");
 if(new Set(h.filter(Boolean)).size!==h.filter(Boolean).length)throw Error("存在同名列，无法确定核对位置");
 const mismatch=(n,id,field,got,expect)=>issues.push({n,id,field,got:String(got??""),expect:String(expect??"")});
 function compare(n,id,k,got,expected){
  let same=normalize(got)===normalize(expected);
  if(!same&&["w","h","qty","times","measure","price","tax","net","vat","gross"].includes(k)){
   const x=numericValue(got,k);same=x!==null&&x===numericValue(expected,k)
  }
  if(!same)mismatch(n,id,fields[k],got,expected)
 }
 let total=false,upper=false;
 for(let r=index+1;r<data.length;r++){
  const raw=data[r],n=r+1,id=normalize(raw[cols[0]]).toUpperCase();
  if(raw.every(x=>normalize(x)===""))continue;
  if(id==="合计"){
   if(total)mismatch(n,id,"重复合计","重复","保留 1 行");
   total=true;for(const k of ["net","vat","gross"])compare(n,id,k,raw[cols[keys.indexOf(k)]],b[k]);
   continue
  }
  if(id==="人民币大写"||id==="大写"){
   if(upper)mismatch(n,id,"重复大写","重复","保留 1 行");upper=true;
   const got=raw[cols[1]];
   const canon=x=>normalize(x).replaceAll(" ","").replace(/^人民币/,"").replace(/圆/g,"元").replace(/正$/,"整").replace(/角整$/,"角");
   if(canon(got)!==canon(b.upper))mismatch(n,id,"大写金额",got,b.upper);
   continue
  }
  const ref=byId.get(id);
  if(!ref||seen.has(id)){mismatch(n,id||"空编号",ref?"重复物料":"清单外项目",raw[cols[2]],ref?"保留 1 行":"核对物料编号");continue}
  seen.add(id);
  for(let k=1;k<keys.length;k++)compare(n,id,keys[k],raw[cols[k]],ref[keys[k]])
 }
 for(const [id,r] of byId)if(!seen.has(id))mismatch("—",id,"缺项", "未找到",r.site+" "+r.name+" × "+r.qty);
 if(!total)mismatch("—","合计","缺少合计","",b.gross);
 if(!upper)mismatch("—","大写","缺少大写","",b.upper);
 return issues
}
function auditDialog(){
 const known=auditPid===S.id&&auditRevision===S.rev&&auditDraft;
 modal("核对回签报价",`<div class="stack"><p class="muted">先导出明细，把对方填回的 CSV 或单张 Excel 放进来。按物料编号对照当前版，逐项核对点位、规格、数量、单价、税率和金额。原表只在此浏览器读取。</p>
 <div class="actions"><a class="btn" href="review/" target="_blank" rel="noopener">原单审校 · 照片 / PDF / Excel ↗</a>${btnExport("quote","下载当前明细",0,"small")}${btn("填入待核数字","manual","edit","small")}${btn("其他格式 Excel","ledger","file","small")}</div>
 ${uploadBox("选择 CSV / XLS / XLSX，保留原表头与最后两行","auditFile",".csv,.xls,.xlsx")}
 <div id="auditResult">${known?issueTable(auditDraft):""}</div></div>`,btn("关闭","close")+btn("开始核对","checkAudit","clipboard","primary"),"big")
}
function issueTable(result){
 const {issues,count}=result;
 return `<div class="stack">${box(issues.length?`发现 ${issues.length} 处差异，请在原文件修改后再核对。系统报价未被改写。`:"与本版点位、计价量、单价及金额一致。",issues.length?"warn":"good")}
 ${count?box(`本次读取 ${count} 个公式的已保存结果，未执行公式。请先在 Excel 里重算保存。`):""}
 ${issues.length?`<div class="tablebox"><table><thead><tr><th>原行</th><th>编号</th><th>差异</th><th>回签单</th><th>本版应为</th></tr></thead><tbody>
 ${issues.slice(0,300).map(r=>`<tr><td>${r.n}</td><td>${esc(r.id)}</td><td class="error">${esc(r.field)}</td><td>${esc(r.got||"空")}</td><td><b>${esc(r.expect)}</b></td></tr>`).join("")}</tbody></table></div>`:""}${issues.length>300?box("先显示前 300 处。请确认选对了版本。"):""}</div>`
}
function manual(){
 const rows=S.bill.rows;
 modal("手动对照回签数字",`<p class="muted mb">从当前明细开始，录入回签内容或取消勾选缺少的行。不会修改工作台报价。</p>
 <form id="manualForm"><div class="formgrid mb">${field("回签含税合计","gross",S.bill.gross)}${field("回签人民币大写","upper",S.bill.upper)}</div>
 <div class="tablebox"><table class="manual"><thead><tr><th>有此项</th><th>编号 / 物料</th><th>数量</th><th>单价</th><th>税率 %</th><th>含税金额</th></tr></thead><tbody>${rows.map((r,n)=>`<tr><td><input aria-label="${r.id}有此项" type="checkbox" checked name="use${n}"></td><td>${r.id} ${esc(r.name)}</td>${["qty","price","tax","gross"].map(k=>`<td><input aria-label="${r.id}${S.fields[k]}" name="${k}${n}" value="${r[k]}"></td>`).join("")}</tr>`).join("")}</tbody></table></div></form>`,btn("返回","audit")+btn("核对差异","manualCheck","clipboard","primary"),"big")
}
async function recordAudit(rows,count=0){
 const issues=checkSheet(rows,S.fields,S.bill);
 await post("audit",{issues:issues.length});
 await loadState(S.id);
 auditPid=S.id;auditRevision=S.rev;auditDraft={issues,count};
 auditDialog();$("#auditResult").scrollIntoView({block:"start"})
}
Object.assign(actions,{
 rate:d=>rateDialog(d.code),extra:()=>rateDialog("X"+String(Math.max(0,...S.job.services.map(r=>+r.id.slice(1)))+1).padStart(2,"0")),
 saveRate:async d=>{
  const f=formValues("#rateForm"),j=copy(S.job);f.once=f.once==="on";
  if(d.code.startsWith("X")){
   const k=j.services.findIndex(r=>r.id===d.code);
   const next={...f,id:d.code};if(k<0)j.services.push(next);else j.services[k]=next
  }else Object.assign(j.prices[d.code],f);
  await saveJob(j,"更新 "+f.name+" 计价","已按新价格重算全部关联物料")
 },
 delRate:async d=>{const j=copy(S.job);j.services=j.services.filter(r=>r.id!==d.code);await saveJob(j,"移除费用 "+d.code)},
 rates:ratesDialog, saveRates:async()=>{
  const f=formValues("#ratesForm"),j=copy(S.job);
  Object.entries(j.prices).forEach(([k,r])=>Object.assign(r,{price:f["p"+k],tax:f["t"+k],mode:f["m"+k],once:f["o"+k]==="on"}));
  await saveJob(j,"更新项目价格表")
 },
 audit:auditDialog,manual,
 checkAudit:async()=>{const {data,count}=await readTable($("#auditFile").files[0]);await recordAudit(data,count)},
 manualCheck:async()=>{
  const f=formValues("#manualForm");const table=[Object.values(S.fields)];
  S.bill.rows.forEach((r,n)=>{if(f["use"+n])table.push(Object.keys(S.fields).map(k=>f[k+n]??r[k]))});
  table.push(["合计",...Array(12).fill(""),S.bill.net,S.bill.vat,f.gross],["人民币大写",f.upper]);
  await recordAudit(table)
 },
 clearAudit:async()=>{if(!confirm("不再使用这份回签对照，改用当前系统报价？该操作将记入项目记录。"))return;
  await post("audit",{issues:null});auditDraft=null;await updated("已改用当前项目报价")}
});

function ledgerDialog(){
 modal("供应商 Excel 核对",`<div class="stack"><p>已有供应商自己的报价格式时，按原文件检查乘法、加总、大小写和改动。对比两版时，请选同一表头、同名工作表的原单。</p>
 <div class="formgrid">${uploadBox("要核对的新报价","ledgerFile",".xls,.xlsx")}${uploadBox("原报价（可选，查漏项需提供）","ledgerBase",".xls,.xlsx")}</div>
 <label class="check"><input type="checkbox" id="reuse" checked>备注明确可重复使用的物料只收一场费用</label>
 ${box("老表不一定有本项目编号。此处只读原表，不会用它覆盖本版价格或通过开工核对。含税口径、缺列与未识别行要单独确认。")}
 <div id="legacyResult"></div></div>`,(isPress()?btn("关闭","close"):btn("回到本版核对","audit"))+btn("读取原表","ledgerRead","clipboard","primary"),"big")
}
async function ledgerRead(){
 const ref=$("#ledgerBase").files[0],file=$("#ledgerFile").files[0];
 if(ref&&ref.size>12582912)throw Error("原报价请控制在 12 MB 以内");
 const results=await readTable(file,{kind:"ledger",reuse:$("#reuse").checked,reference:ref?await ref.arrayBuffer():null});
 const {delta,hasBase,sheets}=results;
 const edit=delta.filter(d=>d.kind!=="linked");
 const math=sheets.flatMap(s=>s.issues.filter(v=>!hasBase||v.kind!=="gap").map(v=>({...v,sheet:s.name})));
 const fmt=x=>x==null?'未识别':money(x/100);
 const lines=rows=>`<div class="tablebox"><table><thead><tr><th>工作表</th><th>原表位置</th><th>核对提示</th></tr></thead><tbody>${rows.slice(0,180).map(r=>`<tr><td>${esc(r.sheet)}</td><td>${esc(r.cell||r.n+' 行')}</td><td class="wrapCell">${esc(r.msg)}</td></tr>`).join("")}</tbody></table></div>`;
 const boxEl=$("#legacyResult");if(!boxEl)return;
 boxEl.innerHTML=`<div class="stack"><h3>${sheets.length} 张表　${hasBase?edit.length+" 处版本差异":"未提供原单"}　${math.length} 条复算提示</h3>
 ${hasBase&&edit.length?lines(edit):""}${math.length?lines(math):""}
 ${delta.filter(t=>t.kind==="linked").length?`<details><summary>公式联动提示</summary>${lines(delta.filter(t=>t.kind==="linked"))}</details>`:""}
 ${sheets.map(s=>`<section class="version"><div class="rowbetween wrap"><h3>${esc(s.name)} · ${s.rows.length} 行</h3><b>${s.sum==null?'行额合计':'复算'} ${fmt(s.sum??s.amountSum)}　原合计 ${fmt(s.reported)}</b></div>
 ${s.notes.map(n=>`<p class="subline">${esc(n)}</p>`).join("")}
 <details class="mt12"><summary>查看明细与原行号</summary><div class="tablebox"><table><thead><tr><th>行</th><th>物料</th><th>数量</th><th>单价</th><th>原行额</th><th>复算</th></tr></thead><tbody>${s.rows.map(r=>`<tr><td>${r.n}</td><td>${esc(r.values.item||r.values.site||"—")}</td><td>${esc(r.values.qty||"—")}</td><td>${esc(r.values.price||"—")}</td><td>${fmt(r.orig)}</td><td>${fmt(r.expected)}</td></tr>`).join("")}</tbody></table></div></details></section>`).join("")}
 <small>只读已保存的公式值，未运行宏或公式。每组提示最多显示前 180 行。缺少原单时不能据此认定没有漏项。</small></div>`;
 boxEl.scrollIntoView({block:"start"})
}
Object.assign(actions,{ledger:ledgerDialog,ledgerRead});


let alternatives=null;
actions.options=async()=>{
 const list=await request(url("alternatives"));alternatives={rev:S.rev,id:S.id,list};
 modal("比较预算方案",`<div class="stack">
 <div class="rowbetween"><b>当前报价 ${money(S.bill.gross)}</b><span>${S.bill.left===null?"不限预算":"预算 "+money(S.job.info.budget)}</span></div>
 ${box("按同一项目的点位和单价分别试算，不修改原单。请先确认适用条件，预览后才会保存为草稿。")}
 ${list.map((o,n)=>`<section class="version stack">
 <div class="rowbetween wrap"><h3>${esc(o.title)}</h3>${pill("本单少 "+money(o.saved),"good")}</div>
 <p class="muted">${esc(o.note)}</p><div class="rowbetween wrap"><div><h2>${money(o.gross)}</h2>
 <small class="${o.left<0?'error':'green'}">${o.left===null?"":o.left<0?"仍超 "+money(-o.left):"预算余 "+money(o.left)}</small></div>
 ${btn("查看变动","optionPreview","arrow","small",`data-n="${n}"`)}</div></section>`).join("")||"<p>按现有规模和计价方式，没有找到可直接比较的调整。请复核固定费用和供应商实际报价。</p>"}
 </div>`,btn("保留原方案","close"),"mid")
};
actions.optionPreview=async d=>{
 if(alternatives.rev!==S.rev||alternatives.id!==S.id)throw Error("项目已更新，请重新试算。");
 const o=alternatives.list[+d.n];
 const view=await post("check",{job:o.job});
 applyPreview(view,"预算调整 · "+o.title,"options");
 $("#modal .mbody").insertAdjacentHTML("afterbegin",box(o.title+"。"+o.note,"warn"))
};


function oneRate(code){
 if(findBatch(S.job,code))return lotForm(code);
 const r=S.bill.rows.find(v=>v.id===code);
 if(!r||code.startsWith("X"))return rateDialog(code);
 const special=S.job.overrides?.[code],row=special||S.job.prices[r.sku];
 modal(code+" · 单项计价",`<form id="singleForm" class="stack">
 ${select("谁提供这件物料","supply",row.supply||"",{"":"本单计价","客户自备":"客户自备","场地提供":"场地提供"})}
 ${rateForm(row,false)}
 <div id="supplyInfo"></div>
 <div class="rowbetween wrap"><small>只调整 ${code}，其余同类按原价。</small>${btn("改同类价格","rate","receipt","small light",`data-code="${r.sku}"`)}</div></form>`,
 (special?btn("恢复跟随价表","defaultRate","undo","small left",`data-code="${code}"`):"")+
 btn("取消","close")+btn("保存本项","applySingle","check","primary",`data-code="${code}"`));
 const form=$("#singleForm");
 const toggle=()=>{
   const supply=form.elements.supply.value;
   for(const k of ["tax","mode","price","once"]){
    const input=form.elements[k];input.disabled=!!supply;
    if(supply){if(k==="tax"||k==="price")input.value=0;if(k==="once")input.checked=false}
    else{const v=special&&!special.supply?special:S.job.prices[r.sku];if(k==="once")input.checked=v[k];else input.value=v[k]}
   }
   $("#supplyInfo").innerHTML=box(supply?`${supply}的物料按零元列明，保留到场核查。${code.endsWith("-P")?"本款不再出稿，已下单时须通知印厂停印。":"关联的印刷画面需单独确认来源。"}`:
    "保存后本项独立计价，不再随同类价格表自动变化。")
 };
 form.elements.supply.onchange=toggle;toggle()
}
Object.assign(actions,{
 oneRate:d=>oneRate(d.code),
 applySingle:async d=>{
  const j=copy(S.job),f=formValues("#singleForm");
  const row=S.bill.rows.find(r=>r.id===d.code);
  f.once=f.once==="on";
  if(f.supply)Object.assign(f,{mode:"未税",price:"0",tax:"0",once:false});
  j.overrides={...(j.overrides||{}),[d.code]:{...j.prices[row.sku],...f}};
  const change=await post("check",{job:j});
  applyPreview(change,d.code+" "+(f.supply||"单独计价"),"backSingle");previewJob.single=d.code
 },
 backSingle:()=>oneRate(previewJob.single),
 defaultRate:async d=>{
  const j=copy(S.job);
  delete j.overrides[d.code];
  const change=await post("check",{job:j});
  applyPreview(change,d.code+" 恢复价表","backSingle");previewJob.single=d.code
 }
});

