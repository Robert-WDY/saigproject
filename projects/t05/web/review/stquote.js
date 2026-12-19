'use strict';
let books={},auditTrail=[];
function baseline(){
 return {lines:rows().map(makeLine),...summaryStrings(calc(),cfg.tax)}
}
const tests=['正确基准','P02 面积','P03 小计','P04 单价','汇总税额','大写少分','漏项 P07','混合五处','混合六处','漏加运输费'];
function damage(n){
 const w=baseline();w.extra=false;
 const ids=n===7?[1,2,3,4,5]:n===8?[1,2,3,4,5,6]:[n];
 for(const i of ids){
  const find=id=>w.lines.find(r=>r.id===id);
  if(i===1)find('P02').measure='8.60';
  if(i===2)find('P03').sub='860.00';
  if(i===3)find('P04').price='120.00';
  if(i===4)w.vat='140.82';
  if(i===5)w.cap='人民币肆仟玖佰柒拾伍元陆角整';
  if(i===6)w.extra=true;
  if(i===9)w.gross=dec(BigInt(calc().gross)-precise(find('S01').sub))
 }
 return w
}
function pointCSV(extraItem=false){
 const list=rows().map(r=>[r.id,r.name,r.where,r.material,r.w||'',r.h||'',r.q,r.art]);
 if(extraItem)list.push(['P07','入口指引地贴','入口','磨砂防滑地贴',1,.6,2,'M09']);
 return csv([['编号','名称','点位','工艺','宽m','高或深m','数量','印件'],...list])
}
function priceCSV(){return csv([['编号','名称','单位','单价（元）','税率%'],...rows().map(r=>[r.id,r.name,r.unit,r.price,cfg.tax])])}

