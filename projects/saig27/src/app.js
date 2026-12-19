const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const button=(a,s,cls='',attr='')=>`<button type="button" class="${cls}" data-action="${a}" ${attr}>${s}</button>`;
const pill=(s,b=false)=>`<span class="pill ${b?'bad':''}">${s}</span>`;
const flex='<span class="grow"></span>';
let d=example(0),which=0,tab='lines',res,undo=[],dirty=false,timer;
const modal=$('#modal');
function toast(s){clearTimeout(timer);$('#toast').textContent=s;timer=setTimeout(()=>$('#toast').textContent='',3600)}
function show(title,body){
 modal.innerHTML=`<div class="row"><h2>${title}</h2>${flex}${button('close','关闭','plain')}</div>${body}`;
 if(!modal.open)modal.showModal();
}
function change(fn,msg='已重新核算'){
 undo.push(structuredClone({d,which,tab,dirty}));if(undo.length>25)undo.shift();
 fn();dirty=true;modal.close();render();toast(msg);
}
function loadProject(data,index){
 if(dirty&&!confirm('替换当前内容？如需长期保存，请先导出。')){render();return}
 change(()=>{d=data;which=index;tab='lines'},'已载入，可撤销');dirty=false;render();
}
function review(){
 const a=res.issues;
 const sections=[[],[]];
 a.forEach(({tab:t,i,code,msg,detail,fix},j)=>{
   const r=d[t][i],link=r?[r.site,r.item].filter(Boolean).join(' · '):names[t];
   const secondary=['amount','tax','total'].includes(code);
   sections[secondary?1:0].push(`<div class="issue" data-code="${code}"><h3>${esc(msg)}</h3>
    <p>${esc(link)}${detail?'　'+esc(detail):''}</p>
    ${button('locate-'+j,i<0?'添加':t==='bill'?'编辑汇总':'查看'+names[t]+' #'+(i+1),'plain')}
    ${fix?button('fix-'+j,fix.insert?'补入报价':secondary?'采用核算值':code==='words'?'按小写修正':'按依据修正','plain'):''}</div>`);
 });
 return `<aside class="panel"><div class="row"><h2>错漏核对</h2>${flex}${pill(a.length?a.length+' 条提示':'已通过',!!a.length)}</div>
 ${a.length?sections.map((s,i)=>s.length?`<div class="group">${i?'金额复核 · 可能随明细联动':'清单、单价与大写'}　${s.length}</div>${s.join('')}`:'').join(''):
 '<div class="clean"><div class="check">✓</div><h2>未发现差异</h2><p class="sub">已核对点位、价格、税额和大小写。<br>请确认基准表与实际约定一致。</p></div>'}</aside>`;
}
function table(){
 const cols={lines:['点位 / 物料','规格 / 计价量','数量 × 场','单价 / 税点','原行金额','含税小计','状态'],prices:['物料','单位','约定单价','口径','税点','依据'],needs:['点位','物料','规格','数量','场次','覆盖']}[tab];
 const body=d[tab].map((r,i)=>{
   const v=res.rows[i],errors=res.issues.filter(x=>x.tab===tab&&x.i===i);
   const color=f=>errors.some(e=>e.code===f)?'bad':'';
   const status=errors.length?pill(errors.some(e=>e.code==='missing')?'漏项':errors.length+' 项',true):pill(tab==='needs'?'已列':'正常');
   let cells;
   if(tab==='lines')cells=`<td><strong>${esc(r.item)}</strong><small>${esc(r.site)}</small></td>
    <td class="${color('size')}">${esc(size(r))}<small>${v?.count??'—'} ${esc(r.unit)}</small></td>
    <td><span class="${color('qty')}">${esc(r.qty)}</span> × <span class="${color('times')}">${esc(r.times)}</span></td>
    <td><span class="${color('price')}">${esc(r.price)}</span><small class="${color('rate')}">${esc(r.mode)} · ${esc(r.rate)}%</small></td>
    <td class="right ${color('amount')}">${esc(r.amount)||'—'}</td><td class="right"><strong>${money(v?.total)}</strong><small>税 ${money(v?.tax)}</small></td><td>${status}</td>`;
   if(tab==='needs')cells=`<td>${esc(r.site)}</td><td><strong>${esc(r.item)}</strong></td><td>${esc(size(r))}</td><td>${esc(r.qty)}</td><td>${esc(r.times)}</td><td>${status}</td>`;
   if(tab==='prices')cells=[r.item,r.unit,r.price,r.mode,r.rate+'%',r.source].map(s=>'<td>'+esc(s)+'</td>').join('');
   return `<tr data-action="edit-${tab}-${i}" class="${errors.length?'warn':''}"><td><small>${String(i+1).padStart(2,'0')}</small></td>${cells}<td>${button('edit-'+tab+'-'+i,'编辑','plain')}</td></tr>`;
 }).join('');
 return `<section class="panel"><div class="tabs">${['lines','needs','prices'].map(t=>button('tab-'+t,names[t]+'<b>'+d[t].length+'</b>',tab===t?'on':'')).join('')}</div>
 <div class="tools"><small>${{lines:'点击行修改 · 原行金额沿用单价口径',needs:'按点位和物料匹配，拆行合计数量',prices:'按物料名匹配，同名不同规格请分别命名'}[tab]}</small>${flex}
 ${tab==='lines'?button('make','从点位生成'):''}${button('new-'+tab,'＋ 添加'+{lines:'明细',needs:'点位',prices:'价格'}[tab],'primary')}</div>
 <div class="scroll"><table><thead><tr><th>#</th>${cols.map(c=>'<th class="'+(['原行金额','含税小计'].includes(c)?'right':'')+'">'+c+'</th>').join('')}<th></th></tr></thead>
 <tbody>${body}</tbody></table></div>${body?'':'<div class="clean">先建立价格表和点位清单，再生成报价或逐行录入。</div>'}
 <div class="bottom"><small>点位需求 ${d.needs.length} 项　·　<span class="${res.missing?'bad':'ok'}">漏项 ${res.missing}</span></small>${flex}
 ${button('detail','查看核算过程 →','plain')}</div></section>`;
}
function render(){
 res=audit(d);
 const a=res,b=d.bill,delta=a.total!=null&&a.original!=null?a.total-a.original:null;
 const options=scenarios.map((v,i)=>`<option value="${i}" ${i===which?'selected':''}>${v}</option>`).join('');
 const mismatch=f=>a.issues.some(x=>x.tab==='bill'&&x.code===f);
 $('#app').innerHTML=`<div class="bar"><div><h1>${esc(b.title)||'未命名项目'} ${pill(a.issues.length?'待复核':'核对通过',!!a.issues.length)}</h1>
 <p class="sub">${esc(b.note)||'本地项目'}${dirty?'　·　更改未导出':''}</p></div>${flex}
 <div class="actions"><select aria-label="切换示例" id="examples"><option value="" disabled selected>${which<0?'本地文件':'切换示例'}</option>${options}<option value="reset">重新载入当前示例</option></select>
 ${button('undo','↶ 撤销','',undo.length?'':'disabled')+button('import','导入 Excel / CSV')+button('export','导出 / 打印','primary')}</div></div>
 <section class="summary">
 <div class="total"><small>核算含税合计 ${a.total===null?'· 数据不全':a.missing?'· 含漏项提示':''}</small><div class="num"><span>¥</span>${money(a.total)}</div><p>${upper(a.total)||'请先修正无效明细'}</p></div>
 <div><small>未税金额</small><div class="num"><span>¥</span>${money(a.net)}</div><p>${d.lines.length} 行报价 · 按行取分</p></div>
 <div><small>税额合计</small><div class="num"><span>¥</span>${money(a.tax)}</div><p>原单税额　${money(fixed(b.tax))}</p></div>
 <div><small>原单含税合计</small><div class="num"><span>¥</span>${money(a.original)}</div><p class="${delta?'diff':''}">${delta===null?'待补充':delta===0n?'✓ 与核算金额一致':'核算差额　'+(delta>0n?'+':'')+money(delta)}</p></div></section>
 <div class="body"><div>${table()}
 <section class="panel bill"><div class="row"><h2>原单汇总</h2>${pill(mismatch('words')||a.original===null?'大小写待核对':'大小写一致',mismatch('words')||a.original===null)}${flex}${button('edit-bill-0','编辑汇总','plain')}</div>
 <div class="billgrid">${['tax','total','words'].map(f=>`<div><small>${labels[f]}</small><b class="${mismatch(f)?'bad':''}">${esc(b[f])||'未填写'}</b></div>`).join('')}</div></section>
 </div>${review()}</div>`;
 $('#examples').onchange=e=>{let i=e.target.value==='reset'?which:Number(e.target.value);if(i<0){toast('请重新导入本地文件');render()}else loadProject(example(i),i)};
}
function edit(t,i){
 const isNew=i<0,old=t==='bill'?d.bill:d[t][i],r=old||{qty:'1',times:'1',scale:'m',mode:'未税',rate:'6',unit:'套'};
 const choices={scale:['m','cm','mm'],mode:['未税','含税']};
 const inputs=layout[t].map(f=>{
   const value=esc(r[f]);
   let input=choices[f]?`<select name="${f}">${choices[f].map(s=>`<option ${s===value?'selected':''}>${s}</option>`).join('')}</select>`:`<input maxlength="300" name="${f}" value="${value}" ${f==='item'&&t!=='prices'?'list="items"':''} ${f==='unit'?'list="units"':''}>`;
   return `<label class="${['title','note','words','source'].includes(f)?'wide':''}">${labels[f]}${input}</label>`;
 }).join('');
 const tip={lines:'原行金额 = 计价量 × 单价。核对旧单时保留原值。',prices:'按物料名固定单价、计价单位、税率与含税口径。',needs:'按面积填宽高，按米只填长度，按件两项留空。',bill:'如实填写原单。新建报价可采用核算结果。'}[t];
 show((isNew?'新增':'编辑')+names[t]+(t!=='bill'&&!isNew?' #'+(i+1):''),`<p class="hint">${tip}</p><form id="editor"><div class="fields">${inputs}</div>
 <datalist id="items">${d.prices.map(x=>'<option value="'+esc(x.item)+'">').join('')}</datalist>
 <datalist id="units">${['㎡','米','套','台','面','张','组','人','车次'].map(x=>'<option>'+x+'</option>').join('')}</datalist>
 <div class="preview" id="live"></div>
 <div class="footer">${old&&t!=='bill'?button('delete','删除此行','plain danger'):''}${flex}${['bill','lines'].includes(t)?button('fill',t==='bill'?'填入核算结果':'填入行金额'):''}<button class="primary">保存并核算</button></div></form>`);
 const form=$('#editor'),get=()=>Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim()]));
 const live=()=>{const a=get(),v=t==='lines'?compute(a):null;
 $('#live').textContent=t==='lines'?(v?'计价量 '+v.count+a.unit+'　行金额 '+dec(v.amount)+'　税额 '+dec(v.tax)+'　含税 '+dec(v.total):'检查尺寸、数量、单价和税率。按件不填尺寸，按米只填长度。'):t==='bill'?'小写对应 '+(upper(fixed(a.total))||'—')+'　核算 '+dec(res.total):'保存后重新比对报价，原报价不会被覆盖。'};
 form.oninput=live;live();
 if(t==='lines')form.elements.namedItem('item').onchange=()=>{
   const p=d.prices.find(x=>key(x.item)===key(get().item));
   if(isNew&&p)for(const f of ['unit','price','rate','mode'])form.elements[f].value=p[f];
   live();
 };
 if(form.querySelector('[data-action=fill]'))form.querySelector('[data-action=fill]').onclick=()=>{
   const v=t==='lines'?compute(get()):null;
   if(t==='lines'&&v)form.elements.amount.value=dec(v.amount);
   else if(t==='bill'&&res.total!==null){for(const [f,s] of Object.entries({tax:dec(res.tax),total:dec(res.total),words:upper(res.total)}))form.elements[f].value=s}
   live();
 };
 if(old&&t!=='bill')form.querySelector('[data-action=delete]').onclick=()=>change(()=>d[t].splice(i,1),'已删除，可撤销');
 form.onsubmit=e=>{e.preventDefault();const obj=get();change(()=>{if(t==='bill')d.bill=obj;else if(isNew)d[t].push(obj);else d[t][i]=obj})};
}
function details(){
 show('逐行核算过程',`<p>先计算尺寸、数量和场次的乘积，再乘单价。每行金额和税额各四舍五入到分。</p><div class="preview">未税单价　税额 = 行额 × 税率<br>含税单价　税额 = 行额 × 税率 ÷ (1 + 税率)</div>
 ${d.lines.map((r,i)=>{const v=res.rows[i];return `<h3>${i+1}　${esc(r.site)} · ${esc(r.item)}</h3><p>${v?esc(v.count+r.unit+' × '+r.price+' = '+dec(v.amount)+'（'+r.mode+'） · 税率 '+r.rate+'%')+'<br>未税 '+dec(v.net)+' ＋ 税 '+dec(v.tax)+' ＝ 含税 <b>'+dec(v.total)+'</b>':'输入无效，无法核算'}</p>`}).join('')}
 <hr><b>合计　${money(res.net)} ＋ ${money(res.tax)} ＝ ${money(res.total)}</b>`);
}
document.addEventListener('click',e=>{
 const el=e.target.closest('[data-action]');if(!el)return;
 const [a,t,k]=el.dataset.action.split('-'),err=res.issues[+t];
 if(a==='tab'){tab=t;render()}
 if(a==='edit'||a==='new')edit(t,k==null?-1:+k);
 if(a==='close')modal.close();
 if(a==='detail')details();
 if(a==='undo'&&undo.length){({d,which,tab,dirty}=undo.pop());render();toast('已撤销')}
 if(a==='locate'){if(err.tab!=='bill'){tab=err.tab;render()}edit(err.tab,err.i)}
 if(a==='fix')change(()=>{
   if(err.fix.insert)d.lines.push(fromNeed(d,d.needs[err.i]));
   else Object.assign(err.tab==='bill'?d.bill:d.lines[err.i],err.fix);
 },'已修正并重新核算，可撤销');
 if(a==='make'){
   if(!d.needs.length||res.issues.some(x=>['prices','needs'].includes(x.tab)&&x.code!=='missing'))return toast('请先完善价格表和点位清单');
   if(d.lines.length&&!confirm('将替换全部报价明细，保留原单汇总。继续？'))return;
   change(()=>{d.lines=d.needs.map(n=>fromNeed(d,n))},'已生成，请在编辑汇总中核对或填入金额');
 }
 if(a==='help')show('使用说明',`<h3>核旧单</h3><p>先录入独立价格表和点位清单，再填写报价明细与原单汇总。点击行编辑，按提示定位、修正或撤销。差异条数包含联动变化。</p>
 <h3>做新单</h3><p>切换到空白项目。先建价格，再填点位。在报价明细选择「从点位生成」，最后编辑汇总，填入核算结果并保存。</p>
 <h3>计量与金额</h3><p>㎡ 填宽高，米只填长，其他单位按件，尺寸留空。尺寸最多三位小数，数量与场次为正整数，单价和税点最多两位小数。含税行拆税，未税行加税。差额为核算减原单。</p>
 <h3>数据边界</h3><p>原单大写按原单小写比对。点位和物料名需对应，完全重复的拆行请合并。内置价格为演示约定，使用前请核实。价格来源和测试记录见交付包 docs。</p>
 <h3>直接核对 Excel</h3><p>选择待核 .xlsx 或 .xls，查看识别列与逐行复算。选择同版式基准原件可发现删行和改值。仅使用保存的公式值，无法识别的行需复核。</p>
 <h3>仅在本机处理</h3><p>关闭或刷新会丢失修改，离开前请导出 JSON。也支持本工具的 JSON 或 UTF-8 CSV 模板。请勿对外发送历史报价。</p>`);
 if(a==='import')$('#file').click();
 if(a==='export')show('导出当前项目',`<p>文件保存在本机。JSON 和 CSV 均包含价格表、点位、报价与原单汇总。打印包含明细及核对提示。</p><div class="footer">${button('json','保存 JSON','primary')+button('csv','CSV 表格')+button('print','打印 / PDF')}</div>`);
 if(a==='print'){modal.close();tab='lines';render();window.print()}
 if(a==='json'||a==='csv'){
   try{download(a==='json'?JSON.stringify(d,null,2):csv(d),a);modal.close();toast('已请求下载，请在本机确认保存')}catch(e){show('无法导出','<p>'+esc(e.message)+'</p>')}
 }
});
$('#file').onchange=async e=>{
 const file=e.target.files[0];e.target.value='';if(!file)return;
 if(/\.xlsx?$/i.test(file.name))return openExcel(file,false);
 try{if(file.size>4000000)throw Error('文件超过 4 MB');
 const s=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
 const data=/\.csv$/i.test(file.name)?parseCSV(s):validateFile(JSON.parse(s));
 if(xstate){xstate=null;render()}
 loadProject(data,-1)
 }catch(e){show('导入失败','<p>'+esc(e.message)+'</p><p>已保留当前项目。请使用本工具导出的 CSV 或 JSON 模板。</p>')}
};
window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=true}};
render();
