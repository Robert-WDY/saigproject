"use strict";
// Preview comparisons run in this browser. Evidence is committed only via the versioned field endpoint.
function canvasAB(w,h){
 const c=document.createElement('canvas');c.width=w;c.height=h;return c.getContext('2d',{willReadFrequently:true})
}
async function bitmap(src){const im=new Image();im.src=src;await im.decode();return im}
function fieldUploadButton(p,t){
 if(t.status==='approved')return '';
 return btn('上传照片','fieldPhoto','','small text','data-code="'+p.id+'"')
}
function fieldRef(p){
 return p.ref||p.art&&(p.art.source||!priceRow(liveJob(),p,true)?.supply)?url('ref',{code:p.id,v:S.version}):''
}
async function scaledShot(file){
 if(!file?.size||file.size>52428800)throw Error('请选择 50 MB 内的图片');
 const u=URL.createObjectURL(file);let img;
 try{img=await bitmap(u)}catch{throw Error('图片无法读取，建议使用 JPG、PNG 或 WebP')}finally{URL.revokeObjectURL(u)}
 const k=Math.min(1,1800/Math.max(img.width,img.height)),c=canvasAB(Math.round(img.width*k)||1,Math.round(img.height*k)||1);
 c.fillStyle='white';c.fillRect(0,0,c.canvas.width,c.canvas.height);c.drawImage(img,0,0,c.canvas.width,c.canvas.height);
 return c.canvas.toDataURL('image/jpeg',.9)
}
async function fieldCheck(p,ref,src,qty){
 const b=await features(src);
 if(!ref)return {reason:'未设置参考图，以下仅为照片观察，不能自动判定一致',parts:cameraLabels.map((title,i)=>({title,kind:'review',text:[b.texture<1.1?'疑似空白，请重拍':'请对照位置和尺寸确认','照片以'+b.toneName+'为主，待对色','按施工清单清点','请现场检查固定、配件及背面'][i]}))};
 const a=await features(ref);
 return compareAB({name:p.name,material:p.note||'',q:qty},a,b)
}
function comparison(result){
 return '<b>'+esc(result.reason)+'</b>'+result.parts.map(x=>'<div class="'+x.kind+'"><b>'+esc(x.title)+'</b><span>'+({pass:'相近',review:'待核',fail:'异常'})[x.kind]+' · '+esc(x.text)+'</span></div>').join('')
}
async function reviewVision(p,t,ref){
 const el=$('#reviewVision');
 try{el.innerHTML=comparison(await fieldCheck(p,ref?fieldRef(p):'',crewQuery(p.id,t.photo),p.qty||1))}
 catch{el.textContent='图片未能载入，请打开原图人工复核。'}
}
function boardSample(n,red=false){
 const c=canvasAB(720,405);c.fillStyle='#dddcd5';c.fillRect(0,0,720,405);
 for(let i=0;i<n;i++){
  const unit=Math.min(160,680/n);
  c.save();c.translate(360+(i-n/2)*unit,0);c.scale(unit/160,1);
  const x=16;
  c.fillStyle=red?'#b02019':'#164991';c.fillRect(x,55,128,255);
  c.fillStyle=red?'#fbb02c':'#7dcff8';c.fillRect(x,125,128,40);
  c.fillStyle='#fff';c.font='bold 21px sans-serif';c.fillText('展板 '+(i+1),x+22,106);
  c.fillStyle='#282827';c.fillRect(x-4,316,136,11);c.restore()
 }
 return c.canvas.toDataURL('image/jpeg',.94)
}
let fieldTrialState;
function openFieldPhoto(code,trial=''){
 const j=liveJob(),p=j.points.find(r=>r.id===code)||j.points[0];if(!p)throw Error('请先添加点位');
 const t=S.tasks[p.id]||{},canSubmit=S.version&&!j.schedule?.archive&&t.status!=='approved'&&!trial;
 const st=fieldTrialState={p,rev:S.rev,id:S.id,v:S.version,seq:t.seq||0,trial,src:'',n:0};
 const msg=trial?'模拟图不写入项目。可改数量或换图重新检测。':canSubmit?'仅限项目内部验收使用。提交将留在项目执行版 V'+S.version+'，请使用已授权的照片。':t.status==='approved'?'此点已通过，重新提交须先退回整改。':j.schedule?.archive?'历史资料仅供演练。':'草稿仅在浏览器预检，确认开工后才可提交到施工记录。';
 modal(trial?'现场比对演练':'上传现场照片',`<div class="photoLab">
 <small>${msg}</small>
 ${trial?'':select('施工点位','labPoint',p.id,Object.fromEntries(j.points.map(r=>[r.id,r.id+' · '+r.name])))}
 <div class="actions">${[['red','红金错版'],['two','四块只装两块'],['blank','空墙'],['ok','完整对照']].map(([k,s])=>btn(s,'fieldTrial','','small '+(k===trial?'primary':''),'data-kind="'+k+'"')).join('')}${trial?btn('返回项目','fieldPhoto','','small','data-code="'+p.id+'"'):''}</div>
 <div class="formgrid"><div><b>${trial?'演练参考图':'本版参考图'}</b><div id="labRef"></div></div>
 <div><b>现场照片</b><div id="labShot"></div><label class="btn small wide">选择现场照片<input id="labInput" type="file" accept="image/*" aria-label="选择现场照片" hidden></label></div></div>
 ${trial?field('预期展板数','labQty',4,'min="1" max="12" step="1" required','number'):''}
 <div id="labResult" class="diagnostic" role="status"></div>
 <small>正面照片按轮廓、色调和独立区域初筛。文字、朝向、实测尺寸、隐蔽结构和固定情况仍需现场核实。</small></div>`,
 btn('关闭','close')+(canSubmit?btn('提交到执行版','commitPhoto','upload','primary','disabled'):'')+(trial?'':btn('重新检测','rerunPhoto','','small')),'mid');
 const ref=trial?boardSample(4):fieldRef(p);st.ref=ref;
 $('#labRef').innerHTML=ref?'<img alt="比对参考" src="'+esc(ref)+'">':'<p>未附定稿，按点位清单人工核实</p>';
 if(trial){
  st.src=boardSample(trial==='two'?2:trial==='blank'?0:4,trial==='red');
  $('[name=labQty]').oninput=()=>refreshPhoto(st);
  refreshPhoto(st)
 }else $('[name=labPoint]').onchange=e=>openFieldPhoto(e.target.value);
 $('#labInput').onchange=async e=>{
  const f=e.target.files[0];if(!f)return;
  const seq=++st.n;st.src='';$('#labShot').innerHTML='';$('#labResult').textContent='读取中…';
  const submit=$('[data-action=commitPhoto]');if(submit)submit.disabled=true;
  try{
   const pic=await scaledShot(f);
   if(seq!==st.n||st!==fieldTrialState||!$('#labShot'))return;
   st.src=pic;await refreshPhoto(st)
  }catch(err){if(st===fieldTrialState&&$('#labResult'))$('#labResult').textContent=err.message}
  finally{e.target.value=''}
 }
}
async function refreshPhoto(st){
 if(!st.src)return;
 const n=++st.n,el=$('#labResult'),submit=$('[data-action=commitPhoto]');
 if(submit)submit.disabled=true;
 $('#labShot').innerHTML='<img alt="现场照片预览" src="'+st.src+'">';
 el.textContent='正在检测…';
 if(st.trial&&!$('[name=labQty]').checkValidity()){el.textContent='请输入 1 到 12 的整数';return}
 try{
  if(st.trial){
   st.ref=boardSample(+$('[name=labQty]').value);
   $('#labRef img').src=st.ref
  }
  const res=await fieldCheck(st.trial?{name:'演练展板'}:st.p,st.ref,st.src,st.trial?+$('[name=labQty]').value:st.p.qty||1);
  if(st.n!==n)return;
  el.innerHTML=comparison(res)
 }catch{el.textContent='无法完成比对，提交后请人工复核原图。'}
 if(submit&&st.n===n)submit.disabled=false
}
Object.assign(actions,{
 fieldPhoto:d=>openFieldPhoto(d.code),fieldTrial:d=>openFieldPhoto(fieldTrialState?.p.id,d.kind||'red'),
 rerunPhoto:()=>refreshPhoto(fieldTrialState),
 commitPhoto:async()=>{
  const st=fieldTrialState;
  if(!st.src||st.trial||!st.v||st.id!==S.id||st.rev!==S.rev)throw Error('请重新选择执行版和照片');
  const code=st.p.id;
  await post('fieldPhoto',{code,seq:st.seq,v:st.v,image:st.src.split(',')[1]});
  if(S.id!==st.id)return;
  await updated('已提交，待负责人复核');await reviewDialog(code)
 }
});
$('#modal').addEventListener('close',()=>{if(!$('#modal').open)fieldTrialState=null});
actions.dpiLab=()=>{
 const items=printList();
 modal('印前试算 · 不修改生产稿',`<div class="stack">
 ${select('套用本项目成品尺寸','dpiItem','custom',{custom:'手举牌测试 · 400 × 300 mm',...Object.fromEntries(items.map(p=>[p.id,p.id+' · '+p.name]))})}
 <div class="actions">${btn('低清图','fillDpi','','small','data-scale="1"')+btn('高清图','fillDpi','','small','data-scale="6"')}</div>
 <form id="dpiTest" class="formgrid">${[['成品宽 mm','w',400],['成品高 mm','h',300],['像素宽','x',400],['像素高','y',300],['最低 DPI','d',150]].map(([k,n,v])=>field(k,n,v,'required min="1" max="100000"','number')).join('')}</form>
 <label>换图片读取像素<input id="dpiPicture" type="file" accept="image/*"></label>
 <div id="dpiAnswer" role="status"></div><small>仅试算成品比例和有效分辨率。请在生产前检查出血、色彩和安全区。</small></div>`,btn('完成','close'),'mid');
 const f=$('#dpiTest');f.oninput=()=>{
  if(!f.checkValidity()){$('#dpiAnswer').textContent='请输入有效正整数';return}
  const [w,h,x,y,d]=Array.from(new FormData(f).values(),Number),dpi=Math.min(x*25.4/w,y*25.4/h);
  const issue=Math.abs(x*h/y/w-1)>.005?'画面比例不符':dpi<d?'低于要求，请换高清图':'尺寸与分辨率通过';
  $('#dpiAnswer').innerHTML=box(dpi.toFixed(2)+' DPI · '+issue,issue.startsWith('尺寸')?'good':'warn')
 };
 $('[name=dpiItem]').onchange=e=>{
  const a=items.find(p=>p.id===e.target.value)?.art;
  f.elements.w.value=a?.w||400;f.elements.h.value=a?.h||300;f.oninput()
 };
 $('#dpiPicture').onchange=async e=>{
  if(!e.target.files[0])return;const src=URL.createObjectURL(e.target.files[0]);
  try{const im=await bitmap(src);if(!f.isConnected)return;f.elements.x.value=im.width;f.elements.y.value=im.height;f.oninput()}catch{fail(Error('图片无法解码'))}finally{URL.revokeObjectURL(src)}
 };
 f.oninput()
};
actions.fillDpi=d=>{
 const f=$('#dpiTest');f.elements.x.value=Math.round(+f.elements.w.value*d.scale);f.elements.y.value=Math.round(+f.elements.h.value*d.scale);$('#dpiPicture').value='';f.oninput()
};