function makeLine(r){
 return {id:r.id,name:r.name,material:r.material,unit:r.unit,w:r.w||'',h:r.h||'',q:r.q,
  measure:r.measure??'',price:r.price==null?'':dec(precise(r.price)),sub:r.sub==null?'':dec(BigInt(r.sub)),keep:true}
}
function asDraft(b){
 if(!b)return baseline();
 return {lines:b.items.map(i=>({...i})),...Object.fromEntries(Object.keys(totalKeys).map(k=>[k,b.summary[k]??''])),extra:!!b.legacyExtra}
}
const mapById=list=>new Map(list.map(r=>[r.id,r]));
const addPoint=()=>({id:'P07',name:'入口指引地贴',where:'入口',material:'磨砂防滑地贴',w:1,h:.6,q:2,unit:'张',art:'M09'});
function reconcile(w=draft,refs=books){
 const generated=rows(),points=(refs.point?.items||generated).slice(),prices=mapById(refs.price?.items||generated);
 if(!refs.point&&w.extra&&isA())points.push(addPoint());
 const items=mapById(w.lines),all=[],alerts=[],waiting=[],used=new Set();
 const rate=refs.price?.rate??cfg.tax;
 function flag(id,k,label,old,want,auto=true,info=''){
  alerts.push({id,k,label,old:String(old??''),want:String(want??''),auto,info})
 }
 let totalsValid=true;
 for(const p of points){
  const id=p.id,price=prices.get(id),x=items.get(id),unit=price?.unit||p.unit||x?.unit||'';
  const origin=[p.row?'点位第 '+p.row+' 行':'方案点位',price?.row?'价格第 '+price.row+' 行':refs.price?'缺单价':'项目单价'].join(' · ');
  const r=billRow({...p,price:price?.price,unit});
  used.add(id);all.push(r);
  if(r.sub===null){
   waiting.push(id);
   if(x?.keep&&x.sub!=='')totalsValid=false
  }
  if(!x?.keep){
   flag(id,'keep','漏项 '+id,'未列明',r.name+' · '+(r.area?r.w+' × '+r.h+' m × '+r.q+' 件 = ':'')+r.measure+(unit||'')+(r.sub===null?' · 待询价':''),false,origin);continue
  }
  const desc=v=>[v.name,v.material,v.w&&v.h?v.w+' × '+v.h+' m':'',v.q+' 件',v.unit].filter(Boolean).join(' / ');
  const mismatch=['w','h','q'].some(k=>((!refs.quote||refs.quote.cols[k]!==undefined||!x.row)&&!sameDecimal(x[k]||0,p[k]||0,k==='q'?0:3)))||
    ['name','material','unit'].some(k=>r[k]&&(!refs.quote||refs.quote.cols[k]!==undefined||!x.row)&&(k==='unit'?priceUnit(x[k])!==priceUnit(r[k]):normQuote(x[k])!==normQuote(r[k])));
  if(mismatch)flag(id,'spec','规格或物料不符',desc(x),desc(r),false,origin);
  if(r.sub===null){
   if(x.price||x.sub)flag(id,'unknown','价格表未定价',x.price||'空','补充价格表后复核',false,origin);
   continue
  }
  if(!sameDecimal(x.measure,r.measure,6))flag(id,'measure',r.area?'面积算错':'数量不符',x.measure,r.measure,!mismatch,origin+(r.area?' · '+r.w+' × '+r.h+' × '+r.q+' = '+r.measure+' ㎡':''));
  if(!sameDecimal(x.price,r.price))flag(id,'price','单价偏离价格表',x.price,dec(precise(r.price)),false,origin);
  if(!sameDecimal(x.sub,dec(BigInt(r.sub))))flag(id,'sub','行小计算错',x.sub,dec(BigInt(r.sub)),!mismatch,origin+' · '+r.measure+' × '+r.price)
 }
 for(const x of w.lines){
  if(used.has(x.id))continue;
  all.push({...x,extra:true,price:null,sub:null});
  if(x.keep){
   totalsValid=false;
   flag(x.id,'extra','未在点位清单内',x.name,'核实后移出报价',false,'清单外项目')
  }
 }
 const t=calc(all.filter(x=>!x.extra),rate),s=summaryStrings(t,rate);
 for(const [k,label] of Object.entries({net:'未税合计不符',rate:'税率不符',vat:'税额不符',gross:'含税总价不符',cap:'大小写不符'})){
  if(!totalsValid&&k!=='rate')continue;
  if(k==='cap'?canon(w[k])!==canon(s[k]):!sameDecimal(w[k],s[k]))flag('合计',k,label,w[k],s[k],k!=='rate',k==='cap'?'含税金额转大写':'按整单未税合计计税')
 }
 return {all,alerts,t,s,rate,waiting,totalsValid}
}
function issues(){return reconcile().alerts}
function referenceOf(v){
 const b=books.quote,x=draft.lines.find(r=>r.id===v.id);
 const loc=v.id==='合计'?b?.cells[v.k]:x?.row?{row:x.row,col:b?.cols[v.k]}:null;
 return loc?(loc.col>=0?XLSX.utils.encode_cell({r:loc.row-1,c:loc.col}):'第 '+loc.row+' 行'):''
}
function fileTable(w){
 const data=[['编号','点位或物料','材质工艺','宽m','高或深m','件数','计价量','单位','未税单价','未税小计']];
 for(const x of w.lines)if(x.keep)data.push([x.id,x.name,x.material,x.w||'',x.h||'',x.q,x.measure,x.unit,x.price,x.sub]);
 data.push(...Object.entries(totalKeys).map(([k,title])=>[title,w[k]]));
 if(w.extra)data.push(['追加需求','P07']);return csv(data)
}
function fixIssue(v,record=true){
 const x=draft.lines.find(z=>z.id===v.id);
 if(record)auditTrail.push([v.id,referenceOf(v),v.label,v.old,v.want,v.auto?'计算修复':'人工确认',new Date().toLocaleString('zh-CN')]);
 if(v.k==='keep'){
  const r=reconcile().all.find(z=>z.id===v.id);
  if(x)x.keep=true;else draft.lines.push(makeLine(r));
  if(v.id==='P07')draft.p07=true
 }else if(v.k==='extra')x.keep=false;
 else if(v.k==='spec'){
  const r=makeLine(reconcile().all.find(z=>z.id===v.id));
  for(const k of ['name','w','h','q','material','unit'])x[k]=r[k]
 }else if(x)x[v.k]=v.want;
 else draft[v.k]=v.want
}
async function importBooksAB(fileList,kind){
 const initialSite=site,prior=books,candidate={...books},found={};
 for(const file of fileList){
  const tables=await loadTablesAB(file,kind);
  for(const tab of tables){
   if(found[tab.type])throw Error('存在多份'+QUOTE_LABELS[tab.type]+'，请每次只选一份');
   found[tab.type]=true;candidate[tab.type]=tab
  }
 }
 if(initialSite!==site||books!==prior||step!==27)throw Error('项目已切换，未导入');
 const w=found.quote?asDraft(candidate.quote):copyAB(draft||baseline());
 reconcile(w,candidate);
 books=candidate;draft=w;scenario=-1;auditTrail=[];quotePage();
 toast('按编号核对完成 · 共 '+issues().length+' 处差异')
}
function releaseBooks(kind){
 if(kind==='all'){books={};draft=baseline();scenario=''}
 else{
  const next={...books};delete next[kind];const w=kind==='quote'?baseline():draft;
  reconcile(w,next);books=next;draft=w;scenario=Object.keys(books).length?-1:''
 }
 auditTrail=[];quotePage()
}
function pricePanel(onPlan=false){
 const items=rows();
 return `<section class="card"><div class="bar"><div><h2>项目单价表</h2><p>输入即预览，保存后同步方案、清单和报价。单位为元，未税。</p></div>
 <div class="ops">${btn('导出价格表','priceCsv','sm')+btn('导出点位清单','pointCsv','sm')+btn('导出项目报价','baseCsv','sm')}</div></div>
 <form class="inline" id="rates">${items.map((r,i)=>`<label>${r.id} · ${r.name.replace('市区运输与搭撤人工','运搭')}<input aria-label="${r.id} 项目单价" title="${r.name} / ${r.unit}" type="number" min="0" max="100000" step=".01" name="p${i}" value="${r.price}" required></label>`).join('')}
 <label>税率<select aria-label="项目税率" name="tax">${[...new Set([0,3,6,13,cfg.tax])].map(n=>`<option value="${n}" ${cfg.tax===n?'selected':''}>${n}%</option>`).join('')}</select></label>
 ${isA()?'<label><input type="checkbox" style="width:auto;height:auto" name="sync" '+(cfg.prices[0]===cfg.prices[1]?'checked':'')+'> 两项喷绘同价</label>':''}<button class="main">保存项目价</button></form>
 <div id="previewBill" class="note op" role="status"></div></section>`
}
function bindRates(){
 const form=$('#rates'),items=rows();
 if(!form)return;
 function read(){
  const rates=items.map((r,i)=>form.elements['p'+i].value),rate=form.elements.tax.value;
  if(!form.checkValidity())throw Error('请输入有效单价，精确至分。');
  const changed=items.map((r,i)=>billRow({...r,price:rates[i]})),t=calc(changed,rate);
  return {changed,t,rate:+rate,prices:rates.map(v=>Number(v))}
 }
 const preview=e=>{
  if(e)form.dataset.dirty='1';
  if(isA()&&['p0','p1'].includes(e?.target.name)&&form.elements.sync.checked)form.elements[e.target.name==='p0'?'p1':'p0'].value=e.target.value;
  if(e)files.rates=Object.fromEntries(new FormData(form));
  try{
   const {t,changed,rate}=read(),delta=t.gross-calc().gross;
   $('#previewBill').innerHTML=`<b>${delta||rate!==cfg.tax?'预览 · 尚未保存':'项目报价'}　含税 ¥${cash(t.gross)}</b>　未税 ¥${cash(t.net)}　税额 ¥${cash(t.vat)}　${rate}%　${t.cap}　${delta?'较当前 '+(delta>0?'+':'')+cash(delta)+' 元':''}${t.gross>fen(cfg.budget)?'<b class="red">超预算 ¥'+cash(t.gross-fen(cfg.budget))+'</b>':''}<br><small>${changed.map(r=>r.id+'　'+cash(r.sub)).join('　 /　 ')}</small>`;
  }catch(err){$('#previewBill').textContent=err.message}
 };
 if(files.rates){
  form.dataset.dirty='1';
  for(const [k,v] of Object.entries(files.rates))if(k!=='sync'&&form.elements[k])form.elements[k].value=v;
  if(form.elements.sync)form.elements.sync.checked=!!files.rates.sync
 }
 form.oninput=preview;preview();
 form.onsubmit=e=>{
  e.preventDefault();const {prices,rate}=read();cfg.prices=prices;cfg.tax=rate;delete files.rates;commit();draw();toast('已保存 · 含税 ¥'+cash(calc().gross))
 }
}
function quoteImports(){
 const attached=Object.keys(books).length;
 return `<section class="card"><div class="bar"><div><h2>三表核查　${pill('离线核算 · 不上传原件')}</h2><p>可一次选三份文件或一个多表工作簿。支持 CSV、XLSX 和 XLS，按编号匹配，报价用未税单价。</p></div>
 <div class="ops">${location.protocol==='file:'?'':'<a class="btn" href="core.html">单份原表复核 ↗</a>'}<label class="btn main">选择三表<input type="file" hidden multiple id="allBooks" accept=".csv,.xls,.xlsx"></label>${btn('下载三表模板','newBook','sm')+btn('错漏输入包','trapsZip','sm')+(attached?btn('移除导入','clearBooks','sm','data-kind="all"'):'')}</div></div>
 <div class="files op">${Object.entries(QUOTE_LABELS).map(([k,t])=>{
  const b=books[k];return `<div class="importSlot"><div class="pair"><label class="btn sm">${b?'换':'导入'}${t}<input type="file" hidden data-book="${k}" id="import${k[0].toUpperCase()+k.slice(1)}" accept=".csv,.xls,.xlsx"></label>${b?btn('移除','clearBooks','sm','data-kind="'+k+'"'):pill('来自 #26')}</div>
  <small>${b?E(b.source)+' · '+b.items.length+' 行':k==='quote'?'本项目报价副本':k==='price'?'本项目单价与税率':'本项目点位与规格'}</small></div>`
 }).join('')}</div>${attached?'<p class="op">导入内容仅在当前页面内存中核对，不覆盖项目。未提供税率时沿用项目税率。离开前请导出。</p>':''}${Object.values(books).some(b=>b.hasFormulas)?'<div class="note amber op">检测到 Excel 公式，仅对缓存值做十进制复算。请先由制表人重算后保存。修订副本导出为数值，不执行宏。</div>':''}</section>`
}


