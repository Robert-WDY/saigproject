'use strict';
const projects=[];
let current=-1,dirty=false,busy=false;
const active=()=>projects[current];
function status(s){$('#status').textContent=s}
function effectiveInstall(d,r){
 if(r.install)return r.install;
 if(d.install==='未注明免装')return '无需安装';
 if(!installation(r))return '';
 return d.install==='逐项确认'?'待核安装费':d.install
}
function flags(d){
 const list=[];
 if(scaled(d.total)!==scaled(d.before))list.push((d.cell||'合计')+'  '+(d.formula||'')+' 原合计 '+d.total+' 元，逐项复算 '+d.before+' 元，差额 '+dec(precise(d.before)-precise(d.total))+' 元。');
 const seq=d.rows.filter(r=>r.no&&r.no!==r.next);
 if(seq.length)list.push('原序号跳号或重复，按主项重排 '+seq.length+' 处，保留合并分组。');
 const typo=d.rows.filter(r=>cleanSpec(r.initial.spec)!==r.initial.spec);
 if(typo.length)list.push('已修正 '+typo.length+' 处“克纸纸”重复字。');
 for(const r of d.rows){
  if(!r.unit&&!r.fixed)list.push(r.loc+' '+r.name+' 缺计量单位');
  if(!r.fixed&&precise(r.initial.amount)!==lineValue({...r,...r.initial}))list.push(r.loc+' '+r.name+' 原金额与数量 × 单价不符，需确认。');
  if(/一组\d+个/.test(r.spec)&&r.unit==='个')list.push(r.loc+' 数量单位为个，技术参数含整组数量，确认采购单位');
  if(/毛巾/.test(r.name)&&/\d+mm/.test(r.spec))list.push(r.loc+' 毛巾尺寸原文用 mm，请核实际单位');
  if(/胶装打印/.test(r.name)&&!r.spec)list.push(r.loc+' 需确认开本、页数及纸张');
 }
 for(const r of d.rows.filter((r,i,all)=>all.findIndex(a=>a.name===r.name)===i)){
  const same=d.rows.filter(a=>a.name===r.name&&!a.fixed);
  if(new Set(same.map(x=>x.price)).size>1)list.push(r.name+' 同名异价，保留各行。'+same.map(x=>x.loc+' ¥'+x.price).join('、'))
 }
 return [...list,...d.conflicts||[],...(d.checks||[]).filter(x=>/相差|混合多个|未按原名/.test(x))]
}
function ready(d){
 if(!d.rows.length)return ['仅生成概念方案，尚无报价明细'];
 const blockers=d.acceptDifference&&d.basis?.trim()?[]:liveIssues(d);
 if(d.plan?.groups.length&&(!d.plan.map||d.plan.groups.some(g=>!g.pin||!g.page)))blockers.push('待关联点位图、落点和方案页');
 if(d.rows.some(r=>effectiveInstall(d,r)==='待核安装费'))blockers.push('安装费尚未确认');
 if(d.rows.some(r=>r.fixed===false&&!r.unit))blockers.push('缺计量单位');
 if(d.ext==='pdf'&&d.conflicts?.length)blockers.push('合同数量或规格不一致');
 if(!d.manual)blockers.push('待负责人确认范围与计价');
 return blockers
}
const field=(label,k,val,options=null,i=-1)=>{const attr=`data-k="${k}" data-i="${i}" aria-label="${E(label)}"`;
 const node=options==='area'?`<textarea ${attr} rows="2">${E(val)}</textarea>`:options?`<select ${attr}>${options.map(o=>`<option value="${E(o)}" ${o===val?'selected':''}>${E(o||'跟随项目')}</option>`).join('')}</select>`:`<input ${attr} value="${E(val)}">`;
 return i>=0?node:`<label class="field">${label}${node}</label>`
};
function planPanel(d){
 const p=d.plan;if(!p)return '';
 const select=n=>'<option value="0">选择页码</option>'+p.pages.map((s,i)=>`<option value="${i+1}" ${n===i+1?'selected':''}>第 ${i+1} 页</option>`).join('');
 return `<h3>${E(p.file)} · ${p.pages.length} 页</h3>
 <div class="pictures">${p.pages.map((s,i)=>`<label><img src="${E(s)}" alt="方案第 ${i+1} 页">第 ${i+1} 页</label>`).join('')}</div>
 ${p.groups.length?`<p>按报价原表分组。对照配图选择效果页，再选底图和点位，在图上点击标记。点错可重标，切换底图将清空落点。编号仅用于本次交接。</p>
 <div class="pictures">${p.groups.map((g,i)=>`<label>${g.img?`<img src="${E(g.img)}" alt="${E(g.id)} 报价配图">`:''}<b>${E(g.id)}</b> ${E(g.items.join('、'))}<select data-plan="${i}">${select(g.page)}</select></label>`).join('')}</div>
 <div class="grid"><label>点位底图<select id="planMap">${select(p.map)}</select></label><label>待标点位<select id="pinIndex">${p.groups.map((g,i)=>`<option value="${i}">${E(g.id+' '+g.items[0])}</option>`).join('')}</select></label><span id="pinInfo"></span></div>
 <div id="planBoard" style="position:relative;cursor:crosshair"></div>`:'<p>请关联对应的报价原件。</p>'}`
}
function showPins(d){
 const b=$('#planBoard'),p=d.plan;if(!b)return;
 b.innerHTML=p.map?`<img style="display:block;width:100%" src="${E(p.pages[p.map-1])}" alt="点位底图">`+p.groups.filter(g=>g.pin).map(g=>`<b style="position:absolute;left:${Number(g.pin.x)}%;top:${Number(g.pin.y)}%;transform:translate(-50%,-50%);color:white;background:#a83125;padding:2px 6px;border-radius:12px">${E(g.id)}</b>`).join(''):'';
 $('#pinInfo').textContent='已落点 '+p.groups.filter(g=>g.pin).length+' / '+p.groups.length
}
function requestPanel(d){
 const item=(l,k,kind)=>field(l,k,d[k],kind);
 return `<details ${d.ext==='brief'||d.plan?'open':''}><summary>补充客户需求或关联点位 · 可直接选方案 PDF</summary>
 ${item('客户原话','brief','area')}<div class="row"><button id="extract" class="slim">整理为设计需求</button><small>识别已写明的信息，空缺项留待补充。缺尺寸仅出概念稿。</small></div>
 <div class="grid">${[['主题','title'],['活动类型','kind'],['时间','date'],['场地','place'],['人数','people'],['预算（可待定）','budget']].map(a=>item(...a)).join('')}</div>
 ${item('布置范围','scope')+item('设计思路','idea','area')+item('实测尺寸、动线与场地限制','bounds')}
 <div class="grid"><label>现场照片<input type="file" id="photo" accept="image/*"></label><label>关联方案 PDF 或点位 JSON<input type="file" id="attach" accept=".pdf,.json"></label>${d.ext==='brief'?'<label>关联报价原件<input type="file" id="join" accept=".xlsx,.docx,.pdf"></label>':''}</div>
 ${planPanel(d)}
 <div class="pictures">${d.photo?`<img alt="现场照片" src="${E(d.photo)}">`:''}${d.route&&!d.plan?d.route.maps.slice(0,3).map(m=>`<img src="${E(m.img)}" alt="${E(m.name)}">`).join(''):''}</div>
 </details>`
}
function table(d){
 return `<div class="scroll"><table><thead><tr>${['来源 / 项目','规格与面积复核','单位','数量','单价','金额','安装及交接'].map(x=>'<th>'+x+'</th>').join('')}</tr></thead><tbody>${d.rows.map((r,i)=>{
 const set=(l,k,kind)=>field(r.loc+l,k,r[k],kind,i);
 const metric=/平方|㎡|m²/.test(r.unit),pdf=d.ext==='pdf';
 return `<tr class="${effectiveInstall(d,r)==='待核安装费'?'attention':''}">
 <td><small>${E(r.loc)} ${r.paramPage?'↔ P'+E(r.paramPage):''}</small><b>${E(r.name)}</b><small>${r.point==='ALL'?'':E(r.point)} ${E(r.material)}</small>
 ${d.route&&!d.plan?set('点位','point',['',...d.route.nodes.map(n=>n.id)]):''}</td>
 <td><span id="spec${i}">${E(r.spec)}</span><small id="area${i}">${E(reviewArea(r))}</small>
 ${pdf?'':`<details><summary>修改规格 / 备注</summary>${set('规格','spec','area')}${d.ext==='xlsx'&&d.cols[7]>=0&&!r.hasImage?set('备注','note','area'):''}</details>`}
 ${metric?'<small>套数 × 原计价量</small>'+set('套数','mult'):''}</td>
 <td>${r.fixed?'整项':pdf?E(r.unit):set('单位','unit')}</td>
 <td>${r.fixed?'—':pdf?E(r.q):set('数量','q')}<small>${r.fixed?'':'原 '+E(r.initial.q)}</small></td>
 <td>${r.fixed||pdf?E(r.price):set('单价','price')}</td><td class="num"><b id="sum${i}"></b><small>原 ${E(r.initial.amount)}</small></td>
 <td>${set('安装','install',['','已含','单列已报价','无需安装','另委托','待核安装费'])}<small id="ins${i}">${E(effectiveInstall(d,r))}</small><small id="note${i}">${E(r.note)} ${E(safety(r))}</small>${set('交接说明','action','area')}</td></tr>`
 }).join('')}</tbody></table></div>`
}
function refresh(){
 const d=active();if(!d)return;
 try{
 const t=rollup(d),pending=ready(d);
 $('#numbers').innerHTML=[['原表合计',d.total],['全部原明细',d.before],[d.tax==='未定'?'当前明细':'未税合计',dec(t.net)],[d.tax==='未定'?'复核合计 · 原口径':'含税合计',dec(t.gross)]].map(([k,v])=>`<div><small>${k}</small><b>¥${cash(precise(v))}</b></div>`).join('');
 const area=d.rows.filter(r=>/^(平方|平方米|㎡|m2|m²)$/.test(r.unit)).reduce((a,r)=>a+precise(r.q,6),0n);
 $('#amount').textContent=(d.tax==='未定'?'未另加税':d.tax+' '+d.rate+'%　税额 '+cash(t.vat)+' 元')+'　'+words(t.gross)+(area?'　面积计价共 '+decimalText(area,6)+' ㎡':'');
 for(const [i,r] of d.rows.entries()){
  $('#sum'+i).textContent=cash(t.sums[i]);$('#area'+i).textContent=reviewArea(r);
  $('#ins'+i).textContent=effectiveInstall(d,r);
  $('#note'+i).textContent=[r.note,safety(r)].filter(Boolean).join(' ');
  $('#spec'+i).textContent=exportSpec(r);
  $('#ins'+i).closest('tr').classList.toggle('attention',effectiveInstall(d,r)==='待核安装费')
 }
 const now=liveIssues(d);
 $('#live').textContent=now.length?'当前差异　'+now.join('　'):'当前未发现汇总数量、条幅高度或相邻封面封底尺寸冲突。仍需核实计价和范围。';
 $('#exception').hidden=!now.length;
 $('#result').textContent=pending.join('　')||'负责人已复核 · 修改明细后需重新确认';
 $('#download').textContent=!d.rows.length?'下载概念方案':pending.length?'下载待核包':'下载交付包';
 $('#download').disabled=false
 }catch(err){$('#numbers').textContent='请修正输入';$('#amount').textContent=err.message;$('#download').disabled=true;$('#result').textContent='暂停导出'}
}
function render(){
 const d=active();$('#intro').hidden=!!d;
 $('#tools').hidden=!d;
 $('#jump').hidden=!d?.rows.length;
 $('#files').hidden=!d&&!unsaved.size;
 document.body.classList.toggle('editing',!!d);
 if(!d)$('#view').replaceChildren();
 $('#files').innerHTML=projects.map((a,i)=>`<button class="${i===current?'on':''}" data-switch="${i}">${E(a.title)}</button>`).join('');
 if(!d)return;
 const a=flags({...d,rows:d.rows.map(r=>({...r,...r.initial}))});
 $('#view').innerHTML=`<article><div class="row"><h2>${E(d.title)}</h2><small>${E(d.file)}　${d.rows.length} 项 ${d.route?' · '+d.route.nodes.length+' 个点位':''}</small></div>
 ${isConcept(d)?'<button id="goDesign">前往新方案设计 ↓</button>':''}
 ${requestPanel(d)}
 ${isConcept(d)?NewConcept.panel(d):''}
 <div ${!d.rows.length?'hidden':''}>
 <div class="metrics" id="numbers"></div><small id="amount"></small>
 <div class="grid">${field('税费口径','tax',d.tax,['未定','已含','另加'])+field('税率 %','rate',d.rate)+field('安装约定','install',d.install,['逐项确认','未注明免装','已含','单列已报价','另委托'])}</div>
 ${field('已确认的计价依据与范围（内部）','basis',d.basis,'area')}
 ${d.ext==='docx'?field('写入 Word 表后说明（对客户可见，留空保留原样）','customerNote',d.customerNote||''):''}
 ${field('交付时间','delivery',d.delivery)}
 <div class="soft" id="live"></div>
 <label class="check" id="exception" hidden><input type="checkbox" id="acceptDiff" ${d.acceptDifference?'checked':''}>保留上述差异，已在内部计价依据中写明原因</label>
 ${a.length?`<details class="warn" ${!d.manual?'open':''}><summary>原单发现 · ${a.length} 条（原始记录）　序号、合计、明确错字自动处理，价格与安装由人确认</summary><ul>${a.map(x=>'<li>'+E(x)+'</li>').join('')}</ul></details>`:''}
 <details id="itemList" ${!d.manual?'open':''}><summary>逐项核对与修改　/　${d.rows.length} 行</summary><p><small>面积按标注单位换算，无单位的三位数尺寸暂按毫米。分片、整体和材料损耗分别核实，参考面积不会覆盖计价量。合同保留原件。</small></p>
 <div class="findRow"><input type="search" id="rowQuery" aria-label="筛选报价明细" placeholder="输入项目、规格或原表位置"><button id="resetQuery">全部 ${d.rows.length} 项</button></div><small id="matches" role="status"></small>
 ${table(d)}</details>
 <label class="check"><input type="checkbox" id="manual" ${d.manual?'checked':''}>已核对同名异价、施工图差异、安装费用及计费依据</label></div>
 <div class="row deliver"><span id="result"></span><div class="actions"><button id="keep">下载项目备份</button><button class="primary" id="download">下载交付包</button></div></div>
 ${isConcept(d)?'<small>新提案和交付包不使用图片原件。内部包保留原表样式、配图及审核信息，请勿外发。</small> '+(d.rows.length?'<button id="internalOnly">内部复核包（含原表素材）</button>':''):'<small>交付包内含内部核对记录。对外仅发送确认后的客户文件。</small>'}</article>`;
 for(const input of document.querySelectorAll('input[data-k]')){
  if(['q','price','rate','mult'].includes(input.dataset.k))input.inputMode='decimal'
 }
 showPins(d);refresh()
}

