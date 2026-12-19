"use strict";
const $=s=>document.querySelector(s),esc=s=>String(s??"").replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
let state={},worker,pending,pdf,busy=false;
const note=s=>{ $('#status').hidden=!s;$('#status').textContent=s };
const msg=e=>note(e.message||String(e));
const fmt=n=>n==null?'—':money(BigInt(n)),loc=c=>c?state.pages[c.p].name+' · '+(c.ref||'区域 '+(c.i+1)):'';
const flag=(text,c,place=loc(c),suggest)=>state.alerts.push({text,c,place,suggest});
const cents=v=>{const x=fixed(asNum(v));return x==null?null:Number(x)};
const imagePage=(name,index,canvas,cells,source)=>({name,index,canvas,cells,source,w:canvas.width,h:canvas.height});
function recognize(canvas){
 return new Promise(async(resolve,reject)=>{
  try{
   worker??=new Worker("recognize.js");
   worker.onmessage=({data})=>{if(data.stage)note(state.reading+'　'+data.stage);else if(data.error)reject(Error(data.error));else if(data.sideways)resolve(null);else resolve(data.cells)};
   worker.onerror=e=>{worker.terminate();worker=null;reject(Error(e.message||"识别模型载入失败，请检查网络后重试"))};
   const image=await createImageBitmap(canvas);worker.postMessage({image},[image])
  }catch(e){reject(e)}
 })
}
async function choose(f){
 if(!f||busy)return;
 pending=null;pdf=null;$('#config').hidden=true;note('');
 if(f.size>25*1024**2||!/\.(pdf|jpg|jpeg|png|xlsx?)$/i.test(f.name))return note("支持 25 MB 以内的 JPG、PNG、PDF、XLS 和 XLSX");
 busy=true;
 try{
  const bytes=new Uint8Array(await f.arrayBuffer()),excel=/\.xlsx?$/i.test(f.name);
  if(/\.pdf$/i.test(f.name)){
   note("正在读取 PDF 页数…");
   const lib=await import("./vendor/pdf.min.mjs");lib.GlobalWorkerOptions.workerSrc=new URL('vendor/pdf.worker.min.mjs',location.href).href;
   pdf=await lib.getDocument({data:bytes.slice(),isEvalSupported:false,useSystemFonts:true}).promise;
   $('#angle').value='0';$('#pages').value=pdf.numPages===1?'1':pdf.numPages<=4?'1-'+pdf.numPages:''
  }
  pending={file:f,bytes,excel};$('#range').hidden=!pdf;$('#handOption').hidden=excel;$('#hand').checked=false;
  $('#chosen').textContent=f.name+(pdf?' · 共 '+pdf.numPages+' 页，请选报价页':'');
  $('#go').textContent=excel?'读取并核算':'开始识别';$('#config').hidden=false;note('')
 }catch(e){msg(e)}finally{busy=false}
}
function pageNumbers(value){
 const set=new Set();
 for(const s of value.replaceAll('，',',').split(',')){
  const m=s.trim().match(/^(\d+)(?:\s*[-–至]\s*(\d+))?$/),n=Number(m?.[1]),end=Number(m?.[2]||n);
  if(!n||end<n||end>pdf.numPages||end-n>=12)throw Error('请填写有效页码，每次最多核对 12 页');
  for(let i=n;i<=end;i++)set.add(i)
 }
 if(set.size>12)throw Error("请分批核对，每批不超过 12 页");return [...set].sort((a,b)=>a-b)
}
async function readScan(n,i,autoTurn=0){
 const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d");
 let cells=[],source='图片识别';
 if(pdf){
  const page=await pdf.getPage(n),v=page.getViewport({scale:1}),view=page.getViewport({rotation:(v.rotation+Number($('#angle').value)+autoTurn)%360,scale:(!autoTurn&&$('#angle').value==='0'?1558:2340)/Math.max(v.width,v.height)});
  canvas.width=Math.round(view.width);canvas.height=Math.round(view.height);
  await page.render({canvasContext:ctx,viewport:view}).promise;
  const content=await page.getTextContent();
  for(const t of content.items){
   if(!t.str?.trim())continue;
   const [x,y]=view.convertToViewportPoint(t.transform[4],t.transform[5]),h=t.height*view.scale;
   cells.push({text:t.str.trim(),box:[x,y-h,t.width*view.scale,h*1.2],score:100})
  }
  if(view.rotation||bands(cells,canvas.width).length<2)cells=[];else source='PDF 文字层';
  page.cleanup()
 }else{
  const bmp=await createImageBitmap(state.file),scale=Math.min(1,2400/Math.max(bmp.width,bmp.height));
  canvas.width=Math.round(bmp.width*scale);canvas.height=Math.round(bmp.height*scale);
  ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bmp,0,0,canvas.width,canvas.height);bmp.close()
 }
 if(!cells.length)cells=await recognize(canvas);
 if(!cells){
  if(pdf&&!autoTurn&&$('#angle').value==='0')return readScan(n,i,90);
  throw Error("文字横倒，请先将原件转正再识别")
 }
 const p=imagePage(pdf?'第 '+n+' 页':'原图',i,canvas,cells,source);p.num=n;p.rotation=pdf?Number($('#angle').value)+autoTurn:0;if(autoTurn)p.source+=' · 自动向右转正';
 for(const c of cells)c.original=c.text;
 p.groups=state.hand?[]:bands(cells,p.w);
 // A day / session multiplier is an independent column. Require the matching table headers.
 const timeHead=cells.find(c=>/^(天数|场次|租赁天数|次数)$/.test(c.text.trim()));
 const qtyHead=timeHead&&cells.find(c=>/^(数量|用量|工程量)$/.test(c.text.trim())&&Math.abs(cy(c)-cy(timeHead))<timeHead.box[3]);
 if(qtyHead&&Math.abs(cx(qtyHead)-cx(timeHead))>5)for(const g of p.groups){
  if(g.y<=cy(timeHead))continue;
  const r=Math.abs(cx(timeHead)-cx(qtyHead))*.47;
  const read=h=>cells.find(c=>Math.abs(cx(c)-cx(h))<r&&Math.abs(cy(c)-g.y)<g.height*.7&&asNum(c.text));
  g.factor=read(timeHead);g.factorLabel=timeHead.text;g.cols[0]=read(qtyHead);
  g.centers=[cx(qtyHead),...g.centers.slice(1)];g.radius=[r,...g.radius.slice(1)]
 }
 const heading=cells.find(c=>/^(amount|金额|金額|合计|總價|总价)$/i.test(c.text));
 if(!p.groups.length&&heading){
  p.manual=cells.filter(c=>cy(c)>cy(heading)+heading.box[3]&&Math.abs(cx(c)-cx(heading))<p.w*.106&&/[0-9]/.test(c.text)).sort((a,b)=>cy(a)-cy(b));
 }
 return p
}
async function start(){
 if(busy||!pending)return;
 busy=true;$('#go').disabled=true;$('#pick').disabled=true;
 try{
  state={...pending,hand:!pending.excel&&$('#hand').checked,pages:[],edits:[],zoom:1,page:0,tab:'alerts',refs:$('#refs').value.split(/\n/).filter(Boolean),selected:null,added:[]};
  if(state.excel)state.pages=openBook(state.bytes);
  else{
   const pages=pdf?pageNumbers($('#pages').value):[1];
   for(const n of pages){
    state.reading=pdf?'第 '+n+' 页':'照片';note(state.reading+'　正在读取…');state.pages.push(await readScan(n,state.pages.length))
   }
  }
  if(!state.pages.length)throw Error('没有可读内容');
  $('#page').innerHTML=state.pages.map((p,i)=>`<option value="${i}">${esc(p.name)}</option>`).join('');
  $('#fileTitle').textContent=state.file.name;$('#tools').hidden=state.excel;
  $('#save').textContent=state.excel?'导出原格式副本':'导出审校 PDF';$('#save').disabled=/\.xls$/i.test(state.file.name);
  $('#limit').textContent=state.excel?'只读公式缓存。改值后可重算同表简单乘法和连续 SUM，其他公式请在 Excel 内复核。旧版 XLS 只可导核对表。':'识别结果仅供核对。请逐笔核实手写数字、合并行和税费。PDF 批注副本会保留原页内容，不能替代签署原件。';
  $('#handSum').hidden=!state.hand;
  audit();$('#start').hidden=true;$('#desk').hidden=false;note('');window.scrollTo(0,0);
  if(!state.alerts.length)state.tab='rows';
  display();draw();select(state.alerts.find(a=>a.c)?.c||state.rows[0]?.anchor||state.pages[0].cells[0])
 }catch(e){msg(e)}finally{busy=false;$('#go').disabled=false;$('#pick').disabled=false}
}
function product(c,factor,required=false){
 const q=fixed(asNum(c[0]?.text),4),u=fixed(asNum(c[1]?.text),4);
 if(q==null||u==null)return null;
 const multiplier=required?fixed(asNum(factor?.text),4):10000n;
 if(!multiplier)return null;
 const v=round(q*u*multiplier,10000000000n);return v>maxFen?null:Number(v)
}
function scanAudit(p){
 const {cells,groups}=p;
 p.notes=[p.source];p.total=null;
 if(p.manual?.length){
  for(const c of p.manual.filter(c=>!c.excluded)){
   const near=cells.filter(t=>cx(t)<cx(c)-p.w*.22&&Math.abs(cy(t)-cy(c))<c.box[3]*.56);
   const name=near.map(c=>c.text).join(' ')||'手写金额',place=loc(c),amount=cents(c.text);
   p.rows.push({loc:place,name,cols:[null,null,c],amount,anchor:c,expected:null});
   if(!c.checked||amount==null)flag('逐笔核实金额　'+c.text,c,place)
  }
  return
 }
 if(!groups.length&&cells.length===0){p.notes.push('该页未提取到文字，请核实是否空白页');flag('未取到文字，请核实是否空白页',null,p.name);return}
 if(!groups.length){flag('未能可靠分列，可点原图数字校正或框选补录金额',cells[0],p.name);return}
 const sorted=groups.slice().sort((a,b)=>a.y-b.y);
 for(const [i,g] of sorted.entries()){
  const {cols,y,id,centers,radius,height}=g;
  const anchor=cols[2]||cols[1]||cols[0],expected=product(cols,g.factor,!!g.factorLabel),amount=cents(cols[2]?.text);
  const locRow=p.name+' · '+(id?'原序号 '+id.text:'明细 '+(i+1));
  const top=Math.max(y-height*1.7,(y+(sorted[i-1]?.y??0))/2),bottom=Math.min(y+height*1.7,(y+(sorted[i+1]?.y??p.h))/2);
  const names=cells.filter(c=>cy(c)>=top&&cy(c)<bottom&&cx(c)<centers[0]-radius[0]&&c!==id&&!asNum(c.text)&&!/^([小合总]计|预算合计|报价合计)[：:]?$/.test(c.text)).sort((a,b)=>Math.abs(cx(a)-cx(b))<height*1.6?cy(a)-cy(b):cx(a)-cx(b));
  const name=names.map(c=>c.text).join(' ')||'名称待核';
  const remark=cells.filter(c=>cy(c)>=top&&cy(c)<bottom&&cx(c)>centers[2]+radius[2]&&!asNum(c.text)).sort((a,b)=>cy(a)-cy(b)).map(c=>c.text).join('');
  const row={loc:locRow,name,cols,amount,expected,anchor,y,remark,factor:g.factor,factorLabel:g.factorLabel};p.rows.push(row);
  if(expected==null||amount==null||expected!==amount){
   const reason=expected==null?'数量、单价或计费次数不明，无法复算':(amount==null?'金额缺失或小数位异常':'行额与复算不同')+'，复算 '+fmt(expected);
   const price=cols[1],ambiguous=price&&/^\d{1,3}\.\d{3}$/.test(numeric(price.text))&&amount!=null&&product([cols[0],{text:price.text.replace('.','')}],g.factor,!!g.factorLabel)===amount;
   if(ambiguous)flag('单价小数点疑似千位符，请核对 '+price.text,price,locRow,price.text.replace('.',''));
   else flag(reason+' · '+name,anchor,locRow,expected!=null&&cols[2]?dec(BigInt(expected)):null)
  }
  for(const c of [...cols,g.factor])if(c&&!c.checked&&(c.score<90||c.recovered))flag((c.recovered?'二次定位':'识别存疑')+'，请核实 '+c.text,c,locRow);
  if(id&&sorted[i-1]?.id&&+id.text>+sorted[i-1].id.text+1)flag('序号跳行，核实是否缺项或标题分隔',id,locRow)
 }
 const taken=new Set(groups.flatMap(g=>g.cols)),{centers,radius,height}=groups[0];
 for(const c of cells.filter(c=>/自備|自备|甲供|自理|另计|另計/.test(c.text)))p.notes.push(c.text+'（'+loc(c)+'，未按缺价推断漏项）');
 for(const label of cells.filter(c=>/^(?:报价|含税报价|费用)?合计[：:]?$/.test(c.text.trim()))){
  const value=cells.filter(c=>cx(c)>cx(label)&&Math.abs(cy(c)-cy(label))<height*.68&&cents(c.text)!=null).sort((a,b)=>cx(b)-cx(a))[0];
  if(value&&!taken.has(value)){
   state.quoted.push({p,c:value,y:cy(value),amount:cents(value.text)});
   taken.add(value)
  }
 }
 const other=cells.filter(c=>!taken.has(c)&&Math.abs(cx(c)-centers[2])<radius[2]*1.3&&/\d/.test(c.text));
 for(const c of other.sort((a,b)=>cy(a)-cy(b))){
  const label=cells.filter(t=>cx(t)<cx(c)&&Math.abs(cy(t)-cy(c))<height*.57).map(t=>t.text).join('');
  const amount=cents(c.text),rate=label.match(/(\d+(?:\.\d+)?)%\s*税/);
  if(/优惠|折后|折扣/.test(label)){state.offer=amount;continue}
  let expected=null,kind='';
  if(/小[计計]/.test(label)){kind='分段小计';state.boundaries.push({p,y:cy(c),c,amount});continue}
  if(rate&&state.base!=null){kind='税额';expected=Math.round(state.base*Number(rate[1])/100);state.tax=amount}
  else if(/含税.*[总合]/.test(label)){kind='含税总额';if(state.base!=null&&state.tax!=null)expected=state.base+state.tax;state.gross=amount}
  else if(/总计|预算合计|总金额|合計|總計/.test(label)){state.base=amount;state.baseCell=c;continue}
  if(kind&&expected!=null&&amount!==expected)flag(kind+'识别或计算有差异，复算 '+fmt(expected),c,loc(c),dec(BigInt(expected)))
 }
}