function quotePage(){
 warn('');$('#toast').hidden=true;
 if(!draft)draft=baseline();
 const {all,t,rate,waiting,totalsValid}=reconcile(),mapped=mapById(draft.lines),attached=Object.keys(books).length;
 const partial=waiting.length||!totalsValid;
 const value=(x,k,i=-1)=>`<input id="d${i}${k}" aria-label="${E(x.id||'汇总')} ${k}" data-line="${i}" data-k="${k}" value="${E(x[k])}" maxlength="80" ${k==='cap'?'style="min-width:min(330px,75vw);text-align:left"':''}>`;
 $('#content').innerHTML=`<div class="stack">
 <section class="card" id="auditPanel"></section>${quoteImports()}
 ${attached?'':pricePanel()}
 <div hidden>${stats([['核对依据 · 未税','¥'+cash(t.net)],['税额 · '+rate+'%','¥'+cash(t.vat)],[partial?'已定价部分 · 含税':'应收含税总价','¥'+cash(t.gross)],[partial?'需确认':'预算余量',partial?'暂不能定稿':'¥'+cash(fen(cfg.budget)-t.gross)]])}</div>
 <section class="card"><div class="bar"><div><h2>报价副本　<span id="qCount"></span></h2><p>可手改表格、取消列入。蓝色可复算，橙色需人工确认，红色为漏项或阻断。</p></div>
 <div class="ops">${isA()&&!attached?`${btn("填入五处错误","trapNow","sm",'data-n="7"')+btn("填入六处错漏","trapNow","sm",'data-n="8"')}<select id="traps" aria-label="报价测试">${tests.map((t,i)=>`<option value="${i}" ${+scenario===i?'selected':''}>${t}</option>`).join('')}</select>`:(!attached?btn('填入五处错误','smallBill','sm'):'')}${btn(attached?'重读原值':'恢复正确单','normal','sm')+btn('核查错漏','runCheck','main')+btn('修复计算项','fixAll')}</div></div>
 ${table(['列入','编号 / 物料','规格 × 件数','面积 / 数量','单位','未税单价','行小计','核对来源'],all.map((r,j)=>{
  const x=mapped.get(r.id),i=x?draft.lines.indexOf(x):-1,z=x||r;
  const label=E(r.id)+'　'+E(z.name)+'<small>'+E(z.material)+'</small>';
  return [x?`<input style="width:18px;height:18px" type="checkbox" data-keep="${i}" aria-label="保留 ${E(r.id)}" ${x.keep?'checked':''}>`:pill('漏项','danger'),label,E((z.w&&z.h?z.w+' × '+z.h+' m × ':'')+(z.q||'—')),x?value(x,'measure',i):'—',E(z.unit||r.unit),x?value(x,'price',i):'—',x?value(x,'sub',i):'—',(x?.row?'报价第 '+x.row+' 行':r.extra?'清单外':E(r.art||'清单'))+(r.sub===null&&!r.extra?'<small>待询价</small>':'')]
 }),'priceGrid')}
 ${isA()&&!books.point?`<label class="row op"><input type="checkbox" id="extra" ${draft.extra?'checked':''}> 需求追加 P07 入口指引地贴 2 张</label>`:''}
 <div id="totals" class="inline op">${[['net','未税'],['rate','税率 %'],['vat','税额'],['gross','含税'],['cap','大写']].map(([k,l])=>'<label>'+l+' '+value(draft,k)+'</label>').join('')}</div>
 <p id="pending" role="status" class="red op"></p>
 <div id="errors" class="issues op"></div>
 <div class="pair op"><small>按计价量 × 单价逐行四舍五入至分，再按整单未税合计计税。副本不自动替换项目。</small><div class="ops">${btn('核查记录','traceCsv','sm')+btn('副本 CSV','draftCsv','sm')+btn('导出修订 Excel','revisedBook','sm')+(books.quote?.raw?btn('按原版式回写','patchBook','main'):'')}</div></div>
 ${books.price?'<div class="ops op">'+btn('确认将单价用于 #26','toProject','sm')+'<small>仅支持与本项目同编号、同单位的完整价表。</small></div>':''}</section>
 <section class="card"><div class="inline"><b>大写边界自验</b>${['4975.64','10050.80','8000.00'].map(n=>btn(n,'moneyTest','sm','data-n="'+n+'"')).join('')}<input id="sumTry" aria-label="测试金额" value="10050.80"><strong id="sumOut"></strong></div></section></div>`;
 bindRates();
 for(const el of document.querySelectorAll('[data-book],#allBooks'))el.onchange=async()=>{
  if(!el.files.length)return;
  try{await importBooksAB([...el.files],el.dataset.book)}catch(err){warn(err.message);toast(err.message);el.value=''}
 };
 if($('#traps'))$('#traps').onchange=e=>{scenario=e.target.value;draft=damage(+scenario);auditTrail=[];quotePage()};
 if($('#extra'))$('#extra').onchange=e=>{draft.extra=e.target.checked;draft.p07=false;quotePage()};
 for(const el of document.querySelectorAll('[data-line]'))el.oninput=()=>{const x=+el.dataset.line<0?draft:draft.lines[el.dataset.line];x[el.dataset.k]=el.value.trim();refreshCheck()};
 for(const el of document.querySelectorAll('[data-keep]'))el.onchange=()=>{draft.lines[el.dataset.keep].keep=el.checked;quotePage()};
 $('#sumTry').oninput=()=>{const n=scaled($('#sumTry').value);$('#sumOut').textContent=n===null?'请输入有效金额':'人民币'+upper(n)};$('#sumTry').oninput();refreshCheck()
}
function refreshCheck(){
 moneyPanel();
 const {alerts:a,waiting,totalsValid}=reconcile(),auto=a.filter(x=>x.auto).length;
 $('#qCount').innerHTML=pill(a.length+' 处差异 · '+auto+' 可复算 · '+(a.length-auto)+' 待确认',a.length?'warn':'');
 for(const el of document.querySelectorAll('[data-line]'))el.classList.remove('bad','manual');
 for(const el of document.querySelectorAll('[data-keep]'))el.closest('tr').classList.toggle('off',!el.checked);
 $('#pending').textContent=(waiting.length?waiting.join('、')+' 待询价 · 未计入总价，禁止直接定稿。':'')+(!totalsValid?'有未匹配的金额，暂停汇总修复。':'');
 $('#errors').innerHTML=a.map((v,i)=>{
  const n=draft.lines.findIndex(r=>r.id===v.id),el=$('#d'+n+v.k);
  el?.classList.add(v.auto?'bad':'manual');
  const label=v.auto?'按基准修复':v.k==='keep'?(waiting.includes(v.id)?'补到待询价':'确认补项'):v.k==='extra'?'确认移出':'确认采用基准';
  return `<div class="issue ${v.auto?'auto':''}"><div><strong>${E(v.id)}　${E(v.label)}</strong>　${pill(v.auto?'可复算':'需确认',v.auto?'':'warn')}　<small>${E([referenceOf(v),v.info].filter(Boolean).join(' · '))}</small>
  <div class="diff">原值　<s>${E(v.old||'空')}</s>　→　应为　<b>${E(v.want)}</b></div></div>
  <div class="ops">${(el?btn('定位','focusCell','sm','data-n="'+i+'"'):'')+(v.k==='unknown'?'':btn(label,'fix','sm','data-n="'+i+'"'))}</div></div>`
 }).join('')||'<div class="note">'+(waiting.length?'已定价部分无差异，待询价项仍需确认。':'与当前点位、价格和税率一致。')+'</div>'
}
function traceData(){
 return [['编号','报价单位置','差异','原值','应为','处理','时间或依据'],...auditTrail,...issues().map(v=>[v.id,referenceOf(v),v.label,v.old,v.want,v.auto?'可复算':'人工确认',v.info]),...reconcile().waiting.map(id=>[id,'','价格未定','','','待询价','未计入合计'])]
}
function sheetFile(entries){
 const wb=XLSX.utils.book_new();
 for(const [name,entry] of Object.entries(entries)){
  const grid=typeof entry==='string'?csvMatrix(entry):entry;
  for(const row of grid)row.forEach((v,i)=>{
   if(row[0]==='编号'||name==='核查记录')return;
   if(i>0&&typeof v==='string'&&/^\d{1,10}(\.\d{1,6})?$/.test(v)&&grid[0][i]!=='编号')row[i]=Number(v)
  });
  const ws=XLSX.utils.aoa_to_sheet(grid);
  ws['!cols']=grid[0].map((h,i)=>({wch:i===1?44:i===2?28:i===0?20:16}));
  XLSX.utils.book_append_sheet(wb,ws,name)
 }
 return XLSX.write(wb,{bookType:'xlsx',type:'array',compression:true})
}
function correctedXlsx(){
 const b=books.quote;
 if(!b?.raw||!draft)throw Error('须先导入原始 XLSX');
 if(draft.lines.some(x=>!x.row||!x.keep)||reconcile().waiting.length||issues().length)throw Error('有未决差异或行数变动，请导出修订 Excel，原表不改。');
 const entries=fflate.unzipSync(b.raw),xml=new DOMParser();
 if(Object.keys(entries).some(p=>/vbaProject|_xmlsignatures|externalLinks/i.test(p)))throw Error('含宏、签名或外链。仅支持导出修订 Excel。');
 function open(p){
  if(!entries[p])throw Error('原表结构不支持，请导出修订 Excel');
  const doc=xml.parseFromString(fflate.strFromU8(entries[p]),'application/xml');
  if(doc.querySelector('parsererror'))throw Error('原表格式不支持');return doc
 }
 const all=(doc,n)=>[...doc.getElementsByTagNameNS('*',n)];
 const sid=all(open('xl/workbook.xml'),'sheet')[b.index].getAttribute('r:id');
 const target=all(open('xl/_rels/workbook.xml.rels'),'Relationship').find(x=>x.getAttribute('Id')===sid)?.getAttribute('Target')||'';
 const path=new URL(target,'https://local/xl/workbook.xml').pathname.slice(1);
 const doc=open(path),nodes=new Map(all(doc,'c').map(n=>[n.getAttribute('r'),n]));
 if(all(doc,'sheetProtection').length)throw Error('原表受保护，请使用修订 Excel');
 let count=0;
 function patch(loc,text,kind){
  if(!loc||!(loc.col>=0))throw Error('原表缺少可写单元格，请导出修订 Excel');
  const cell=XLSX.utils.encode_cell({c:loc.col,r:loc.row-1}),node=nodes.get(cell);
  if(!node||all(node,'f').length)throw Error(cell+' 为空或含有公式，请用修订 Excel 保留原公式');
  const make=t=>doc.createElementNS(node.namespaceURI,t);
  if(kind==='string'){
   const inline=make('is'),val=make('t');val.textContent=text;inline.append(val);node.setAttribute('t','inlineStr');node.replaceChildren(inline)
  }else{
   const val=make('v');const num=precise(text,kind==='measure'?6:2);
   val.textContent=decimalText(num,kind==='measure'?6:kind==='percent'?4:2);node.setAttribute('t','n');node.replaceChildren(val)
  }
  count++
 }
 const old=mapById(b.items);
 for(const x of draft.lines)for(const k of ['measure','price','sub','w','h','q','name','unit','material']){
  if(String(old.get(x.id)[k])!==String(x[k]))patch({row:x.row,col:b.cols[k]},x[k],['name','unit','material'].includes(k)?'string':k==='w'||k==='h'?'measure':k)
 }
 for(const k of Object.keys(totalKeys))if(String(b.summary[k]??'')!==draft[k])patch(b.cells[k],draft[k],k==='cap'?'string':k==='rate'&&b.percentRate?'percent':k);
 if(!count)throw Error('尚无单元格修改');
 entries[path]=fflate.strToU8(new XMLSerializer().serializeToString(doc));
 return fflate.zipSync(entries,{level:5})
}
Object.assign(handlers,{
 clearBooks:d=>releaseBooks(d.kind),
 normal:()=>{scenario=Object.keys(books).length?-1:'';draft=asDraft(books.quote);auditTrail=[];quotePage()},
 runCheck:()=>{refreshCheck();$('#errors').scrollIntoView({block:'center'})},
 focusCell:d=>{const v=issues()[+d.n],i=draft.lines.findIndex(r=>r.id===v.id);$('#d'+i+v.k)?.focus()},
 fix:d=>{fixIssue(issues()[+d.n]);quotePage()},
 fixAll:()=>{const a=issues().filter(x=>x.auto);a.forEach(x=>fixIssue(x));quotePage();toast('已修复 '+a.length+' 处计算项，剩余 '+issues().length+' 处')},
 moneyTest:d=>{$('#sumTry').value=d.n;$('#sumTry').oninput()},
 baseCsv:()=>save(site+'-项目报价.csv',fileTable(baseline())),draftCsv:()=>save('报价副本.csv',fileTable(draft)),priceCsv:()=>save('项目价表.csv',priceCSV()),pointCsv:()=>save('点位清单.csv',pointCSV()),
 traceCsv:()=>save('核查记录.csv',csv(traceData())),
 newBook:()=>save('三表模板.xlsx',sheetFile({'报价单':fileTable(baseline()),'价格表':priceCSV(),'点位清单':pointCSV()})),
 revisedBook:()=>save((issues().length||reconcile().waiting.length?'内部待核':'核对后')+'-报价.xlsx',sheetFile({'报价单':fileTable(draft),'核查记录':traceData(),'计价依据':mathGrid()})),
 patchBook:()=>save('原版式修订.xlsx',correctedXlsx()),
 toProject:()=>{
  const map=mapById(books.price.items);
  if(rows().length!==map.size||rows().some(r=>{
   const p=map.get(r.id);return !p||p.unit!==r.unit||p.price===''||precise(p.price)>10000000n||(p.name&&normQuote(p.name)!==normQuote(r.name))
  }))throw Error('编号、名称、单位或价格不适用于当前项目，请在价格表中核实。');
  if(!confirm('确认以此表的单价和税率更新当前项目？'))return;
  delete files.rates;cfg.prices=rows().map(r=>Number(dec(precise(map.get(r.id).price))));cfg.tax=Number(books.price.rate??cfg.tax);commit();draw()
 },
 trapsZip:()=>{
  const obj={'原点位.csv':pointCSV(),'追加点位.csv':pointCSV(true),'价格表.csv':priceCSV()},ans=[['案例','差异数','编号','项目','原值','应为','处理']];
  (isA()?tests:tests.slice(0,1)).forEach((name,n)=>{
   const w=damage(n),a=reconcile(w,{}).alerts;
   obj[n+'-'+name+'.csv']=fileTable(w);
   const stripped={...w,extra:false};
   obj['Excel/'+n+'-'+name+'.xlsx']=new Uint8Array(sheetFile({'报价单':fileTable(stripped),'价格表':priceCSV(),'点位清单':pointCSV(w.extra)}));
   if(!a.length)ans.push([name,0,'','无差异','','','']);
   for(const v of a)ans.push([name,a.length,v.id,v.label,v.old,v.want,v.auto?'复算':'人工'])
  });
  obj['预期结果.csv']=csv(ans);obj['说明.txt']='Excel 各含三表，直接点「选择三表」导入。CSV 6、8 号按追加点位表核查，其他按原点位。P07 待询价，不计作零元。';save('报价验收.zip',zip(obj))
 }
});

