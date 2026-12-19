'use strict';
const $=s=>document.querySelector(s),{PDFDocument,PDFName,PDFArray}=PDFLib,N=k=>PDFName.of(k),pt=72/25.4,mm=t=>Number((t/pt).toFixed(2));
const output=s=>$('#status').textContent=s,esc=v=>String(v).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const size=r=>mm(r.width)+' × '+mm(r.height)+' mm',same=(x,y)=>Math.abs(x-y)<.02*pt;
const pad=(r,d)=>({x:r.x-d,y:r.y-d,width:r.width+d*2,height:r.height+d*2});
const jobs=[];
const load=bytes=>PDFDocument.load(bytes,{updateMetadata:false});
async function inspectPress(file){
 const bytes=new Uint8Array(await file.arrayBuffer()),doc=await load(bytes),pages=doc.getPages();
 if(!pages.length||pages.length>500)throw Error('请按 500 页以内分册');
 const form=doc.catalog.lookup(N('AcroForm'));
 if(form?.lookup(N('Fields'))?.size()||form?.get(N('SigFlags'))||form?.get(N('XFA'))||doc.catalog.get(N('Perms')))throw Error('含表单或签名，先由制作方提供无签名印刷副本');
 const rows=pages.map((p,i)=>{
  const media=p.getMediaBox(),crop=p.getCropBox(),trim=p.getTrimBox(),bleed=p.getBleedBox(),blank=!p.node.get(N('Contents'));
  if(p.getRotation().angle%360||Number(p.node.get(N('UserUnit'))?.toString()||1)!==1)throw Error('第 '+(i+1)+' 页有旋转或非标准坐标，暂停处理');
  const gaps=(a,b)=>[b.x-a.x,b.y-a.y,a.x+a.width-b.x-b.width,a.y+a.height-b.y-b.height];
  const edges=gaps(bleed,trim),min=Math.min(...edges),max=Math.max(...edges);
  if(Math.min(...gaps(media,bleed))<-.1||min<-.1||mm(max-min)>.06)throw Error('第 '+(i+1)+' 页的出血不对称或框线越界，需人工确认');
  if(!same(crop.width,bleed.width)||!same(crop.height,bleed.height))throw Error('第 '+(i+1)+' 页存在额外版面或印刷标记，请先确认成品框');
  return {trim,bleed,blank,margin:mm(min),page:i+1}
 });
 const reference=rows.find(r=>r.margin>.05);
 if(reference){
  for(const r of rows){
   if(!r.margin&&r.blank&&same(r.bleed.width,reference.bleed.width)&&same(r.bleed.height,reference.bleed.height)){
    r.margin=reference.margin;r.trim=pad(r.bleed,-r.margin*pt);r.aligned=true
   }
   if(!same(r.trim.width,reference.trim.width)||!same(r.trim.height,reference.trim.height)||Math.abs(r.margin-reference.margin)>.03)throw Error('出血或尺寸混排，需按规格拆分后再做')
  }
 }
 if(rows.some(r=>size(r.trim)!==size(rows[0].trim)))throw Error('检测到不同成品尺寸，请分开确认');
 const seen=new Set(),rgb=new Set();
 function walk(res,page){
  const objs=res?.lookup(N('XObject'));if(!objs||seen.has(objs))return;
  seen.add(objs);
  for(const key of objs.keys()){
   const dict=objs.lookup(key)?.dict;if(!dict)continue;
   if(String(dict.get(N('Subtype')))==='/Form')walk(dict.lookup(N('Resources')),page);
   let cs=dict.lookup(N('ColorSpace'));
   if(cs instanceof PDFArray&&String(cs.get(0))==='/Indexed')cs=cs.lookup(1);
   if(String(cs)==='/DeviceRGB'||String(cs)==='/CalRGB'||cs instanceof PDFArray&&String(cs.get(0))==='/ICCBased'&&String(cs.lookup(1)?.dict?.get(N('N')))==='3')rgb.add(page)
  }
 }
 pages.forEach((p,i)=>walk(p.node.Resources(),i+1));
 return {name:file.name,bytes,rows,crop:0,at:0,kept:!!reference,rgb:[...rgb],samples:{}}
}
const fmt=v=>Number(v.toFixed(6)),cmd=(...args)=>args.map(x=>typeof x==='number'?fmt(x):x).join(' ')+'\n';
function clip(rect){return cmd(rect.x,rect.y,rect.width,rect.height,'re W n')}
function marks(trim,bleed){
 let out='q 0 0 0 1 K 0.25 w 0 J\n';
 for(const i of [0,1])for(const j of [0,1]){
  const x=trim.x+i*trim.width,y=trim.y+j*trim.height,X=bleed.x+i*bleed.width,Y=bleed.y+j*bleed.height,s=i?1:-1,t=j?1:-1;
  out+=cmd(X+s*pt,y,'m',X+s*6*pt,y,'l S',x,Y+t*pt,'m',x,Y+t*6*pt,'l S')
 }
 return out+'Q\n'
}
// Only the outside tiles are transformed. Preserve the original page streams for the centre.
async function edges(doc,p,trim,m){
 const ctx=doc.context,e=await doc.embedPage(p,{left:trim.x,bottom:trim.y,right:trim.x+trim.width,top:trim.y+trim.height},[1,0,0,1,0,0]);
 await e.embed();
 const resources=p.node.Resources().clone(),objects=(resources.lookup(N('XObject'))||ctx.obj({})).clone();
 const tag=objects.uniqueKey('BleedEdge');objects.set(tag,e.ref);resources.set(N('XObject'),objects);
 p.node.set(N('Resources'),resources);
 const span=.45*pt,guard=.12*pt;
 function axis(x,w,k){
  if(!k)return [x,w,1,0];
  const bound=k===1?x+w:x;
  return [k===1?bound:x-m,m,-m/span,bound+(m/span)*(bound-k*guard)]
 }
 let out='';
 for(const i of [-1,0,1])for(const j of [-1,0,1]){
  if(!i&&!j)continue;
  const [x,w,a,dx]=axis(trim.x,trim.width,i),[y,h,b,dy]=axis(trim.y,trim.height,j);
  // Underlap the unscaled centre by 0.15 mm so antialiasing cannot leave a white seam.
  const overlap=.15*pt;
  out+='q\n'+clip({x:x-(i>=0?overlap:0),y:y-(j>=0?overlap:0),width:w+(i?1:2)*overlap,height:h+(j?1:2)*overlap})+cmd(a,0,0,b,dx,dy,'cm',tag.toString(),'Do Q')
 }
 return out
}
function settings(job){
 const q=Number($('#mm').value);
 if(!job.kept&&(!Number.isFinite(q)||q<1||q>10))throw Error('请填写 1–10 mm 出血');
 if(!Number.isFinite(job.crop)||job.crop<0||job.crop*2>=mm(job.rows[0].trim.height)-2)throw Error('上下裁白量超出范围');
 return {border:job.kept?job.rows[0].margin:q,mark:$('#marks').checked,crop:job.kept?0:job.crop,cover:!job.kept&&!!job.cover}
}
function frames(row,opt){
 const c=opt.crop*pt,trim={...row.trim,y:row.trim.y+c,height:row.trim.height-2*c};
 const bleed=row.margin?row.bleed:pad(trim,opt.border*pt);
 return {trim,bleed,media:opt.mark?pad(bleed,8*pt):bleed}
}
async function pressOutput(job,opt=settings(job)){
 const doc=await load(job.bytes),ctx=doc.context,pages=doc.getPages();
 const stream=s=>ctx.register(ctx.flateStream(s));
 for(let i=0;i<pages.length;i++){
  const p=pages[i],row=job.rows[i],{trim,bleed,media}=frames(row,opt);
  if(!row.margin||opt.mark){
   const refs=p.node.get(N('Contents')),list=refs instanceof PDFArray?refs.asArray():refs?[refs]:[];
   const added=row.margin||row.blank?'':await edges(doc,p,trim,opt.border*pt);
   const stencil=added+'q\n'+clip(row.margin?bleed:opt.cover?pad(trim,-.085*pt):trim);
   p.node.set(N('Contents'),ctx.obj([stream(stencil),...list,stream('\nQ\n'+(opt.mark?marks(trim,bleed):''))]))
  }
  for(const [key,r] of [['MediaBox',media],['CropBox',media],['TrimBox',trim],['BleedBox',bleed]]){
   p.node.set(N(key),ctx.obj([r.x,r.y,r.x+r.width,r.y+r.height]))
  }
 }
 const bytes=await doc.save({useObjectStreams:false,addDefaultPage:false,updateFieldAppearances:false});
 const check=await load(bytes);
 if(check.getPageCount()!==job.rows.length)throw Error('回读页数不符');
 for(const [i,p] of check.getPages().entries()){
  const f=frames(job.rows[i],opt);
  if(size(p.getTrimBox())!==size(f.trim)||size(p.getBleedBox())!==size(f.bleed))throw Error('回读尺寸不符')
 }
 return bytes
}
let pdfjs,worker;
function sampleImages(list){
 const op=pdfjs.OPS,stack=[];let matrix=[1,0,0,1,0,0],low=Infinity;
 for(const [i,f] of list.fnArray.entries()){
  const args=list.argsArray[i];
  if(f===op.save||f===op.paintFormXObjectBegin)stack.push(matrix);
  if(f===op.restore||f===op.paintFormXObjectEnd)matrix=stack.pop()||matrix;
  if(f===op.transform||f===op.paintFormXObjectBegin&&args[0])matrix=pdfjs.Util.transform(matrix,f===op.transform?args:args[0]);
  if(f!==op.paintImageXObject&&f!==op.paintInlineImageXObject)continue;
  const [a,b,c,d]=matrix,w=args[1]??args[0]?.width,h=args[2]??args[0]?.height;
  if(w&&h)low=Math.min(low,72*w/Math.hypot(a,b),72*h/Math.hypot(c,d))
 }
 return Number.isFinite(low)?Math.round(low):null
}
function risks(job){
 const out=[];
 if(job.rgb.length)out.push('检测到 RGB 图像资源（如第 '+job.rgb[0]+' 页），未转色，请按印厂色彩要求签样');
 const measured=Object.entries(job.samples).filter(([,v])=>v.ppi).sort((a,b)=>a[1].ppi-b[1].ppi);
 if(measured.length){
  const [page,v]=measured[0],low=measured.filter(([,s])=>s.ppi<150);
  out.push('可读图像最低约 '+v.ppi+' PPI（第 '+page+' 页）'+(v.ppi<300?'，低于 300 PPI 参考值，请核印厂要求':''));
  if(low.length)out.push('低于 150 PPI 共 '+low.length+' 页，请优先检查第 '+low.slice(0,6).map(([n])=>n).join('、')+' 页，确认图片用途及清晰度')
 }
 for(const [page,v] of Object.entries(job.samples)){
  if(!job.kept&&v.t>1&&v.b>1)out.push('第 '+page+' 页上下白边约 '+v.t+' / '+v.b+' mm')
 }
 return out.join('。')+'（已查 '+Object.keys(job.samples).length+' / '+job.rows.length+' 页常规位图，白边限预览页。未转色或更改分辨率）'
}
async function preview(job,el){
 if(!pdfjs){pdfjs=await import('./vendor/pdf.min.mjs');pdfjs.GlobalWorkerOptions.workerSrc=new URL('vendor/pdf.worker.min.mjs',location.href).href}
 if(!worker){worker=new pdfjs.PDFWorker();await worker.promise}
 const pdf=await pdfjs.getDocument({worker,data:job.bytes.slice(),isEvalSupported:false,useSystemFonts:true}).promise;
 const index=job.at;
 try{
 const p=await pdf.getPage(job.at+1),orig=p.getViewport({scale:1}),scale=1350/Math.max(orig.width,orig.height),v=p.getViewport({scale});
 const canvas=el.querySelector('canvas'),g=canvas.getContext('2d',{willReadFrequently:true});
 canvas.width=v.width;canvas.height=v.height;await p.render({canvasContext:g,viewport:v}).promise;
 const w=canvas.width,h=canvas.height,data=g.getImageData(0,0,w,h).data;
 function white(top){
  for(let j=0;j<h/3;j++)for(let i=0;i<w;i++){const k=4*((top?j:h-1-j)*w+i);if(Math.min(data[k],data[k+1],data[k+2])<230)return Math.round(mm((j+.5)/scale)*2)/2}
  return null
 }
 const t=white(true),b=white(false),near=job.kept?job.rows[0].margin:job.crop;
 job.samples[index+1]={t,b,ppi:sampleImages(await p.getOperatorList())};
 if(!job.scanned){
  for(let n=1;n<=pdf.numPages;n++){
   if(job.samples[n])continue;
   output(job.name+' · 检查图像分辨率 '+n+' / '+pdf.numPages);
   const page=await pdf.getPage(n);
   job.samples[n]={ppi:sampleImages(await page.getOperatorList())};page.cleanup()
  }
  job.scanned=true
 }
 el.querySelector('.risk').textContent=risks(job);
 if(near){g.strokeStyle='#ff4336';g.lineWidth=2;g.setLineDash([8,5]);const a=(job.kept?near:0)*pt*scale,y=near*pt*scale;g.strokeRect(a,y,w-2*a,h-2*y)}
 el.querySelector('.edge').textContent='第 '+(job.at+1)+' 页　'+(near?'红虚线为成品边，预览标记不会输出。':'')+(!job.kept&&t>1&&b>1?'检测到上下白边约 '+t+' / '+b+' mm，是否裁白按成品规格决定。':'')
 }finally{await pdf.destroy()}
}
function nameFor(job,opt){
 const r=frames(job.rows[0],opt).trim;
 return job.name.replace(/\.pdf$/i,'').replace(/[\\/:*?"<>|]/g,'_')+'_'+mm(r.width)+'x'+mm(r.height)+'mm_出血'+opt.border+'mm'+(opt.mark?'_裁切线':'')+'.pdf'
}
function describe(job){
 const opt=settings(job),f=frames(job.rows[0],opt);
 const aligned=job.rows.filter(r=>r.aligned).map(r=>r.page);
 return '成品 '+size(f.trim)+'　出血后 '+size(f.bleed)+'　外页 '+size(f.media)+'　'+(job.kept?'原有 '+opt.border+' mm 不叠加':'每边新增 '+opt.border+' mm')+(opt.cover?'。边缘覆盖 0.085 mm。':'')+(aligned.length?'。第 '+aligned.join('、')+' 页无内容，沿用同册框线。':'')
}
function savePress(data,name){
 const a=document.createElement('a');a.download=name;a.href=URL.createObjectURL(new Blob([data],{type:name.endsWith('.pdf')?'application/pdf':'application/zip'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
function refreshPress(){
 for(const [i,job] of jobs.entries()){
  const el=$('#print'+i);
  try{el.querySelector('p').textContent=describe(job)}catch(e){el.querySelector('p').textContent=e.message}
 }
}
async function runPress(list,batch){
 const files={},report=[];
 document.querySelectorAll('button,input').forEach(b=>b.disabled=true);
 try{
 for(const [i,job] of list.entries()){
  const opt=settings(job),name=nameFor(job,opt);
  output('正在生成并回读 '+(i+1)+' / '+list.length+'　'+job.name);
  const data=await pressOutput(job,opt);
  if(batch){files[(i+1)+'_'+name]=data;report.push(name+'　'+job.rows.length+' 页　'+describe(job)+'\r\n'+risks(job))}
  else savePress(data,name)
 }
 if(batch){files['检查记录.txt']=fflate.strToU8('\ufeff'+report.join('\r\n'));savePress(fflate.zipSync(files,{level:0}),'印刷出血'+($('#marks').checked?'_裁切线':'_净出血')+'.zip')}
 output('已核对输出页数和页面框，请在下载目录查看。')
 }catch(e){output('暂停导出 · '+e.message)}
 finally{document.querySelectorAll('button,input').forEach(b=>b.disabled=false)}
}
function rememberBatch(){
 if(!jobs.length)return;
 FieldDesk.schedule(jobs,()=>({
  meta:{kind:'press',title:jobs[0].name+(jobs.length>1?' 等 '+jobs.length+' 份':''),file:jobs.map(j=>j.name).join(' '),detail:'印刷出血 · '+jobs.reduce((s,j)=>s+j.rows.length,0)+' 页 · '+($('#marks').checked?'带裁切线':'净出血')},
  value:{mm:$('#mm').value,marks:$('#marks').checked,files:jobs.map(({name,bytes,crop,cover})=>({name,bytes,crop,cover}))}
 }))
}
async function importBatch(files,saved=null){
 const errors=[];
 $('#source').disabled=true;$('#all').hidden=true;
 for(const [index,f] of files.entries()){
  try{
   output('检查 '+f.name);
   const job=await inspectPress(f),i=jobs.length;
   if(saved){job.crop=saved[index].crop;job.cover=saved[index].cover}
   const el=document.createElement('article');el.id='print'+i;
   el.innerHTML=`<div class="row"><h2>${esc(job.name)}</h2><small>${job.rows.length} 页 · 原始外页 ${size(job.rows[0].bleed)}</small></div>
   <div class="paper"><canvas class="preview"></canvas><div class="row"><button data-dir="-1">上一页</button><small class="edge"></small><button data-dir="1">下一页</button></div></div>
   <div class="row">${job.kept?'<strong>保留原稿出血</strong>':'<label class="field">上下各裁白 mm（全稿，默认保留）<input type="number" value="0" min="0" step=".5"></label>'}<p class="soft"></p><button class="primary">下载 PDF</button></div>`;
   if(!job.kept){
    el.insertAdjacentHTML('beforeend','<label class="check"><input type="checkbox" class="cover">原稿边缘有细框时，用延展底色覆盖成品边内 0.085 mm（全稿，贴边有文字时勿选）</label>');
    el.querySelector('input').value=job.crop;
    el.querySelector('.cover').checked=!!job.cover;
    el.querySelector('.cover').onchange=ev=>{job.cover=ev.target.checked;refreshPress();rememberBatch()}
   }
   el.insertAdjacentHTML('beforeend','<div class="risk warn" style="color:#9e301b"></div>');
   $('#list').append(el);jobs.push(job);refreshPress();
   el.querySelectorAll('[data-dir]').forEach(b=>b.onclick=()=>{job.at=(job.at+Number(b.dataset.dir)+job.rows.length)%job.rows.length;show()});
   const show=()=>preview(job,el).catch(err=>el.querySelector('.edge').textContent='预览失败 · '+err.message);
   if(!job.kept)el.querySelector('input').onchange=ev=>{job.crop=Number(ev.target.value);refreshPress();show();rememberBatch()};
   el.querySelector('.primary').onclick=()=>runPress([job],false);
   el.querySelectorAll('input,button').forEach(b=>b.disabled=true);
   await show();
   if(!job.kept&&job.rows.length===2){job.at=1;await show();job.at=0;await show()}
   el.querySelectorAll('input,button').forEach(b=>b.disabled=false);
  }catch(err){errors.push(f.name+' · '+err.message)}
 }
 $('#source').disabled=false;$('#all').hidden=jobs.length<2;$('#source').value='';output(errors.join('　'));
 if(!saved)rememberBatch()
};
$('#source').onchange=e=>importBatch(Array.from(e.target.files));
$('#all').onclick=()=>runPress(jobs,true);
$('#mm').oninput=$('#marks').onchange=()=>{refreshPress();rememberBatch()};
async function startPress(){
 if(FieldDesk.resuming){
  try{
   const record=await FieldDesk.payload(FieldDesk.resuming);
   $('#mm').value=record.mm;$('#marks').checked=record.marks;
   FieldDesk.bind(jobs,FieldDesk.resuming);
   await importBatch(record.files.map(f=>new File([f.bytes],f.name,{type:'application/pdf'})),record.files)
  }catch{output('无法读取这份历史，请重新选择原始 PDF。');$('#source').disabled=false}
 }else{$('#source').disabled=false;output('')}
}
startPress();