function norm(s){return s.toLowerCase().normalize('NFKC').replace(/[\s\p{P}\p{S}]/gu,'')}
function audit(){
 Object.assign(state,{alerts:[],rows:[],boundaries:[],quoted:[],base:null,tax:null,gross:null,offer:null,baseCell:null});
 for(const p of state.pages){
  p.cells.forEach((c,i)=>Object.assign(c,{p:p.index,i}));p.rows=[];
  if(state.excel)bookAudit(p);else scanAudit(p);
  for(const c of p.cells.filter(c=>c.extra))p.rows.push({loc:loc(c),name:c.title||'补录',cols:[null,null,c],amount:cents(c.text),anchor:c,expected:null});
  state.rows.push(...p.rows)
 }
 const rows=state.rows;
 state.sum=rows.length&&rows.every(r=>r.amount!=null)?rows.reduce((s,r)=>s+r.amount,0):null;
 let from=0;
 for(const {c,p,y,amount} of state.boundaries){
  const end=rows.filter(r=>r.anchor.p<p.index||r.anchor.p===p.index&&r.y<y).length;
  const part=rows.slice(from,end);from=end;
  if(!part.length||part.some(r=>r.amount==null))continue;
  const expected=part.reduce((s,r)=>s+r.amount,0);
  if(amount!==expected)flag('分段小计与所选明细不一致，所选行 '+fmt(expected)+'，核实是否跨页',c)
 }
 if(state.quoted.length){
  let start=0;
  for(const {p,c,y,amount} of state.quoted){
   const end=rows.filter(r=>r.anchor.p<p.index||r.anchor.p===p.index&&r.y<y).length;
   const section=rows.slice(start,end);start=end;
   const sum=section.every(r=>r.amount!=null)?section.reduce((s,r)=>s+r.amount,0):null;
   p.notes.push('原报价合计 '+fmt(amount)+'，提取 '+section.length+' 行，行额合计 '+fmt(sum));
   if(amount!==sum)flag('报价合计 '+fmt(amount)+'，所选行 '+fmt(sum)+'，请复核跨页与漏项',c)
  }
  state.base=state.quoted.reduce((s,t)=>s+t.amount,0);state.baseCell=null;
  if(start<rows.length)flag('最后一笔合计之后仍有明细，请核实页码范围',rows[start].anchor)
 }
 if(state.hand){
  state.base=cents($('#written').value);
  const pending=rows.filter(r=>!r.anchor.checked||r.amount==null).length;
  $('#compareHand').textContent=pending?'还有 '+pending+' 笔待核':state.base==null?'未填写原合计':state.sum===state.base?'与原合计一致':'差额 '+fmt(state.sum-state.base);
  if(state.base!=null&&state.sum!==state.base)flag('手写金额合计与原合计未对齐，请查漏行或重复框',rows[0]?.anchor,'手写合计');
 }
 if(state.baseCell&&state.sum!=null&&state.base!==state.sum)flag('所选明细与总计不符，差额 '+fmt(state.sum-state.base)+'，检查所选页和漏行',state.baseCell);
 state.matches=state.refs.map((name,i)=>{
  const found=rows.filter(r=>norm(r.name).includes(norm(name))&&norm(name)&&!/不含|另计|不包|另計/.test(r.name));
  const key=norm(name);
  const pairs=Array.from({length:Math.max(0,key.length-1)},(_,j)=>key.slice(j,j+2));
  const candidates=found.length?[]:rows.map(r=>{
   const target=norm(r.name+' '+(r.remark||''));
   const score=pairs.filter(pair=>target.includes(pair)).length;
   let j=0;for(const ch of target)if(ch===key[j])j++;
   return {r,score:score+(j===key.length?2:0)}
  }).filter(x=>x.score>=Math.max(1,Math.floor(key.length/3))).sort((a,b)=>b.score-a.score).slice(0,3).map(x=>x.r);
  return {name,i,found,candidates}
 });
 for(const m of state.matches)if(!m.found.length)flag('「'+m.name+'」'+(m.candidates.length?'近似项：'+rowTitle(m.candidates[0]):'明细未匹配，核实是否合并、别名或漏报'),m.candidates[0]?.anchor,'清单第 '+(m.i+1)+' 行');
 const all=rows.map(r=>r.name+' '+(r.remark||'')).join(' ');
 if(/喷绘|写真|背景板|桁架|舞台搭建|导视牌|展板/.test(all)){
  for(const [name,test] of [['运输',/运输|运费|物流|配送/],['安装拆卸',/安拆|拆装|安装|搭建人工|拆卸|搭建人员.{0,16}(?:撤场|撤展|拆除)/],['结构支撑',/桁架|结构|支撑|支架|背架/]]){
   if(!test.test(all))flag('请核实是否已含'+name+'费用',rows.find(r=>/喷绘|写真|背景板|桁架|舞台搭建|导视牌|展板/.test(r.name))?.anchor,'配套核对')
  }
 }
}
function rowTitle(r){return r.name.slice(0,25)+(r.remark?' · 备注 '+r.remark.slice(0,55):'')}
function display(){
 const s=state,labels=[['已取明细',s.rows.length],['行额合计',fmt(s.sum)],['乘积相符',s.rows.filter(r=>r.expected!=null&&r.expected===r.amount).length+' / '+s.rows.length],['待核事项',s.alerts.length]];
 if(s.quoted.length)labels.push(['原报价合计',fmt(s.base)]);
 if(s.tax!=null)labels.push(['税额',fmt(s.tax)]);
 if(s.gross!=null)labels.push(['含税',fmt(s.gross)]);
 if(s.offer!=null)labels.push(['优惠后',fmt(s.offer)]);
 $('#stats').innerHTML=labels.map(([n,v])=>`<div>${n}<b>${v}</b></div>`).join('');
 for(const b of document.querySelectorAll('[data-tab]'))b.classList.toggle('on',s.tab===b.dataset.tab);
 $('#refBox').hidden=s.tab!=='refs';
 const links=[];
 function line(place,text,tail,c,suggest,warning=false){
  const n=links.push({c,suggest})-1;
  return `<button class="row ${warning?'warn':''}" data-link="${n}"><span><small>${esc(place)}</small>${esc(text)}</span><strong>${esc(tail)}</strong></button>`
 }
 const info=t=>'<div class="note">'+esc(t)+'</div>';
 let html='';
 if(s.tab==='alerts')html=s.alerts.map(a=>line(a.place,a.text,a.c?'定位 ↗':'查漏',a.c,a.suggest,true)).join('')||info('已识别范围内未发现复算差异。仍需对照原单核实完整性。');
 if(s.tab==='rows')html=s.rows.map(r=>line(r.loc+'　'+(r.cols[0]?.text||'—')+' × '+(r.factorLabel?(r.factor?.text||'—')+'（'+r.factorLabel+'） × ':'')+(r.cols[1]?.text||'—'),r.name,fmt(r.amount),r.anchor,null,r.amount!==r.expected||r.amount==null)).join('')||info('没有可核算明细');
 if(s.tab==='edits')html=s.edits.slice().reverse().map(e=>line(loc(e.c),e.before+' → '+e.after,'定位 ↗',e.c)).join('')||info("尚无人工修改。点击左侧原件可修改识别结果。");
 if(s.tab==='refs')html=s.matches.map(m=>{
  const hits=m.found.length?m.found:m.candidates;
  if(!hits.length)return line('清单 '+(m.i+1)+'　无对应明细',m.name,'待核',null,null,true);
  return hits.map(r=>line('清单 '+(m.i+1)+' · '+r.loc,m.name+'　'+rowTitle(r),m.found.length?'文字匹配':'近似待核',r.anchor,null,!m.found.length)).join('')
 }).join('');
 if(s.tab==='alerts'||s.tab==='rows'){
  if(!s.refs.length)html+=info('未给点位清单，无法判定是否漏报。请在「查漏」中粘贴原始需求。');
  for(const p of s.pages)html+=info(p.name+' · '+p.notes.join(' / '))
 }
 $('#list').innerHTML=html;
 $('#list').onclick=e=>{
  const el=e.target.closest('[data-link]');if(!el)return;
  const {c,suggest}=links[el.dataset.link];
  if(!c){s.tab='refs';display();$('#refs').focus();return}
  $('#list .on')?.classList.remove('on');el.classList.add('on');select(c,suggest)
 }
}
function draw(){
 const p=state.pages[state.page],view=$('#view');$('#page').value=state.page;
 if(state.excel){
  const rows=excelRows(p.sheet),count=Math.max(0,...rows.map(r=>r.row.length));
  if(count*rows.length>140000)throw Error('表格区域过大，请单独提取报价页');
  view.innerHTML='<table><thead><tr><th></th>'+Array.from({length:count},(_,j)=>'<th>'+XLSX.utils.encode_col(j)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr><th>'+r.n+'</th>'+Array.from({length:count},(_,j)=>{
   const c=p.byAddr[addr(r.n,j)];return c?`<td data-i="${c.i}">${esc(c.text)}</td>`:'<td></td>'
  }).join('')+'</tr>').join('')+'</tbody></table>'
 }else{
  view.innerHTML=`<div class="sheet" style="width:${100*state.zoom}%">${p.cells.map((c,i)=>{
   const [x,y,w,h]=c.box;return `<button data-i="${i}" title="${esc(c.text)}" class="mark" style="left:${100*x/p.w}%;top:${100*y/p.h}%;width:${100*w/p.w}%;height:${100*h/p.h}%"></button>`
  }).join('')}</div>`;
  $('.sheet').prepend(p.canvas);bindDrawing(p)
 }
 view.onclick=e=>{const c=p.cells[e.target.dataset.i];if(c)select(c)};
}
function bindDrawing(p){
 const el=$('.sheet');let start=null;
 el.onpointerdown=e=>{if(!el.classList.contains('drawing'))return;el.setPointerCapture(e.pointerId);start=[e.clientX,e.clientY]};
 el.onpointerup=e=>{
  if(!start)return;
  const r=el.getBoundingClientRect(),[x,y]=start;start=null;el.classList.remove('drawing');$('#add').classList.remove('on');
  const box=[(Math.min(x,e.clientX)-r.left)*p.w/r.width,(Math.min(y,e.clientY)-r.top)*p.h/r.height,Math.abs(e.clientX-x)*p.w/r.width,Math.abs(e.clientY-y)*p.h/r.height];
  if(box[2]<4||box[3]<4)return note('请拖出矩形选中要补录的金额');
  const title=prompt("补录项目名称");if(!title)return;
  const text=prompt("请照原件填写金额");if(cents(text)==null)return note("未补录，请填写有效金额");
  note('');const c={box,text,original:'',checked:true,extra:true,title,score:100};
  p.cells.push(c);state.edits.push({c,before:'补录 '+title,after:text});audit();draw();display();select(c)
 }
}
function select(c,suggest){
 if(!c){$('#editor').textContent='请选择原件上的内容';return}
 if(c.p!==state.page){state.page=c.p;draw()}
 state.selected=c;const el=$('#view [data-i="'+c.i+'"]');$('#view .on')?.classList.remove('on');
 el?.classList.add('on');
 if(el){
  const v=$('#view'),a=el.getBoundingClientRect(),b=v.getBoundingClientRect();
  v.scrollTop+=a.top-b.top+(a.height-b.height)/2;
  v.scrollLeft+=a.left-b.left+(a.width-b.width)/2
 }
 const locked=c.formula||/\.xls$/i.test(state.file.name),desc=c.formula?'公式保留 · ='+c.formula:c.checked?'已人工确认':state.excel?'原值 '+c.original:'识别 '+c.score+' 分，需对照原图';
 const row=state.rows.find(r=>r.cols.includes(c)||r.factor===c);
 $('#editor').innerHTML=`<b>${esc(loc(c))}</b>　${esc(desc)}<div class="actions">${row?.factor?`<button id="factor">${esc(row.factorLabel)} ${esc(row.factor.text)}</button>`:''}${row?row.cols.map((x,i)=>x?`<button data-col="${i}">${['数量','单价','金额'][i]} ${esc(x.text)}</button>`:'').join(''):''}</div><div class="actions"><input aria-label="核对值" id="value" value="${esc(c.text)}" ${locked?'readonly':''}>${locked?'请修改来源格':`${suggest?'<button id="use">填入 '+esc(suggest)+'</button>':''}<button class="primary" id="apply">确认</button>${c.original!==c.text&&!c.extra?'<button id="undo">还原</button>':''}`}</div>`;
 if($('#factor'))$('#factor').onclick=()=>select(row.factor);
 for(const b of document.querySelectorAll('[data-col]'))b.onclick=()=>select(row.cols[b.dataset.col]);
 if(!state.excel){
  const preview=document.createElement('canvas'),p=state.pages[c.p],[x,y,w,h]=c.box;
  preview.width=440;preview.height=96;preview.style='display:block;max-width:100%;height:48px;margin:6px 0';
  const ctx=preview.getContext('2d'),k=Math.min(70/h,360/w);
  ctx.drawImage(p.canvas,220-(x+w/2)*k,48-(y+h/2)*k,p.w*k,p.h*k);ctx.strokeStyle='#ed8413';ctx.lineWidth=2;ctx.strokeRect(218-w*k/2,46-h*k/2,w*k+4,h*k+4);
  $('#editor').prepend(preview);
  if(p.manual?.includes(c)){
   const skip=document.createElement('button');skip.textContent=c.excluded?'恢复计入':'不计入（重框 / 非金额）';$('#editor').append(skip);
   skip.onclick=()=>{c.excluded=!c.excluded;state.edits.push({c,before:c.text,after:c.excluded?'不计入':'恢复计入'});audit();display();select(c)}
  }
  if(c.extra){
   const rm=document.createElement('button');rm.textContent='撤回补录';$('#editor').append(rm);
   rm.onclick=()=>{p.cells=p.cells.filter(x=>x!==c);state.edits=state.edits.filter(e=>e.c!==c);audit();display();draw();select(p.cells[0])}
  }
 }
 if(locked)return;
 if($('#use'))$('#use').onclick=()=>$('#value').value=suggest;
 const update=(text,checked=true)=>{
  if(state.pages[c.p].manual?.includes(c)&&cents(text)==null)return note('请照原件填写有效金额。若为重复识别区域，请选择不计入。');
  if(!text.trim()||text.length>2048||c.num&&(!/^-?\d+(\.\d+)?$/.test(text)||!Number.isFinite(+text))||c.extra&&cents(text)==null)return note("请核实输入格式，数值格只填数字");
  note('');if(c.text!==text)state.edits.push({c,before:c.text,after:text});
  c.text=text;c.checked=checked;
  audit();display();draw();select(state.hand&&checked&&state.alerts.find(a=>a.c&&!a.c.checked)?.c||c)
 };
 $('#apply').onclick=()=>update($('#value').value);
 $('#value').onkeydown=e=>{if(e.key==='Enter')$('#apply').click()};
 if($('#undo'))$('#undo').onclick=()=>update(c.original,false);
}
$('#pick').onchange=e=>choose(e.target.files[0]);$('#go').onclick=start;
$('#drop').ondragover=e=>{e.preventDefault();$('#drop').classList.add('over')};$('#drop').ondragleave=()=>$('#drop').classList.remove('over');
$('#drop').ondrop=e=>{e.preventDefault();$('#drop').classList.remove('over');choose(e.dataTransfer.files[0])};
$('#page').onchange=e=>{state.page=+e.target.value;draw();select(state.pages[state.page].cells[0])};
$('#written').oninput=()=>{audit();display()};
$('#reset').onclick=()=>{
 if(state.edits.length&&!confirm('更换文件将清除本次修改，确定继续？'))return;
 pdf?.destroy();pending=pdf=null;state={};note('');
 $('#view').onclick=$('#list').onclick=null;
 for(const s of ['view','list','editor','page','stats','fileTitle','chosen'])$('#'+s).replaceChildren();
 for(const s of ['pick','refs','written','pages'])$('#'+s).value='';
 $('#desk').hidden=$('#config').hidden=true;$('#start').hidden=false;window.scrollTo(0,0)
};
for(const b of document.querySelectorAll('[data-tab]'))b.onclick=()=>{state.tab=b.dataset.tab;display();$('#list').scrollTop=0};
$('#compare').onclick=()=>{state.refs=$('#refs').value.split(/\n/).map(s=>s.trim()).filter(Boolean);audit();display()};
for(const [id,step] of [['#plus',.5],['#minus',-.5]])$(id).onclick=()=>{state.zoom=Math.max(1,Math.min(4,state.zoom+step));draw();if(state.selected?.p===state.page)select(state.selected)};
$('#add').onclick=()=>{const active=$('.sheet').classList.toggle('drawing');$('#add').classList.toggle('on',active);note(active?'在原图上拖出矩形，补录一笔未识别的金额。':'')};
$('#csv').onclick=()=>saveTable();$('#save').onclick=()=>downloadCopy();


if(window.parent!==window){
 document.querySelector('header').hidden=true;
 window.addEventListener('message',e=>{
  if(e.source!==window.parent||e.origin!==location.origin||e.data?.kind!=='quote-project')return;
  const box=$('#projectRef');box.hidden=false;
  box.innerHTML='<b>'+esc(e.data.title)+'</b> · 原件留在当前浏览器。识别后可按本项目物料名称查漏，名称相同的点位需用项目回签单逐项核对。<button id="useProject">使用项目物料名称</button>';
  $('#useProject').onclick=()=>{
   $('#refs').value=e.data.items.join('\n');
   if(state.pages?.length&&!$('#desk').hidden){state.tab='refs';$('#compare').click()}
   else note('已带入项目物料名称，识别后将在查漏页显示匹配结果。')
  }
 });
}

