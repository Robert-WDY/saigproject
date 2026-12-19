'use strict';
const $=s=>document.querySelector(s),E=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const canvasAB=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h}).getContext('2d');
async function bitmap(src){const im=new Image();im.src=src;await im.decode();return im}
function img(src){return /^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(src||'')?src:''}
let data,idx=0,zone=0,tab=0,dirty=false,place=false,timer,filter='',busy=false;
const current=()=>data.nodes[idx],btn=(text,action,value='',on=false)=>`<button data-do="${action}" data-v="${E(value)}" class="${on?'active':''}">${E(text)}</button>`;
function notice(t){clearTimeout(timer);$('#notice').hidden=false;$('#notice').textContent=t;timer=setTimeout(()=>$('#notice').hidden=true,5500)}
function keepRoute(d){
 window.FieldDesk?.schedule(d,()=>({meta:{kind:'map',title:d.title||'未命名点位',file:d.source,detail:'点位与图稿 · '+d.nodes.length+' 个点位 · '+d.rows.length+' 项物料'},value:d}),()=>{if(data===d)dirty=false})
}
function changed(){$('#deck').replaceChildren();dirty=true;$('#save').textContent='保存底稿 •';keepRoute(data)}
window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=true}};
function loadProject(d){
 if(d.version!=='route-1'||!d.nodes?.length||!d.maps?.length||!Array.isArray(d.rows))throw Error('请选择由多点位工作台保存的 JSON 底稿');
 const ids=new Set();
 for(const n of d.nodes){if(!/^[\w-]+$/.test(n.id)||ids.has(n.id)||!Number.isInteger(n.zone)||!d.maps[n.zone])throw Error('点位或总图关联异常');ids.add(n.id)}
 if(d.rows.some(r=>r.point!=='ALL'&&!ids.has(r.point)))throw Error('清单存在未知点位');
 data=d;idx=tab=0;zone=current().zone;filter='';dirty=place=false;$('#start').hidden=true;$('#work').hidden=$('#save').hidden=false;$('#save').textContent='保存底稿';$('#deck').replaceChildren();render();keepRoute(data)
}
if(window.FieldDesk?.resuming){
 FieldDesk.payload(FieldDesk.resuming).then(d=>{FieldDesk.bind(d,FieldDesk.resuming);loadProject(d)}).catch(()=>notice('无法读取这份历史，请重新选择原件或底稿。'))
}
function download(raw,name,type){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([raw],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
$('#save').onclick=()=>{download(JSON.stringify(data),data.title+'-项目底稿.json','application/json');dirty=false;$('#save').textContent='保存底稿';notice('已生成底稿，请检查下载目录。底稿含内部数据，请妥善保管。')};
async function importPdf(f){
 const lib=await import('./vendor/pdf.min.mjs');lib.GlobalWorkerOptions.workerSrc=new URL('vendor/pdf.worker.min.mjs',location.href).href;
 const bytes=new Uint8Array(await f.arrayBuffer()),hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 const doc=await lib.getDocument({data:bytes,isEvalSupported:false,useSystemFonts:true}).promise;
 try{
 if(doc.numPages>60)throw Error('请分成每份 60 页以内的 PDF');
 const maps=[];
 for(let i=1;i<=doc.numPages;i++){
  notice('正在本机提取第 '+i+' / '+doc.numPages+' 页');
  const p=await doc.getPage(i),v=p.getViewport({scale:1}),viewport=p.getViewport({scale:1550/Math.max(v.width,v.height)}),c=canvasAB(viewport.width,viewport.height);
  await p.render({canvasContext:c,viewport}).promise;
  maps.push({ratio:v.width/v.height,name:'第 '+i+' 页',page:i,img:c.canvas.toDataURL('image/jpeg',.88),desc:''});p.cleanup()
 }
 return {version:'route-1',title:f.name.replace(/\.pdf$/i,''),subtitle:'现场布置方案',source:f.name,credit:'客户提供资料',digest:hash,maps,nodes:[fresh(1,0)],rows:[],rate:'',memo:'请指定总图、标记位置并逐项确认范围。参考图仅供核对。',raw:true}
 }finally{await doc.destroy()}
}
function fresh(i,z){return {id:'P'+String(i).padStart(2,'0'),name:'点位 '+i,zone:z,x:50,y:50,page:z+1,summary:'',ask:'',check:'',note:''}}
for(const key of ['pdf','open'])$('#'+key).onchange=async e=>{
 const f=e.target.files[0];e.target.value='';if(!f||busy||dirty&&!confirm('当前修改未保存，仍要切换项目吗？'))return;
 busy=true;try{loadProject(key==='pdf'?await importPdf(f):JSON.parse(await f.text()));notice('本机已打开，可编辑并保存为新底稿')}catch(err){notice(err.message)}finally{busy=false}
};
function field(label,k,v='',type='',dest='node'){
 const attrs=`data-d="${dest}" data-k="${k}"`;
 return `<label class="field">${E(label)}${Array.isArray(type)?`<select ${attrs}>${type.map(([id,t])=>`<option value="${E(id)}" ${String(id)===String(v)?'selected':''}>${E(t)}</option>`).join('')}</select>`:type==='area'?`<textarea rows="2" ${attrs}>${E(v)}</textarea>`:`<input ${attrs} value="${E(v)}">`}</label>`
}
const figure=(src,label)=>img(src)?`<figure><img src="${img(src)}" alt="${E(label)}"><figcaption>${E(label)}</figcaption></figure>`:'';
function mapHtml(z,print=false){
 const m=data.maps[z];if(!img(m.img))return "";
 return `<div style="--ar:${Number(m.ratio)||1.66}" class="map ${['overview','route','water'][z]||''}"><img alt="${E(m.name)}" src="${img(m.img)}">${data.nodes.map((n,i)=>n.zone===z?`<button title="${E(n.name)}" data-do="node" data-v="${i}" class="pin ${!print&&i===idx?'active':''}" style="left:${Number(n.x)}%;top:${Number(n.y)}%">${E(n.id)}</button>`:'').join('')}</div>`
}
const strip=()=>'<div class="strip">'+data.nodes.map((n,i)=>btn(n.id+' '+n.name,'node',i,i===idx)).join('')+'</div>';
const navNode=()=>`<div class="line">${btn('‹ 上一处','prev')}<b>${idx+1} / ${data.nodes.length}</b>${btn('下一处 ›','next')}</div>`;
const art=n=>n.art||data.maps[n.ref]?.img||'';
function plan(){
 const n=current(),m=data.maps[zone],list=data.maps.map((u,i)=>[i,u.name]);
 return `<div class="split"><div><article><div class="strip">${list.map(([i,t])=>btn(t,'zone',i,i===zone)).join('')}</div><small>原稿 P${E(m.page)}　${E(m.desc)}</small>${mapHtml(zone)}
 <div class="line">${btn(place?'点击图上新位置…':'在此图定位 '+n.id,'pin','',place)}${btn('＋ 新增点位','new')}</div>
 <small>标记仅表示示意位置，不能用作放样尺寸。点击地图可放大。</small></article>${strip()}<div class="tip">${E(data.memo)}</div>
 <details><summary>编辑项目与图名</summary>${field('项目名','title',data.title,'','project')+field('副标题','subtitle',data.subtitle,'','project')+field('图名','name',m.name,'','map')+field('图说','desc',m.desc,'area','map')+field('内部记录','memo',data.memo,'area','project')}</details></div>
 <article>${navNode()}<h2 style="margin-top:12px">${n.id}　${E(n.name)}</h2><small>来源 P${E(n.page)}　·　${E(data.credit)}</small><p>${E(n.summary)}</p>
 <div class="grid pair">${figure(n.site,n.siteLabel)+figure(art(n),'设计参考')}</div>
 <div class="tip"><b>请确认　</b>${E(n.ask||'现场尺寸、数量与责任方')}</div>
 <p><b>验收取证　</b>${E(n.check||'待补充')}</p>
 <details ${data.raw?'open':''}><summary>修改点位与客户图说</summary>${field('点位名称','name',n.name)+field('提案图说','summary',n.summary,'area')+field('待确认','ask',n.ask,'area')+field('取证要求','check',n.check,'area')+field('更换参考页','ref',n.ref??'',[['','未指定'],...list])}</details>
 ${field('内部跟进 · 不进入客户提案','note',n.note,'area')}
 <div class="line">${btn('核对关联费用','cost')+btn('现场取证','field')}</div></article></div>`
}

async function inspectFile(f){
 const bytes=new Uint8Array(await f.arrayBuffer()),a=auditWorkbook(bytes,f.name);
 if(crypto.subtle)a.hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
 return {bytes,a}
}
$('#excel').onchange=async e=>{
 const f=e.target.files[0];e.target.value='';if(!f||dirty&&!confirm('将打开独立报价，当前未保存的修改会丢失，继续吗？'))return;
 try{loadProject(fromQuote((await inspectFile(f)).a));tab=1;render()}catch(err){notice(err.message)}
};
function linked(n){return data.rows.filter(r=>r.point===n.id)}
function amount(r){
 if(r.scope!=='计入')return '—';
 try{return cash(lineValue(r))}catch{return '待补'}
}
function totals(){
 const inScope=data.rows.filter(r=>r.scope==='计入'),values=[];
 let missing=0;
 for(const r of inScope){try{values.push({sub:lineValue(r)})}catch{missing++}}
 const pending=data.rows.filter(r=>r.scope==='待确认').length;
 try{
 const t=billTotals(values,data.rate||'0');
 return '已核算 '+values.length+' 行　'+(values.length?'¥'+cash(t.net):'暂无金额')+'　缺数 '+missing+' 行　待定范围 '+pending+' 行'+(data.rate&&values.length?'　按未税价另加税后 ¥'+cash(t.gross)+' · '+t.cap:'　税费口径待确认')
 }catch(e){return e.message}
}
const scopes=['待确认','计入','已含','另委托','不涉及'];
function costs(){
 const fields=(r,i,k,val=r[k])=>`<input data-r="${i}" data-k="${k}" aria-label="${E(r.id+k)}" value="${E(val)}">`;
 const choice=(i,k,v,list)=>`<select data-r="${i}" data-k="${k}">${list.map(x=>`<option ${x===v?'selected':''}>${E(x)}</option>`).join('')}</select>`;
 const ids=['ALL',...data.nodes.map(n=>n.id)];
 return (data.maps.some(m=>img(m.img))&&!data.audit?'<article><label class="button main">关联现有报价单<input type="file" id="bind" accept=".xlsx" hidden></label>　导入后按行选择点位，默认全场。已有手工行保留，请留意重复。</article>':'')+auditPanel()+`<article><h2 id="totals">${E(totals())}</h2><small>工作测算 · 按计价数量 × 单价复算。平方填总面积，整项直接填金额。仅“计入”参与合计。原表快照保持不变。</small>
 <div class="line">${field('已确认原单未税时填税率 %','rate',data.rate,'','project')}${btn('＋ 新增费用','add')}</div>
 <div class="strip">${btn('全部','filter','',!filter)+ids.map(id=>btn(id==='ALL'?'全场':id,'filter',id,id===filter)).join('')}</div>
 <div class="scroll"><table><thead><tr>${['来源','点位','项目','范围','单位','计价数量','单价 / 整项','小计','原规格及说明','印件'].map(x=>'<th>'+x+'</th>').join('')}</tr></thead><tbody>
 ${data.rows.map((r,i)=>filter&&r.point!==filter?'':`<tr><td>${E(r.loc||r.id)}</td><td>${choice(i,'point',r.point,ids)}</td><td>${fields(r,i,'name')}</td><td>${choice(i,'scope',r.scope,scopes)}</td><td>${fields(r,i,'unit')}</td><td>${r.fixed?'整项':fields(r,i,'q')}</td><td>${fields(r,i,r.fixed?'amount':'price')}</td><td id="sum${i}">${amount(r)}</td><td style="white-space:pre-wrap;min-width:195px">${E([r.spec,r.material,r.note,r.area?'规格拆算 '+r.area+' ㎡':''].filter(Boolean).join(' · '))}</td><td><input type="checkbox" data-r="${i}" data-k="press" ${r.press?'checked':''}></td></tr>`).join('')}
 </tbody></table></div>${data.cover?'<p>按原表归点后，请检查全场运输、夜班、装拆及水上演出分工。下方仅是询问清单，不计入报价。</p>':''}
 ${(data.questions||[]).map(s=>'<p>· '+E(s)+'</p>').join('')}</article>`
}
function dpi(r){
 const w=Number(r.w),h=Number(r.h),p=r.pixels;
 if(!p||!w||!h||w<=0||h<=0)return '暂缓 · 缺独立稿或成品尺寸';
 const d=Math.min(p[0]*.0254/w,p[1]*.0254/h);
 return Math.floor(d)+' DPI · '+(Math.abs(p[0]/p[1]/(w/h)-1)>.01?'比例不符':!(Number(r.minDpi)>0)?'请填印厂最低 DPI':d<Number(r.minDpi)?'分辨率不足':'请复核刀线、色样、出血与签样')
}
function press(){
 return `<article><h2>印前交接 · 按单件成品检查</h2>${location.protocol==='file:'?'':'<a class="button" href="bleed.html" target="_blank" rel="noopener">印刷 PDF 加出血 ↗</a>'}<p>计价总面积不能代替单件尺寸。这里只核对另选的 PNG / JPG 稿，不将提案截图送印。组合画面需按分片分别交稿。</p>
 <small>选择图片后仅记录文件名与像素尺寸，原件请另存。仍需印厂确认工艺及刀线。</small></article>
 <div class="grid">${data.rows.map((r,i)=>!r.press?'':`<article><b>${E(r.point+' · '+r.name+'　'+(r.loc||r.id))}</b><p>${E(r.spec||'待定规格')}</p>
 <div class="grid pair">${field('单件宽 m','w',r.w,'',i)+field('单件高 m','h',r.h,'',i)+field('印厂最低 DPI','minDpi',r.minDpi,'',i)+field('工艺与签样','process',r.process,'',i)}</div>
 <label class="button">选取独立稿<input type="file" data-proof="${i}" accept="image/png,image/jpeg" hidden></label> ${btn('＋ 拆分印件','piece',i)}
 <div id="dpi${i}" class="tip">${E((r.file||'')+' '+dpi(r))}</div></article>`).join('')}</div>${data.rows.some(r=>r.press)?'':'请在核价表勾选需要制作的印件。'}`
}
function siteView(){
 const n=current(),x=n.result;
 return `<p>仅限项目内部验收使用　·　已留证 ${data.nodes.filter(n=>n.photo).length} / ${data.nodes.length} 处</p>${strip()}
 <article>${navNode()}<h2>${E(n.id+' '+n.name)}</h2><p>${E(n.check)}</p>
 <div class="line"><label class="button main">拍照留证<input type="file" accept="image/*" capture="environment" data-camera hidden></label><label class="button">从相册选择<input type="file" accept="image/*" data-camera hidden></label>${field('应见主体数（可空）','count',n.count)}</div>
 <div class="grid pair">${figure(art(n)||n.site||data.maps[n.zone].img,'原稿参考')+figure(n.photo,n.stamp)}</div>
 ${x?verdictRows(x):'<p class="tip">需要可比的参考图和现场照。场地图无法判定实物，需人工核对。</p>'}
 <small>正面轮廓和颜色只做初筛。文字、尺寸、背面固定和演出设备由负责人实查，原稿图不能充当完工照。</small>
 ${field('现场意见与整改记录','finding',n.finding,'area')+field('负责人结论','status',n.status||'待核',['待核','需整改','复核通过'].map(x=>[x,x]))}</article>`
}
function render(){
 const n=current();$('#print').hidden=!data.maps.some(m=>m.img);$('#title').textContent=data.title;$('#sub').textContent=data.subtitle;$('#meta').textContent='场记　 /　'+data.nodes.length+' 个工作点位　·　'+data.rows.length+' 条清单';
 $('#tabs').innerHTML=['26　方案与点位','27　报价复核','29　印前交接','28　现场核对'].map((t,i)=>btn(t,'tab',i,tab===i)).join('');
 $('#view').innerHTML=[plan,costs,press,siteView][tab]();
 if(tab===0){
 const panel=$('#view .split>article'),box=document.createElement('div');box.innerHTML=`${figure(n.quoteImage,'原报价配图 · '+(n.qref||''))}${linked(n).map(r=>`<small>${E((r.loc||r.id)+' '+r.name+'　'+(r.spec||'')+'　'+amount(r))}</small><br>`).join('')}`;
 panel.querySelector('details').before(box)
 }
}
function go(i){idx=(i+data.nodes.length)%data.nodes.length;zone=current().zone;place=false;render()}
$('#tabs').onclick=$('#view').onclick=e=>{
 const t=e.target,d=t.dataset,v=d.v;
 if(t.matches('.map img')&&place){
 const rect=t.getBoundingClientRect();Object.assign(current(),{x:100*(e.clientX-rect.x)/rect.width,y:100*(e.clientY-rect.y)/rect.height,zone});place=false;changed();render();return
 }
 if(t.matches('img')){$('#zoom img').src=t.src;$('#zoom').showModal();return}
 switch(d.do){
 case 'node':return go(+v);
 case 'prev':return go(idx-1);
 case 'next':return go(idx+1);
 case 'tab':tab=+v;filter='';place=false;break;
 case 'zone':zone=+v;place=false;break;
 case 'pin':if(!img(data.maps[zone].img))return notice('缺少总图');place=!place;break;
 case 'new':{let i=data.nodes.length+1;while(data.nodes.some(n=>n.id===fresh(i,zone).id))i++;data.nodes.push(fresh(i,zone));idx=data.nodes.length-1;place=!!data.maps[zone].img;changed();break}
 case 'cost':filter=current().id;tab=1;break;
 case 'field':tab=3;break;
 case 'filter':filter=v;break;
 case 'piece':{const r=data.rows[v];data.rows.splice(+v+1,0,{...r,id:'P-'+(data.rows.length+1),loc:'',name:r.name+' 分片',scope:'已含',q:'',price:'',w:'',h:'',pixels:null,file:''});changed();break}
 case 'add':data.rows.unshift({id:'X-'+(data.rows.length+1),point:filter||current().id,name:'新增费用',scope:'待确认',q:'',price:'',unit:'项'});changed();break;
 default:return
 }render()
};
$('#zoom button').onclick=()=>$('#zoom').close();
document.onkeydown=e=>{if(!data||![0,3].includes(tab)||$('#zoom').open||e.target.matches('input,select,textarea')||e.altKey||e.ctrlKey)return;if(e.key==='ArrowRight')go(idx+1);if(e.key==='ArrowLeft')go(idx-1)};
$('#view').oninput=e=>{
 const t=e.target,{d,k,r}=t.dataset;if(!k)return;
 const dest=r!=null?data.rows[r]:d==='project'?data:d==='map'?data.maps[zone]:d==='node'?current():data.rows[d];
 dest[k]=t.type==='checkbox'?t.checked:t.value;changed();
 if(k==='ref'){dest.art='';dest.result=null;dest.status='待核';dest.page=data.maps[t.value]?.page||data.maps[zone].page;render()}
 if(k==='count'){dest.status='待核';dest.result=null;$('.verdict')?.remove()}
 if(tab===1){$('#totals').textContent=totals();if(r!=null)$('#sum'+r).textContent=amount(dest)}
 if(tab===2)$('#dpi'+d).textContent=(dest.file||'')+' '+dpi(dest);
 if(k==='name'&&d==='node')$('#view .split>article h2').textContent=dest.id+' '+dest.name;
 if(k==='scope'||k==='point'){render();return}
 if(k==='title'||k==='subtitle')$(k==='title'?'#title':'#sub').textContent=t.value
};
$('#view').onchange=async e=>{
 const t=e.target;if(t.dataset.k==='status'&&t.value==='复核通过'&&(!current().photo||!current().finding?.trim())){current().status='待核';t.value='待核';notice('先拍照并填写负责人的复核意见')}
 const f=t.files?.[0];if(!f)return;
 const n=current(),p=t.dataset.proof,old=data;
 try{
 if(t.id==='bind'){
 const {a}=await inspectFile(f);if(old!==data)return;
 const {rows,...audit}=a;data.audit=audit;data.rows.unshift(...rows);filter='';changed();render();return
 }
 if(t.id==='fix'){
 const {bytes,a}=await inspectFile(f);
 if(!a.hash||a.hash!==old.audit.hash)throw Error('请选择导入时的同一份原件');
 if(confirm('确认合计覆盖全部明细？仅修改合计公式及缓存，保留原件。'))download(fixedSumFile(bytes,a),'合计复核-'+f.name,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
 return
 }
 const url=URL.createObjectURL(f);let im;
 try{im=await bitmap(url)}finally{URL.revokeObjectURL(url)}
 if(old!==data)return;
 if(p!=null){Object.assign(data.rows[p],{file:f.name,pixels:[im.naturalWidth,im.naturalHeight]})}
 else{
 const scale=Math.min(1,1600/Math.max(im.width,im.height)),c=canvasAB(im.width*scale,im.height*scale);c.drawImage(im,0,0,c.canvas.width,c.canvas.height);
 const photo=c.canvas.toDataURL('image/jpeg',.87),ref=art(n)||n.site;
 let result=null;
 if(ref){const qty=Number(n.count);result=compareAB({name:n.name,q:qty,material:''},await features(ref),await features(photo));
 if(!Number.isSafeInteger(qty)||qty<=0)result.parts[2]={kind:'review',text:'尚未确认主体数量，请现场清点'};
 if(n.conflict)result.parts=result.parts.map(()=>({kind:'review',text:'存在版本冲突，请先确认定稿'}))}
 if(old!==data)return;
 Object.assign(n,{photo,stamp:'本机记录 '+new Date().toLocaleString('zh-CN'),result,status:'待核',finding:''})
 }
 changed();render()
 }catch(err){notice(err.message||'读取失败，请换用 JPG 或 PNG')}finally{t.value=''}
};

function deck(name=''){
 const f=NewConcept.facts({route:data,rows:data.rows,title:data.title,design:{name}});
 $('#deck').innerHTML=NewConcept.draw(f).map(p=>'<div class="slide" style="display:grid;place-items:center;padding:0">'+p.svg.replace('<svg ','<svg style="max-width:100%;height:auto" ')+'</div>').join('')
}
$('#print').onclick=()=>{
 if(!data)return;
 const name=prompt('请输入客户确认的活动名称。原稿、图标和原页面文字不会用于本次提案。','');
 if(name===null)return;
 deck(name.slice(0,36));window.print()
};
window.onbeforeprint=()=>{if(data&&!$('#deck').children.length)deck()};
window.onafterprint=()=>$('#deck').replaceChildren();
$('#book').onclick=()=>{
 const rows=[['类别','来源','点位','项目','规格或要求','单位','计价量','单价','范围','测算金额','印前 / 现场意见']];
 for(const r of data.rows)rows.push(['费用',r.loc||r.id,r.point,r.name,[r.spec,r.material,r.note].filter(Boolean).join(' '),r.unit,r.q,r.price,r.scope,amount(r).replaceAll(',',''),r.press?[r.file,r.w,r.h,r.process,dpi(r)].join(' '):'']);
 for(const n of data.nodes){rows.push(['确认','P'+n.page,n.id,n.name,n.ask,'','','','','',n.note]);rows.push(['现场','P'+n.page,n.id,n.name,n.check,'','','',n.status||'待核','',[n.stamp,n.finding].join(' ')])}
 for(const s of [...(data.questions||[]),...(data.audit?.alerts||[]),...(data.audit?.checks||[])])rows.push(['原表复核','','','',s]);
 const cell=v=>{let s=String(v??'');if(/^\s*[=+\-@]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
 download('\ufeff'+rows.map(r=>r.map(cell).join(',')).join('\r\n'),data.title+'-内部工作清单.csv','text/csv;charset=utf-8')
};
if(window.seed){$('#pdfButton').hidden=true;$('#home').removeAttribute('href');loadProject(window.seed);if(data.audit&&!data.cover){tab=1;render()}}