function brief(){
 return {title:'新活动',file:'客户需求',ext:'brief',rows:[],brief:'',total:'0',before:'0',tax:'未定',install:'逐项确认',raw:new Uint8Array()}
}
function extract(d){
 const s=d.brief||'',match=re=>s.match(re)?.[0];
 d.kind ||=match(/运动会|开幕式|年会|周年庆典|发布会|招商推介会|跨年活动|开业|毕业典礼|交流大会|节庆活动|演出|展演/);
 if(d.title==='新活动')d.title=s.match(/[《“](.*?)[》”]/)?.[1]||d.kind||'新活动';
 d.people ||=match(/\d+\s*人/);d.date ||=match(/(?:\d{4}年)?\d+月\d+[日号]/);
 d.budget ||=match(/\d+(?:\.\d+)?万?\s*(?:[~～至到-]\s*\d+)?万?元/)||'待定';
 d.place ||=s.match(/(?:地点[为：:]?|在)([^，。；\n]{2,30}?(?:酒店|宴会厅|广场|体育场|学校|大厅|商场|公园|会场|剧院))/)?.[1];
 d.bounds ||=match(/长\s*[\d.]+米[，,、 ]*宽\s*[\d.]+米[，,、 ]*(?:净)?高\s*[\d.]+米/);
 const items=['舞台','签到','打卡','导视','入口','市集','指引','合影','背景板','展台','颁奖台'].filter(t=>s.includes(t));
 d.scope ||=items.join('、');
 d.idea ||= /亲子|毕业|幼儿/.test(s)?'用低位互动造型组织家庭合影，入口和签到分流，核查边角与通行空间。':/运动会|体育/.test(s)?'开闭幕式主视觉朝向看台，检录、引导与颁奖区分开，保留跑道和运动员通道。':/招商|推介|行业/.test(s)?'入口设置签到和导向，主会场突出主题与发言区，侧区安排展示和交流。':/市集|打卡|文旅|展演/.test(s)?'沿客流布置导向与合影点，将停留区移出主通道，用统一主题串联各区域。':'优先确定入口、主视觉和人流方向，按客户标识统一配色，复测后确定画面尺寸。'
}
function routeCheck(r){
 if(r?.version!=='route-1'||!Array.isArray(r.maps)||!r.maps.every(m=>!m.img||safeImage(m.img))||!Array.isArray(r.nodes))throw Error('请使用多点位项目 JSON');
 return r
}
function restore(d){
 if(d.format!=='field-2'||!Array.isArray(d.rows)||d.rows.length>1200||typeof d.raw!=='string')throw Error('请选择已保存的核对项目');
 if(d.route)routeCheck(d.route);
 if(d.photo&&!safeImage(d.photo))throw Error('图片格式不支持');
 if(d.plan&&(!Array.isArray(d.plan.pages)||!d.plan.pages.every(safeImage)||d.plan.groups.some(g=>g.img&&!safeImage(g.img))))throw Error('方案图片格式不支持');
 d.raw=decode64(d.raw);return d
}
const unsaved=new Set();
function remember(d,now=false){
 unsaved.add(d);
 FieldDesk.schedule(d,()=>{
  let detail=d.file;
  if(d.rows.length){
   try{detail=d.rows.length+' 项 · ¥'+cash(rollup(d).gross)+' · '+(ready(d).length?'待核对':'已复核')}
   catch{detail='输入待修正'}
  }else detail=d.plan?'布置方案 · '+d.plan.pages.length+' 页':'活动需求草稿';
  return {meta:{kind:'quote',title:d.title||d.file,file:d.file,detail},value:d}
 },()=>{unsaved.delete(d);dirty=unsaved.size>0},now)
}
function add(d){
 if(d.ext==='xlsx')for(const r of d.rows)r.hasImage=!!r.hasImage;
 projects.push(d);current=projects.length-1;render();if(!window.seed)remember(d,true)
}
async function openFiles(files){
 if(busy)return;busy=true;
 const errors=[];
 for(const f of files){
  try{
   status('本机读取 '+f.name);
   if(/\.json$/i.test(f.name)){
    const d=JSON.parse(await f.text());
    if(d.version==='route-1'){const route=routeCheck(d);add({...brief(),title:d.title,route,brief:d.subtitle})}
    else add(restore(d))
   }else add(await readSource(f))
  }catch(e){errors.push(f.name+' · '+e.message)}
 }
 busy=false;status(errors.join('　'))
}
$('#src').disabled=false;
$('#src').onchange=async e=>{await openFiles([...e.target.files]);e.target.value=''};
$('#blank').onclick=()=>{add(brief());status('')};
$('#files').onclick=e=>{if(e.target.dataset.switch!=null){current=Number(e.target.dataset.switch);status('');render()}};
function change(d){dirty=true;d.manual=false;d.acceptDifference=false;$('#acceptDiff').checked=false;$('#manual').checked=false;remember(d)}
$('#view').oninput=e=>{
 const el=e.target,{i,k}=el.dataset,d=active();
 if(el.id==='rowQuery'){matchRows(el.value);return}
 if(el.id==='manual'){d.manual=el.checked;dirty=true;remember(d);refresh();return}
 if(el.id==='acceptDiff'){const yes=el.checked;change(d);d.acceptDifference=el.checked=yes;refresh();return}
 if(NewConcept.update(d,el)){dirty=true;remember(d);return}
 if(!k)return;
 if(k==='title')d.titleChanged=true;
 NewConcept.invalidate();change(d);const r=i==='-1'?d:d.rows[+i];r[k]=el.value;
 if(k==='mult'){
  const multiplier=scaled(el.value,0);r.q=multiplier?decimalText(precise(r.initial.q,6)*multiplier,6):'';
  $('input[data-k=q][data-i="'+i+'"]').value=r.q
 }
 if(k==='q'){r.mult='1';const m=$('input[data-k=mult][data-i="'+i+'"]');if(m)m.value='1'}
 refresh()
};
$('#view').onchange=async e=>{
 const t=e.target,f=t.files?.[0],d=active();
 if(t.dataset.plan!=null||t.id==='planMap'){
  if(t.id==='planMap'){d.plan.map=Number(t.value);for(const g of d.plan.groups)delete g.pin}
  else d.plan.groups[+t.dataset.plan].page=Number(t.value);
  syncPlan(d);NewConcept.invalidate();change(d);showPins(d);refresh();return
 }
 if(!f)return;
 try{
  if(t.id==='photo'){
   const src=URL.createObjectURL(f),im=new Image();im.src=src;
   try{await im.decode()}finally{URL.revokeObjectURL(src)}
   const k=Math.min(1,1600/Math.max(im.width,im.height)),b=board(im.width*k,im.height*k);
   b.g.drawImage(im,0,0,b.c.width,b.c.height);d.photo=b.c.toDataURL('image/jpeg',.92)
  }
  if(t.id==='attach'){
   if(/\.pdf$/i.test(f.name)){
    const a=await contractTables(new Uint8Array(await f.arrayBuffer()),true);
    d.plan={...a.plan,file:f.name};bindPlan(d)
   }else{
    d.route=routeCheck(JSON.parse(await f.text()));delete d.plan;
    for(const r of d.rows)r.point=d.route.rows?.find(a=>a.loc===r.loc&&a.name===r.name)?.point||''
   }
  }
  if(t.id==='join'){
   const a=await readSource(f);
   for(const k of ['title','brief','photo','idea','scope','bounds','budget','place','date','people','route','kind'])a[k]=d[k];
   if(!a.rows.length)throw Error('请关联报价明细');
   Object.assign(d,a);if(d.plan)bindPlan(d)
  }
  status('');if(active()===d){change(d);render()}else{d.manual=false;remember(d)}
 }catch(err){status(err.message)}
};
function matchRows(value){
 const key=value.trim().toLowerCase(),d=active();
 let found=0;
 document.querySelectorAll('#itemList tbody tr').forEach((tr,i)=>{
  const r=d.rows[i];tr.hidden=![r.loc,r.name,r.material,r.spec,r.point,r.note].join(' ').toLowerCase().includes(key);
  if(!tr.hidden)found++
 });
 $('#matches').textContent=key?'显示 '+found+' / '+d.rows.length+' 项，金额仍按全部明细计算':''
}
$('#overview').onclick=()=>window.scrollTo(0,0);
$('#toRows').onclick=()=>{$('#itemList').open=true;$('#itemList').scrollIntoView()};
$('#toEnd').onclick=()=>$('#manual').scrollIntoView({block:'center'});
$('#view').onclick=async e=>{
 const d=active(),id=e.target.id;
 if(id==='goDesign'){$('.concept').scrollIntoView({block:'start'});return}
 if(id==='resetQuery'){$('#rowQuery').value='';matchRows('');return}
 const boardEl=e.target.closest('#planBoard');
 if(boardEl&&d.plan?.map){
  const box=boardEl.getBoundingClientRect(),index=$('#pinIndex'),g=d.plan.groups[+index.value];
  g.pin={x:(e.clientX-box.left)*100/box.width,y:(e.clientY-box.top)*100/box.height};
  index.value=String((+index.value+1)%d.plan.groups.length);
  syncPlan(d);NewConcept.invalidate();change(d);showPins(d);refresh();return
 }
 if(id==='extract'){change(d);extract(d);render();return}
 const name=String(d.title).replace(/[\\/:*?"<>|]/g,'_').slice(0,70);
 if(id==='keep'){saveFile(utf(projectJSON(d)),name+'.json');unsaved.delete(d);dirty=unsaved.size>0;return}
 if(id==='compose'||id==='remix'){
  NewConcept.compose(d,id==='remix');remember(d);return
 }
 if(id==='prevDesign'||id==='nextDesign'){NewConcept.step(id==='prevDesign'?-1:1);return}
 if(id==='clientPDF'||id==='internalOnly'){
  const b=e.target;b.disabled=true;
  try{
   if(id==='clientPDF'){
    const f=NewConcept.facts(d);saveFile(await NewConcept.renderPDF(NewConcept.draw(f)),'活动布置提案.pdf')
   }else saveFile(fflate.zipSync(await produce(d,true),{level:3}),name+'-仅限内部.zip')
  }catch(err){status('生成失败 · '+err.message);$('#status').scrollIntoView()}
  finally{b.disabled=false}
  return
 }
 if(id==='download'){
  const t=e.target;t.disabled=true;t.textContent='正在核对与打包…';
  try{
   const pending=ready(d).length,f=await produce(d);
   saveFile(fflate.zipSync(f,{level:3}),(isConcept(d)?'活动方案':name)+(pending?'-待核':'-交付')+'.zip');
   status('已生成 '+Object.keys(f).length+' 个文件，请在下载目录查看。')
  }catch(err){status('未生成文件 · '+err.message);$('#status').scrollIntoView()}
  finally{refresh()}
 }
};
FieldDesk.resume=(d,id)=>{
 let i=projects.findIndex(p=>FieldDesk.id(p)===id);
 if(i<0)i=projects.push(d)-1;
 current=i;status('');render();window.scrollTo(0,0)
};
FieldDesk.removed=id=>{
 const i=projects.findIndex(p=>FieldDesk.id(p)===id);
 if(i>=0){unsaved.delete(projects[i]);projects.splice(i,1);render()}
};
async function home(history=false){
 await FieldDesk.flush();
 if(dirty&&unsaved.size&&!confirm('有修改未存到本机，返回后请在本页继续处理或下载备份。继续返回？'))return;
 current=-1;render();status('');await FieldDesk.list();
 document.body.classList.toggle('browsingHistory',history);
 if(history)$('#history').setAttribute('tabindex','-1');
 if(history)$('#history').scrollIntoView();else window.scrollTo(0,0)
}
$('#return').onclick=()=>home();
if(location.hash==='#history')document.body.classList.add('browsingHistory');
document.addEventListener('scroll',()=>document.body.classList.toggle('scrolled',window.scrollY>470),{passive:true});
for(const a of document.querySelectorAll('.brand,#toHome,#toHistory'))a.onclick=e=>{e.preventDefault();home(a.id==='toHistory')};
window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=true}};
if(window.seed){for(const d of window.seed)add(restore(d));current=0;render()}

