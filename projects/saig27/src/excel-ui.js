let xstate=null,xloading=false;
function readLocalExcel(buffer,reuse=true){
 return new Promise((resolve,reject)=>{
   const u=URL.createObjectURL(new Blob([$('#worker').textContent],{type:'text/javascript'}));
   const worker=new Worker(u);
   function finish(error,value){
     worker.terminate();URL.revokeObjectURL(u);clearTimeout(limit);
     if(error)reject(Error(error));else resolve(value);
   }
   const limit=setTimeout(()=>finish('解析超时，请缩小工作簿'),15000);
   worker.onmessage=e=>finish(e.data.error,e.data.book);
   worker.onerror=()=>finish('工作簿解析失败，请另存为未加密的 Excel');
   worker.postMessage({buffer,reuse},[buffer]);
 });
}
async function openExcel(file,baseline,reuse=true,toggle=false){
 if(xloading)return;
 xloading=true;
 try{
   if(file.size>12000000)throw Error('Excel 最大 12 MB，请移除图片后重试');
   toast('正在本机读取 Excel…');
   const book=await readLocalExcel(await file.arrayBuffer(),reuse);
   if(!book.length)throw Error('空工作簿');
   if(toggle)xstate={...xstate,book,reuse};
   else if(!baseline)xstate={file,reuse,name:file.name,book,base:null,idx:Math.max(0,book.findIndex(s=>s.rows.length)),delta:[]};
   else{
     if(!xstate||!book.some(s=>s.rows.length&&xstate.book.some(c=>c.name===s.name)))throw Error('找不到同名的基准明细表，确认两个版本的工作表名称一致');
     xstate.base=file.name;xstate.delta=xcompare(xstate.book,book);
   }
   $('#toast').textContent='';excelView();
 }catch(e){$('#toast').textContent='';show('Excel 导入失败','<p>'+esc(e.message)+'</p><p>当前数据保留。请用未加密的原生 Excel 文件重试。</p>')}
 finally{xloading=false}
}
$('#xbase').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)openExcel(f,true)};
function excelView(){
 const {name,book,idx,base,delta}=xstate,s=book[idx];
 const issues=[...delta,...book.flatMap(t=>t.issues.filter(v=>v.kind!=='gap'||!base).map(v=>({...v,sheet:t.name})))];
 const diff=delta.filter(v=>v.kind!=='linked');
 const warn=new Set(issues.filter(v=>v.sheet===s.name&&v.kind!=='missing').map(v=>v.n));
 const measured=s.sum??s.amountSum;
 const fmt=v=>v==null?'—':money(BigInt(v));
 const head=Object.entries(s.header).map(([key,c])=>xlTitle[key]+' '+c).join('　');
 const blocks=[diff,issues.filter(v=>v.kind==='math'||v.kind==='gap'),delta.filter(v=>v.kind==='linked')];
 const detail=blocks.map((arr,j)=>!arr.length?'':`<div class="group">${['与基准不同','单表重算提示','公式值联动'][j]} · ${arr.length}</div>`+arr.map(v=>`<div class="issue" data-xlcode="${esc(v.f||v.kind)}"><h3>${esc(v.sheet)} · ${esc(v.cell||v.n+' 行')}</h3><p>${esc(v.msg)}</p>${v.kind!=='missing'&&v.kind!=='gap'&&v.n?button('xlrow-'+issues.indexOf(v),'定位原行 →','plain'):''}</div>`).join('')).join('');
 $('#app').innerHTML=`<section class="xview">
 <div class="bar"><div><h1>${esc(name)} ${pill('Excel 只读核对')}</h1><p class="sub">${base?'基准文件　'+esc(base):'单表检查　·　如需查漏项和联动改价，请添加同版式基准文件'}</p></div>${flex}
 <div class="actions">${button('xlback','返回工作台')+button('import','换待核文件')+button('xlbase',base?'更换基准':'添加基准 Excel','primary')+button('xlprint','打印')}</div></div>
 <section class="summary">
 <div class="total"><small>当前表 · ${s.sum==null&&s.amountSum!=null?"行额加总":"明细重算"}</small><div class="num">${fmt(measured)}</div><p>${measured==null?'未完整识别，暂不合计':upper(BigInt(measured))}</p></div>
 <div><small>原表汇总</small><div class="num">${fmt(s.reported)}</div><p>${s.reported!=null&&measured!=null?'差额 '+fmt(measured-s.reported):s.amountSum!=null?'行额合计 '+fmt(s.amountSum):'无法确认差额'}</p></div>
 <div><small>当前表 · 识别明细</small><div class="num">${s.rows.length} 行</div><p>工作簿共 ${book.length} 张表</p></div>
 <div><small>全簿 · 基准差异</small><div class="num">${base?diff.length+' 项':'未比对'}</div><p>公式联动另列</p></div></section>
 <div class="body"><div><section class="panel">
 <div class="tools"><b>工作表</b><select aria-label="工作表" id="sheet">${book.map((t,k)=>`<option value="${k}" ${k===idx?'selected':''}>${esc(t.name)} · ${t.rows.length} 行</option>`).join('')}</select>${flex}${pill('单表提示 '+s.issues.filter(v=>v.kind!=='gap'||!base).length,s.issues.some(v=>v.kind!=='gap'||!base))}</div>
 <div class="xinfo">${esc(head)}${s.notes.map(x=>'<p>'+esc(x)+'</p>').join('')} ${s.rows.some(r=>r.reusable)?button('xltoggle',xstate.reuse?'重复使用项改按场计费':'重复使用项改按一次计费','mini'):''}</div>
 <div class="scroll"><table><thead><tr><th>原行</th><th>点位 / 物料</th><th>单位</th><th>数量${s.header.times?" × 次数":""}</th><th>单价</th><th>原行额</th><th>重算</th><th>核对</th></tr></thead>
 <tbody>${s.rows.map((r,i)=>{const v=r.values;return `<tr id="xr${r.n}" data-action="xlitem-${i}" class="${warn.has(r.n)?'warn':''}"><td>${r.n}</td><td class="xtext"><strong>${esc(v.item||'—')}</strong><small>${esc([v.site,v.spec].filter(Boolean).join(' · '))}</small></td><td>${esc(v.unit)}</td><td>${esc(v.qty)}${v.times?' × '+esc(r.reusable&&xstate.reuse?'1':v.times):''}${r.reusable?'<small>重复使用</small>':''}</td><td>${esc(v.price)}</td><td>${fmt(r.orig)}</td><td>${fmt(r.expected)}</td><td>${button('xlitem-'+i,warn.has(r.n)?'差异':r.expected==null||r.orig==null?'待核':'详情','plain '+(warn.has(r.n)?'bad':''))}</td></tr>`}).join('')}</tbody></table></div>
 <div class="bottom"><small>本地只读 · 点击行查看原值和公式。按列值复算，税点或特殊计价条件需复核。</small></div></section></div>
 <aside class="panel"><div class="row"><h2>全簿核对</h2>${flex}${pill(issues.length+' 条提示',issues.length)}</div>
 ${detail||'<div class="clean"><h3>未发现可判定的差异</h3><p class="sub">请检查表头、识别行数和原表合计。缺列与未识别内容无法自动确认。</p></div>'}
 </aside></div></section>`;
 $('#sheet').onchange=e=>{xstate.idx=+e.target.value;excelView()};
 xstate.viewIssues=issues;
}
document.addEventListener('click',e=>{
 const [action,id]=(e.target.closest('[data-action]')?.dataset.action||'').split('-');
 if(!xstate)return;
 if(xloading)return;
 if(action==='xlback'){xstate=null;render();return}
 if(action==='xltoggle')openExcel(xstate.file,false,!xstate.reuse,true);
 if(action==='xlbase')$('#xbase').click();
 if(action==='xlprint')window.print();
 if(action==='xlrow'){
   const v=xstate.viewIssues[+id];xstate.idx=xstate.book.findIndex(s=>s.name===v.sheet);
   excelView();
   const r=$('#xr'+v.n);
   if(r){r.scrollIntoView({block:'center'});r.classList.add('selected')}else toast('请在原表查看第 '+v.n+' 行');
 }
 if(action==='xlitem'){
   const s=xstate.book[xstate.idx],r=s.rows[+id];
   show(esc(s.name)+' · 第 '+r.n+' 行',Object.entries(r.values).map(([f,v])=>`<p><b>${xlTitle[f]}　${s.header[f].replace(/[0-9]+$/,'')+r.n}</b>　${esc(v)||'—'} ${r.formulas[f]?'<br>公式　'+esc(r.formulas[f]):''}</p>`).join(''));
 }
});
