"use strict";
// The only authoritative source is the current project revision. No test answers are passed to the checker.
const joint=(()=>{
 let work,model,variants=[],versionKey='',showAll=false,search='',undo=[],lastChange='',dirty=false;
 const summaryKeys=['net','vat','gross'],derived=['measure',...summaryKeys],facts=['id','site','name','material','w','h','qty','times','unit','price','mode','tax'];
 const clone=x=>structuredClone(x),money2=x=>(x/100n)+'.'+String(x%100n).padStart(2,'0');
 const amount=(v,k,n)=>{
  const s=numericValue(v,k);
  if(s==null||s.length>18)return null;
  const [a,b='']=s.split('.');if(b.length>n)return null;
  return BigInt(a+b.padEnd(n,'0'))
 };
 const half=(v,d)=>(v+d/2n)/d;
 function caps(fen){
  if(fen>99999999999999n)return '超出可核算范围';
  const s=String(fen/100n).padStart(12,'0'),digits='零壹贰叁肆伍陆柒捌玖';let t='',z=false;
  for(let i=0;i<12;i++){
   if(s[i]==='0'){z=!!t;continue}
   if(z)t+='零';z=false;t+=digits[s[i]]+('仟佰拾'[i%4]||'');
   if(!Number(s.slice(i+1,4*(1+Math.floor(i/4)))))t+=['亿','万',''][Math.floor(i/4)]
  }
  const j=Number(fen/10n%10n),f=Number(fen%10n);
  return (t||'零')+'元'+(j?digits[j]+'角':f&&t?'零':'')+(f?digits[f]+'分':'整')
 }
 function compute(r){
  const q=amount(r.qty,'qty',0),times=amount(r.times,'times',0),price=amount(r.price,'price',2),tax=amount(r.tax,'tax',2);
  if(!q||!times||price==null||tax==null||tax>10000n||!['未税','含税'].includes(r.mode)||!r.unit)return null;
  let micro=q*times*1000000n;
  if(r.unit==='㎡'||r.unit==='米'){
   const w=amount(r.w,'w',0),h=amount(r.h,'h',0);
   if(!w||(r.unit==='㎡'&&!h))return null;
   micro=q*times*w*(r.unit==='㎡'?h:1000n)
  }
  const cost=half(micro*price,1000000n),inc=r.mode==='含税',vat=half(cost*tax,inc?10000n+tax:10000n),gross=inc?cost:cost+vat;
  if(gross>99999999999999n)return null;
  const measure=(String(micro/1000000n)+'.'+String(micro%1000000n).padStart(6,'0')).replace(/0+$/,'').replace(/\.$/,'');
  return {measure,net:money2(gross-vat),vat:money2(vat),gross:money2(gross)}
 }
 function sums(rows){
  if(rows.some(r=>!r))return null;
  const out={};
  for(const k of summaryKeys){
   let total=0n;
   for(const r of rows){const v=amount(r[k],k,2);if(v==null)return null;total+=v}
   if(total>99999999999999n)return null;
   out[k]=money2(total);if(k==='gross')out.upper=caps(total)
  }
  return out
 }
 const idOf=r=>normalize(r.id).toUpperCase();
 const same=(k,a,b)=>normalize(a)===normalize(b)||(['w','h','qty','times','price','tax',...derived].includes(k)&&numericValue(a,k)!=null&&numericValue(a,k)===numericValue(b,k));
 function audit(w){
  const issues=[],ref=new Map(model.rows.map(r=>[r.id,r])),seen=new Set(),calc=w.rows.map(compute),tot=sums(calc);
  function add(i,k,title,got,want,auto=false,tip=''){
   issues.push({i,k,title,got:String(got??''),want:String(want??''),auto,tip,id:i>=0?w.rows[i].id:i===-1?'合计':k})
  }
  w.rows.forEach((r,i)=>{
   const id=idOf(r),source=ref.get(id),value=calc[i];
   if(!source)add(i,'id','清单外物料',r.id,'核对编号',false,'先确认新增项目或编号错误');
   else if(seen.has(id))add(i,'id','编号重复',id,'核对用途',false,'不同工艺可同时计价，不能按同名直接删除');
   else for(const k of facts.slice(1)){
    if(!same(k,r[k],source[k]))add(i,k,S.fields[k]+'与项目不同',r[k],source[k],false,({qty:'确认增减数量，避免漏做或多做',price:'核实客户议价和公司底价',mode:'核对合同是含税还是另计税',times:'核对场次与复用约定',tax:'核对报价中约定的税率',w:'影响印刷尺寸，请与设计师确认',h:'核对高或深，必要时回到布置点位'})[k]||'先核实需求、材质或供货范围')
   }
   seen.add(id);
   if(!value){add(i,'qty','不能复算','输入不完整','核实数量、尺寸、单价与税率',false);return}
   for(const k of derived)if(!same(k,r[k],value[k])){
    const label=k==='measure'&&r.unit==='㎡'?'面积':S.fields[k];
    const detail=k==='measure'?((r.unit==='㎡'?r.w+' × '+r.h+' ÷ 1,000,000 × ':r.unit==='米'?r.w+' ÷ 1,000 × ':'')+r.qty+' × '+r.times+' = '+value.measure+' '+r.unit):value.measure+' × '+r.price+'，'+r.mode+'，税率 '+r.tax+'%';
    add(i,k,label+'计算差异',r[k],value[k],true,detail)
   }
  });
  for(const [id,r] of ref)if(!seen.has(id)){
   const title=r.site==='全场'?'配套费用缺项':id.endsWith('-P')?'画面缺项':ref.has(id+'-P')&&seen.has(id+'-P')?'有画面，缺结构':'点位缺项';
   add(-2,id,title,'未列明',r.name+' × '+r.qty,false,'可能已含在总包、自备或取消。确认后再恢复')
  }
  if(tot){
   for(const k of summaryKeys)if(!same(k,w[k],tot[k]))add(-1,k,'合计 · '+S.fields[k],w[k],tot[k],true,'按当前待核行逐项复算后相加');
   const normWord=v=>normalize(v).replace(/\s/g,'').replace(/^人民币/,'').replace(/圆/g,'元').replace(/正$/,'整').replace(/角整$/,'角');
   if(normWord(w.upper)!==normWord(tot.upper))add(-1,'upper','大写金额不符',w.upper,tot.upper,true,'按待核行复算的含税合计转换')
  }else add(-1,'gross','总额暂不能复算','','修正无效输入',false);
  // Separate downstream totals from independent differences in the source.
  const manual=issues.filter(x=>!x.auto);
  const linked=issues.filter(x=>{
   if(!x.auto||!manual.length)return false;
   const base=x.i===-1?model:ref.get(idOf(w.rows[x.i]));
   return base&&same(x.k,x.got,base[x.k])&&(x.i===-1||manual.some(m=>m.i===x.i))
  });
  const direct=issues.filter(t=>!linked.includes(t));
  return {issues:direct,linked,calc,tot,auto:direct.filter(x=>x.auto),manual}
 }
 function prepare(){
  const key=S.id+':'+S.rev;
  if(key===versionKey)return;
  versionKey=key;
  const {rows,net,vat,gross,upper}=S.bill;
  model={rows:rows.map(r=>Object.fromEntries(Object.keys(S.fields).map(k=>[k,String(r[k]??'')]))),net,vat,gross,upper};
  work=clone(model);undo=[];search='';dirty=false;lastChange='正确基准';showAll=false;
  variants=examples()
 }
 function examples(){
  const out=[];
  function sample(label,edit){
   const draft=clone(model);if(edit&&edit(draft)===false)return;
   out.push({label,draft})
  }
  const rows=model.rows,area=rows.findIndex(r=>r.unit==='㎡'),structure=rows.findIndex(r=>rows.some(t=>t.id===r.id+'-P')),fee=rows.findIndex(r=>/运输|运费|物流/.test(r.name)),service=rows.findIndex(r=>/安装|装拆|撤场/.test(r.name)),sign=rows.findIndex(r=>/导视|指引/.test(r.name)),tax=rows.findIndex(r=>+r.vat>0);
  const change=(i,k,f)=>w=>{if(i<0||!w.rows[i])return false;w.rows[i][k]=String(f(w.rows[i][k]))};
  const remove=i=>w=>{if(i<0)return false;w.rows.splice(i,1)};
  const bump=v=>(Number(v)+10).toFixed(2),badArea=change(area,'measure',v=>Number(v)+2),badTax=change(tax,'vat',bump),badLine=change(2,'gross',bump),badWords=w=>{w.upper=caps(amount(w.gross,'gross',2)+10000n)};
  sample('正确基准');sample('面积写错',badArea);sample('数量变更',change(3,'qty',v=>Number(v)+1));sample('单价小数点',change(0,'price',v=>+v?(+v/10).toFixed(2):'10'));
  sample('计费场次变化',change(0,'times',v=>+v===1?2:1));sample('税率变化',change(tax,'tax',v=>+v===6?3:6));sample('含税口径混用',change(0,'mode',v=>v==='含税'?'未税':'含税'));
  sample('行金额错误',badLine);sample('税额错误',badTax);sample('合计错误',w=>{w.gross=bump(w.gross)});sample('大写错位',badWords);
  sample('漏点位',remove(sign>=0?sign:Math.min(3,rows.length-1)));sample('有画面缺结构',remove(structure));sample('漏运输费',remove(fee));sample('漏装拆费',remove(service));
  sample('重复计费',w=>{if(!w.rows.length)return false;w.rows.splice(1,0,clone(w.rows[0]))});
  if(area>=0&&fee>=0&&tax>=0&&rows.length>=4)sample('混合 A · 五处错漏',w=>{badArea(w);badTax(w);badLine(w);badWords(w);remove(fee)(w)});
  if(rows.length>=4&&structure>=0&&service>=0)sample('混合 B · 商务与配套',w=>{
   change(1,'price',bump)(w);change(2,'mode',v=>v==='含税'?'未税':'含税')(w);change(3,'qty',v=>+v+2)(w);
   w.rows=w.rows.filter((r,i)=>i!==structure&&i!==service);w.rows.push(clone(w.rows[0]))
  });
  return out
 }
 function toTable(w){
  const keys=Object.keys(S.fields);
  return [Object.values(S.fields),...w.rows.map(r=>keys.map(k=>r[k])),keys.map(k=>k==='id'?'合计':summaryKeys.includes(k)?w[k]:''),keys.map(k=>k==='id'?'人民币大写':k==='site'?w.upper:'')]
 }
 function fromTable(data){
  const start=data.findIndex(row=>row.some(v=>normalize(v)==='物料编号'));
  if(start<0)throw Error('请导入本项目的报价明细。其他格式请打开原件审单。');
  const headers=data[start].map(normalize),layout=Object.entries(S.fields).map(([key,h])=>[key,headers.indexOf(h)]);
  if(layout.some(([k,j])=>j<0||headers.lastIndexOf(S.fields[k])!==j))throw Error('请保留导出模板中的完整列名，避免列错位。');
  const w={rows:[],net:'',vat:'',gross:'',upper:''};let sums=0,words=0;
  for(const line of data.slice(start+1)){
   if(line.every(v=>!normalize(v)))continue;
   const r=Object.fromEntries(layout.map(([k,j])=>[k,k==='unit'&&/^(m2|平方米|平米)$/i.test(normalize(line[j]))?'㎡':normalize(line[j])]));
   if(r.id==='合计'){sums++;for(const k of summaryKeys)w[k]=r[k]}
   else if(['大写','人民币大写'].includes(r.id)){words++;w.upper=r.site}
   else w.rows.push(r)
  }
  if(sums>1||words>1||w.rows.length>1000)throw Error('请保留一组合计和大写行，单次不超过 1000 行。');
  return w
 }
 function csv(table){
  return '\ufeff'+table.map(row=>row.map(s=>'"'+String(s??'').replace(/^\s*[=+\-@]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n')
 }
 function download(name,content,type='text/csv;charset=utf-8'){
  const a=document.createElement('a');a.download=name;a.href=URL.createObjectURL(new Blob([content],{type}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }
 function pack(){
  const files={};
  const put=(name,value)=>{files[name]=fflate.strToU8(value)};
  const expected=[['输入文件','自动计算差异数','业务差异数','物料或汇总','原表行','问题','输入','应为或核实依据','处理方式']];
  variants.forEach(({label,draft},i)=>{
   const name=String(i).padStart(2,'0')+'-'+label+'.csv',a=audit(draft);
   put('报价输入/'+name,csv(toTable(draft)));
   if(!a.issues.length)expected.push([name,0,0,'','','应与项目一致']);
   for(const t of a.issues)expected.push([name,a.auto.length,a.manual.length,t.id,t.i>=0?t.i+2:t.i===-2?'缺行':'表尾',t.title,t.got,t.want,t.auto?'可按当前行复算':'负责人确认'])
  });
  put('核验依据/预期结果.csv',csv(expected));
  put('核验依据/点位与价格.csv',csv([['点位编号','点位名称','物料编号','物料','规格宽mm','高或深mm','材质或范围','单价','单位','口径','税率%','数量','计费场次'],...S.bill.rows.map(r=>[r.site,r.spot,r.id,r.name,r.w,r.h,r.material,r.price,r.unit,r.mode,r.tax,r.qty,r.times])]));
  put('核验依据/业务判断练习.txt','\ufeff以下是验收假设，不是客户资料。请在正确基准的基础上操作。\r\n\r\n1. 运输由客户承担。打开漏运输费输入，网页须提示缺项。由负责人确认是恢复运输行，还是修改项目供货口径，不得直接加收。\r\n2. 综合单价已含装拆。打开漏装拆费输入，责任人应先找合同依据。程序只能自动定位清单差异。\r\n3. 厂商发来优惠价。把总额下调 100 元。核算会提示汇总不一致，请先核对是否有折扣约定，再修改正式报价。\r\n4. 在正确基准下展开内部毛利试算，令未税成本为 '+(Number(model.net)*0.90).toFixed(2)+' 元，最低毛利率为 20%。预计毛利率约 10%，应由负责人处理。\r\n5. 打印照片把千分位误读为小数点。将第一行含税金额的小数点左移一位，查看行额提示，再与原图核实。\r\n6. 物料同名但点位不同。检查多个座椅或摊位，编号不同且原清单存在时不得仅按重名去重。');
  put('先读我.txt','\ufeff场记 · '+S.job.info.title+'  /  项目 '+S.id+'  修订 '+S.rev+'\r\n'+location.origin+location.pathname+'#'+S.id+'/check'+'\r\n原单合计 '+model.gross+' 元，'+model.upper+'。验收样本从本版项目生成，错漏为人为构造。原单正确仅指与当前项目、计价规则一致。\r\n在同一项目的「在线编辑与检测」选择案例，或导入报价输入中的单个 CSV。先看 00 基准，再试混合 A。可直接改任意数字、删行、重复行，切换完整列检查材质和计费口径。\r\n橙色待人确认需要核对需求或合同。自动重算修改当前副本的计价量、税额、行额、合计与大写，不会替你接受业务变更。未确认的原始报价不会覆盖项目。预期差异按字段列出，一处输入引起的关联金额单独展示，不重复计错。\r\n如果项目或价格表已改，请重新下载本项目验收包。表格为 UTF-8 CSV，可用 Excel 打开。请勿外发内部验收材料。');
  download('场记-'+S.job.info.title+'-报价验收.zip',fflate.zipSync(files),'application/zip')
 }

 function steps(active){
  const points=S.job.points.length,done=countTasks(S.job.points,S.tasks).approved;
  const list=[['layout','26','布置方案',points+' 个点位'],['check','27','报价核对',S.bill.rows.length+' 条明细 · '+money(S.bill.gross)],['print','29','印刷出稿',printList().length+' 款画面'],['field','28','现场验收',S.version?'已验收 '+done+' / '+points:'待确认执行版']];
  return `<div class="jointSteps" aria-label="同一项目的四个环节">${list.map(([path,id,title,meta])=>`<button data-action="go" data-page="${path}" class="${path===active?'current':''}"><i>${id}</i><span><b>${title}</b><small>${meta}</small></span></button>`).join('')}</div>`
 }
 function mount(page){
  if(isSite()||isPress())return;
  const anchor=$('#content .pagehead');
  if(page==='home')anchor?.insertAdjacentHTML('afterend','<div style="display:flex;flex-wrap:wrap;align-items:center;gap:16px;padding:14px 18px;margin:12px 0;background:#edf5ef;border-radius:12px"><b>双场地联验 · 本地处理</b><a style="color:#126552" href="review/core.html">需求与报价复核 ↗</a><a style="color:#126552" href="review/studio.html#A/26">A 科技沙龙 ↗</a><a style="color:#126552" href="review/studio.html#B/26">B 老街咖啡馆 ↗</a><a style="color:#126552" href="review/studio.html#A/27">三表核价</a><a style="color:#126552" href="review/studio.html#A/29">Python 印前</a><a style="color:#126552" href="review/studio.html#A/28">四项验收</a></div>');
  if(page==='home'||page==='cost'&&joint.mode==='cost'){
   anchor?.insertAdjacentHTML('afterend',steps(page==='cost'?'check':'')+(page==='cost'?modes():''))
  }
 }
 function modes(){
  return `<div class="jModes">${[['cost','项目报价'],['check','在线编辑与检测'],['scan','原件审单 · 照片 / PDF / Excel']].map(([k,t])=>`<button data-action="go" data-page="${k}" aria-pressed="${joint.mode===k}">${t}</button>`).join('')}</div>`
 }
 function open(){
  const scan=joint.mode==='scan',title=scan?'原件审单':'在线编辑与检测';
  const top=head(title,`<span>${esc(S.job.info.title)}</span><span>修订 ${S.rev}</span><span>沿用本版点位和价格表</span>`,scan?'':btn("下载验收包","jPack","download")+btn("导出待核单","jExport","download","dark"),versionBadge())+steps('check')+modes();
  if(scan){
   $("#content").innerHTML=top+'<iframe class="jointScan" title="在当前项目内核对原件" src="review/?embedded=1"></iframe>';
   const frame=$('.jointScan');
   frame.onload=()=>frame.contentWindow.postMessage({kind:'quote-project',title:S.job.info.title,items:[...new Set(S.bill.rows.map(r=>r.name))]},location.origin);
   return
  }
  if(!S.bill.rows.length){$('#content').innerHTML=top+box('本项目没有可计价明细，请先布置点位或添加物料。');return}
  prepare();
  const example=joint.launch; joint.launch='';
  if(example){
   const n=variants.findIndex(v=>v.label.startsWith(example==='mix-a'?'混合 A':example==='mix-b'?'混合 B':'正确基准'));
   if(n>=0){work=clone(variants[n].draft);lastChange=variants[n].label;dirty=false;undo=[];search='';showAll=false}
   else toast('本项目缺少此案例依赖的物料，请选其他输入')
  }
  $('#content').innerHTML=top+`<section id="joint">
    <div class="jBar"><label>验收输入 <select id="jCase" aria-label="选择验收输入">${variants.map(({label},i)=>`<option value="${i}">${String(i).padStart(2,'0')}　${esc(label)}</option>`).join('')}</select></label>
    <label class="btn small jChoose">导入项目回签单<input type="file" id="jImport" accept=".csv,.xlsx,.xls" hidden></label>
    ${variants.map((v,i)=>v.label.startsWith('混合')?btn('填入'+v.label.split('·')[0].slice(0,4),'jFast','','small','data-i="'+i+'"'):'').join('')}
    ${btn('恢复项目基准','jReset','','small')+btn('撤销','jUndo','undo','small')}
    <small id="jSource"></small></div>
    <div class="jSummary" id="jSummary"></div>
    <div class="jColumns"><div class="card jEdit">
    <div class="jTools"><b>待核副本</b><input id="jSearch" aria-label="筛选待核单" placeholder="查编号、物料、点位" value="${esc(search)}"><button data-action="jColumns" id="jColumns"></button></div>
    <div class="jGrid" id="jGrid"></div>
    <div id="jTotals"></div>
    </div>
    <div class="card jReview"><div class="jTools"><b>检测结果</b>${btn('重新检测','jRun','','small')}</div>
    <div id="jResult"></div>
    <div class="jActions">${btn('按本稿重算','jRecalc','','primary')+btn('导出核对记录','jReport','','small')+btn('登记核对结果','jRecord','','small')}</div></div>
    </div>
    <div class="jFoot">点选数值直接改动。可用 − 去掉一行，用 ＋ 复制一行。待核副本仅保留在当前页面，刷新、切换项目或更新项目版本会清空。演练无需登记。正式改价请回到项目报价。</div>
    <details class="card jMargin"><summary>内部毛利试算 · 自填成本，结果不写入客户报价</summary>
    <div class="jTools"><label>未税总成本（元） <input id="jCost" inputmode="decimal" placeholder="公司实际成本"></label><label>最低毛利率 % <input id="jFloor" inputmode="decimal" placeholder="公司规定"></label><button type="button" class="btn small" id="jTry">试填毛利不足案例</button><b id="jMargin"></b></div></details>
    </section>`;
  $('#jTry').onclick=()=>{const a=audit(work);if(!a.tot)return toast('先核实无法复算的数值');$('#jCost').value=(Number(a.tot.net)*.90).toFixed(2);$('#jFloor').value='20';summary()};
  $('#jCase').value=String(Math.max(0,variants.findIndex(v=>v.label===lastChange)));
  $('#jCase').onchange=e=>{
   const v=variants[+e.target.value];
   if(v)loadDraft(clone(v.draft),v.label)
  };
  $('#jImport').onchange=async e=>{
   const file=e.target.files[0],epoch=versionKey;if(!file)return;
   try{
    const {data}=await readTable(file);if(versionKey!==epoch||!$('#jGrid'))return;
    loadDraft(fromTable(data),file.name)
   }catch(err){fail(err)}finally{e.target.value=''}
  };
  $('#jSearch').oninput=e=>{search=e.target.value;grid()};
  $('#joint').addEventListener('input',e=>{
   const el=e.target;if(el.id==='jCost'||el.id==='jFloor'){summary();return}
   if(!el.hasAttribute('data-key'))return;
   if(!el.dataset.touch){remember();el.dataset.touch='1'}
   const target=Number(el.dataset.row)===-1?work:work.rows[+el.dataset.row];
   target[el.dataset.key]=el.value;dirty=true;summary()
  });
  $('#joint').addEventListener('focusout',e=>{if(e.target.dataset)delete e.target.dataset.touch});
  redraw()
 }
 function remember(){
  undo.push({work:clone(work),lastChange});if(undo.length>14)undo.shift()
 }
 function loadDraft(w,name){
  remember();work=w;lastChange=name;search='';$('#jSearch').value='';dirty=false;showAll=false;
  redraw();$('#jGrid').scrollTop=0;$('#jGrid').scrollLeft=0;$('#jResult').scrollTop=0
 }
 const keyCell=(i,k)=>'joint_'+i+'_'+k;
 function fieldCell(r,i,k){
  const t=k==='upper'?'人民币大写':S.fields[k],attr=`data-row="${i}" data-key="${k}" id="${keyCell(i,k)}" aria-label="${esc((i<0?'合计':r.id)+' '+t)}"`;
  if(k==='mode')return `<select ${attr}>${[...new Set([r.mode,'含税','未税'])].map(v=>`<option>${esc(v)}</option>`).join('')}</select>`;
  return `<input ${attr} value="${esc(r[k])}" maxlength="${['upper','material'].includes(k)?160:65}" ${['id','name','site','material','unit','upper'].includes(k)?'':'inputmode="decimal"'}>`
 }
 function grid(){
  const fields=showAll?Object.keys(S.fields):['w','h','qty','times','measure','price','tax','vat','gross'];
  $('#jColumns').textContent=showAll?'常用列':'全部列 →';
  const old=$('#jGrid'),y=old.scrollTop,x=old.scrollLeft;
  old.innerHTML=`<table><thead><tr><th>原行 / 物料</th>${fields.map(k=>`<th>${esc(S.fields[k])}</th>`).join('')}<th>操作</th></tr></thead><tbody>${work.rows.map((r,i)=>{
   if(search.trim()&&!Object.values(r).join(' ').toLowerCase().includes(search.trim().toLowerCase()))return '';
   return `<tr><td><div class="jName"><span>${i+2}</span><div><b>${esc(r.id)}</b><small>${esc(r.name)} · ${esc(r.unit)}</small></div><button title="去掉此行" aria-label="去掉 ${esc(r.id)}" data-action="jRemove" data-i="${i}">−</button></div></td>${fields.map(k=>`<td class="jk${k}">${fieldCell(r,i,k)}</td>`).join('')}<td><button aria-label="复制 ${esc(r.id)}" data-action="jCopy" data-i="${i}">＋ 复制</button></td></tr>`
  }).join('')}</tbody></table>`;
  old.scrollTop=y;old.scrollLeft=x;
  $('#jTotals').innerHTML=`<div>${summaryKeys.map(k=>`<label>${S.fields[k]} ${fieldCell(work,-1,k)}</label>`).join('')}</div><label>人民币大写 ${fieldCell(work,-1,'upper')}</label>`;
  summary()
 }
 function summary(){
  const a=audit(work);
  const saved=$('#top .saved');if(saved)saved.textContent='项目已保存 · 待核单仅在此页';
  $('#jSource').textContent=lastChange+(dirty?' · 已改动':'')+' · 仅当前页面';
  $('#joint [data-action="jUndo"]').disabled=!undo.length;
  $('#joint [data-action="jRecalc"]').disabled=(!a.auto.length&&!a.linked.length)||!a.tot;
  $('#jSummary').innerHTML=[['本版报价',money(model.gross)],['待核行复算',a.tot?money(a.tot.gross):'需补全'],['可自动重算',a.auto.length+' 处'],['需人工确认',a.manual.length+' 处']].map(([name,v],i)=>`<div><small>${name}</small><b class="${i===2&&a.auto.length?'jBlue':i===3&&a.manual.length?'jAmber':''}">${v}</b></div>`).join('');
  $('#joint').querySelectorAll('.jErr,.jDiff').forEach(x=>x.classList.remove('jErr','jDiff'));
  for(const t of a.issues)document.getElementById(keyCell(t.i,t.k))?.classList.add(t.auto?'jErr':'jDiff');
  const list=(items,auto)=>items.length?`<h3 class="${auto?'jBlue':'jAmber'}">${auto?'计算差异 · 可重算':'业务差异 · 人工确认'}　${items.length}</h3>`+items.map(t=>{
   const n=a.issues.indexOf(t),editable=t.i!==-2;
   const canRestore=t.i===-2||(!auto&&facts.includes(t.k)&&t.k!=='id'&&t.i>=0);
   return `<div class="jIssue"><button data-action="jLocate" data-pos="${n}"><small>${esc(t.id)}${t.i>=0?' · 第 '+(t.i+2)+' 行':''}　${editable?'定位 ↗':'未出现'}</small><b>${esc(t.title)}</b><span>${esc(t.got||'空')} → ${esc(t.want)}</span><small>${esc(t.tip)}</small></button>${canRestore?btn(t.i===-2?'恢复这行':'采用项目值','jRestore','','small',`data-pos="${n}"`):''}</div>`
  }).join(''):'';
  $('#jResult').innerHTML=(a.linked.length?`<details class="jImpact"><summary>另有 ${a.linked.length} 个联动值，未重复计错</summary>${a.linked.map(x=>`<div>${esc(x.id+' '+x.title)}　${esc(x.got+' → '+x.want)}</div>`).join('')}<small>恢复项目值后会重新检测。按本稿重算会更新这些值，保留业务差异。</small></details>`:'')+list(a.manual,false)+list(a.auto,true)||`<div class="jOK">${icon('check',30)}<h3>与当前项目一致</h3><p>已核对 ${work.rows.length} 行，包含计价量、未税额、税额、含税总额及大写。</p><p>合同范围、成本底价及原始需求仍需业务负责人确认。</p></div>`;
  const cost=amount($('#jCost').value,'price',2),floor=amount($('#jFloor').value,'tax',2),net=a.tot&&amount(a.tot.net,'net',2);
  const label=$('#jMargin');label.className='';
  if(!net||cost==null||floor==null||floor>=10000n){label.textContent='填入未税成本与 0 至不足 100 的毛利率';return}
  const low=(net-cost)*10000n<net*floor;
  label.textContent='毛利率 '+(Number(net-cost)/Number(net)*100).toFixed(2)+'% · '+(low?'低于红线，未税最低报价 '+money2((cost*10000n+9999n-floor)/(10000n-floor)):'达到所填红线');
  label.className=low?'jAmber':'jBlue'
 }
 function redraw(){grid();const idx=variants.findIndex(v=>v.label===lastChange);const old=$('#jCase [value="external"]');if(old)old.remove();if(idx<0)$('#jCase').add(new Option('已导入文件','external'));$('#jCase').value=idx<0?'external':String(idx)}
 function highlight(t){
  if(t.i===-2){toast('对应行不在待核单里。请核实后再恢复。');return}
  search='';$('#jSearch').value='';
  if(!document.getElementById(keyCell(t.i,t.k)))showAll=true;
  grid();const el=document.getElementById(keyCell(t.i,t.k));el?.focus({preventScroll:true});el?.scrollIntoView({block:'center',inline:'center'})
 }
 Object.assign(actions,{
  jPack:pack,jRun:()=>{summary();toast('已对照本项目重新检测')},
  jUndo:()=>{const old=undo.pop();if(old){work=old.work;lastChange=old.lastChange;dirty=true;redraw()}},
  jFast:d=>{const v=variants[+d.i];loadDraft(clone(v.draft),v.label)},
  jReset:()=>loadDraft(clone(model),variants[0].label),
  jColumns:()=>{showAll=!showAll;grid()},
  jRemove:d=>{remember();work.rows.splice(+d.i,1);dirty=true;redraw()},
  jCopy:d=>{remember();work.rows.splice(+d.i+1,0,clone(work.rows[+d.i]));dirty=true;redraw()},
  jLocate:d=>highlight(audit(work).issues[+d.pos]),
  jRestore:d=>{
   const t=audit(work).issues[+d.pos],i=model.rows.findIndex(r=>r.id===normalize(t.id).toUpperCase());
   if(i<0)return;remember();
   if(t.i===-2)work.rows.splice(i,0,clone(model.rows[i]));else work.rows[t.i][t.k]=model.rows[i][t.k];
   dirty=true;redraw();toast('仅恢复待核副本，可撤销')
  },
  jRecalc:()=>{
   const a=audit(work);if(!a.tot||(!a.auto.length&&!a.linked.length))return;
   if(a.manual.length&&!confirm('当前有 '+a.manual.length+' 项业务差异。将以待核副本的数量、单价及现有行重算金额与大写，不补回缺项，也不修改项目。确定继续？'))return;
   remember();work.rows.forEach((r,i)=>Object.assign(r,a.calc[i]));Object.assign(work,a.tot);
   dirty=true;redraw();toast('已重算待核副本，业务差异仍需确认')
  },
  jExport:()=>download('待核单-'+S.job.info.title+'.csv',csv(toTable(work))),
  jReport:()=>{
   const a=audit(work);
   download('内部核对记录-'+S.job.info.title+'.csv',csv([['项目','修订','待核行数','复算含税','自动项','人工项'],[S.job.info.title,S.rev,work.rows.length,a.tot?.gross||'待核',a.auto.length,a.manual.length],['行号','编号','差异','原值','核对依据','处理','说明'],...a.issues.map(t=>[t.i>=0?t.i+2:'—',t.id,t.title,t.got,t.want,t.auto?'按行复算':'人工确认',t.tip])]))
  },
  jRecord:async()=>{
   const a=audit(work);if(!confirm('将本次 '+a.issues.length+' 处差异登记到项目。未解决的差异会影响定稿。只记录数量，待核副本会清空，请先导出需要的文件。确认登记？'))return;
   await post('audit',{issues:a.issues.length});await updated('已登记回签核对结果','cost')
  }
 });
 return {mode:'cost',mount,open}
})();

