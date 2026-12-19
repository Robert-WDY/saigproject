'use strict';
// Only the room code, dimensions, quantity and coarse colour/count features leave the manager's screen.
// A URL fragment is consumed on the phone; it is never uploaded as an HTTP parameter.
const paletteAB=['中性','蓝','红','金橙','绿','紫'];
function parseAssignment(hash){
 if(!/^#[AB]\/28\/phone~/.test(hash))return null;
 try{
  const raw=hash.split('~')[1];
  if(raw.length>900)throw Error();
  const [code,...specs]=JSON.parse(atob(raw.replaceAll('-','+').replaceAll('_','/')));
  const custom=specs.length===2&&typeof specs[1]==='string'?decodeURIComponent(specs.pop()):'';
  if(custom.length>40||!/^[a-f0-9]{24}$/.test(code)||specs.length!==(custom?1:hash[1]==='A'?6:3))throw Error();
  for(const s of specs)if(!Array.isArray(s)||s.length!==9||s.some(v=>!Number.isInteger(v)||v<0||v>30000)||s[2]<1||s[2]>500||s[3]>=paletteAB.length||s[4]>1000||s[5]>50||s[6]>50||s[7]>1||s[8]>1)throw Error();
  return {code,specs,custom}
 }catch{return {invalid:true}}
}
const taskMobile=parseAssignment(location.hash);
const assignmentKey=()=>storeKey(site)+'.handoff'+fieldSuffix();
const crewKey=()=>storeKey(site)+'.crew.'+taskMobile.code;
function taskSignature(){return JSON.stringify(pointList().map(refKey))}
function activeTask(){
 const x=JSON.parse(localStorage.getItem(assignmentKey())||'null');
 return x&&x.signature===taskSignature()?x:null
}
function qrImage(url){
 const code=qrcode(0,'M');code.addData(url,'Byte');code.make();
 const n=code.getModuleCount(),s=8,p=canvasAB(s*(n+8),s*(n+8));
 p.fillStyle='#fff';p.fillRect(0,0,p.canvas.width,p.canvas.height);p.fillStyle='#102422';
 for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(code.isDark(i,j))p.fillRect((j+4)*s,(i+4)*s,s,s);
 return p.canvas.toDataURL('image/png')
}
async function openCode(onlyLink=false){
 if(!singleName()&&layoutAB().blocked.length)throw Error('点位有冲突，请先在布置页处理。');
 if(files.inputs||files.rates)throw Error('有未保存改动，请先保存或检查参数。');
 const s=site,signature=taskSignature(),current=activeTask();
 const code=current?.code||Array.from(crypto.getRandomValues(new Uint8Array(12)),c=>c.toString(16).padStart(2,'0')).join('');
 const params=[code];
 for(const r of pointList()){
  const a=await features(await renderRef(r)),base=a.withWhite.length===r.q?a.withWhite:a.solid;
  params.push([Math.round(r.w*1000),Math.round(r.h*1000),r.q,paletteAB.indexOf(a.primary),Math.round(a.color*1000),
   a.solid.length,a.withWhite.length,+base.every(t=>t.feet),+(a.toneName==='红金')])
 }
 if(step!==(onlyLink===true?26:28)||site!==s||signature!==taskSignature())throw Error('项目已更新，请重新生成');
 if(singleName())params.push(encodeURIComponent(singleName()));
 const fragment='#'+site+'/28/phone~'+btoa(JSON.stringify(params)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
 if(onlyLink==='live')return fragment;
 const url='https://projects.wuduoyi.cn/t05/review/studio.html'+fragment;
 const png=qrImage(url);
 localStorage.setItem(assignmentKey(),JSON.stringify({signature,code}));
 if(onlyLink===true)return url;
 popup('手机任务码　/　'+code.slice(-6).toUpperCase(),`<div class="taskQR"><img id="assignmentQR" alt="当前点位任务码" src="${png}"><div><h3>${E(singleName()||cfg.title)} · ${pointList().length} 个点位</h3>
 <p>仅限项目内部验收使用。扫码打开免登录点位页。手机端可见编号、尺寸、数量，按颜色和区域特征初筛。独立点位码含点位名称，不含报价、原稿或照片。</p>
 <p>手机打卡后点“导出手机记录”，用内部渠道交回。在此设备点“接收手机记录”，用当前定稿重新比对。换图或调整点位后须重新出码。</p>
 <a id="openCrewTask" href="${url}" target="_blank" rel="noopener noreferrer">预览手机页 ↗</a>
 <div class="ops op">${btn('保存任务码','qrSave','main')+btn('复制链接','qrCopy')+btn('停止接收此码','qrStop','sm')}</div>
 <small>停止接收只影响本机导入。已下载的照片和任务码需各自清理。</small></div></div>`)
}
function crewData(){return JSON.parse(localStorage.getItem(crewKey())||'{}')}
function assignmentRows(){
 return pointList().map((r,i)=>{
  const [w,h,q,t,color,solid,mixed,feet,red]=taskMobile.specs[i],primary=paletteAB[t];
  return {id:r.id,special:r.special,name:r.name,where:r.where,material:r.material,w:w/1000,h:h/1000,q,features:{compact:true,primary,color:color/1000,toneName:red?'红金':primary+'色',solid:Array(solid).fill({feet}),withWhite:Array(mixed).fill({feet})}}
 })
}
let activeCrewPhoto;
function taskPage(){
 document.body.classList.add('crew');
 if(taskMobile.invalid){$('#content').innerHTML='<p>任务码信息不完整，请重新扫描。</p>';return}
 const shots=crewData(),list=assignmentRows(),focus=location.hash.split('~')[2];
 list.sort((a,b)=>Number(b.id===focus)-Number(a.id===focus));
 $('#content').innerHTML=`<div class="stack mobileCrew"><h2>任务 ${taskMobile.code.slice(-6).toUpperCase()}　·　${taskMobile.custom?'独立点位':'场地 '+site}</h2>
 <p>仅限项目内部验收使用 · 拍全画面和底托。${dropKey?'提交即发送至项目负责人。本站临时中转，最长 8 小时。':'手机只做初筛，须导出后交负责人接收。'}</p>
 ${list.map(r=>{const x=shots[r.id];return '<section class="card">'+captureAB(r,x,true)+'<small>'+spec(r)+' × '+r.q+'　'+(x?E(x.stamp):'未提交')+'</small>'+(x?'<p>'+E(x.reason)+'</p>'+(x.pending&&dropKey?btn('重发这张照片','retryCrew','main','data-id="'+r.id+'"'):''):'')+'</section>'}).join('')}
 <div class="ops">${btn('导出手机记录','qrDeliver','main')+btn('清空手机记录','qrClear')}</div></div>`;
 for(const el of document.querySelectorAll('[data-pid],[data-album]'))el.onchange=async()=>{
  if(!el.files.length)return;
  try{
   const r=list.find(p=>p.id===(el.dataset.pid||el.dataset.album)),url=await cameraThumbnail(el.files[0]);
   activeCrewPhoto={r,url};popup(r.id+' · '+r.name,'<img style="width:100%;max-height:45vh;object-fit:contain" src="'+url+'"><p>仅限项目内部验收使用。重拍将替换本机原记录。</p>'+btn('提交打卡','qrSubmit','main shoot'))
  }catch(e){toast(e.message)}finally{el.value=''}
 }
}
async function cameraThumbnail(file){
 if(!file.size||file.size>50*1024*1024)throw Error('请选择 50 MB 内的照片。');
 const raw=URL.createObjectURL(file);let img;
 try{img=await bitmap(raw)}catch{throw Error('无法解码，建议换用 JPG、PNG 或 WebP。')}finally{URL.revokeObjectURL(raw)}
 const k=Math.min(1,960/Math.max(img.width,img.height));
 const p=canvasAB(Math.max(1,Math.round(img.width*k)),Math.max(1,Math.round(img.height*k)));
 p.drawImage(img,0,0,p.canvas.width,p.canvas.height);
 return p.canvas.toDataURL('image/jpeg',.86)
}
async function deliverCrew(spot){
 const shot=crewData()[spot];
 if(!dropKey||!shot?.pending)return;
 try{
  const ack=await inboxRequest('send',dropKey,{spot,url:shot.url,submission:shot.pending});
  if(!ack.received)throw Error('服务暂时不可用');
  shot.reason=ack.superseded?'已送达，点位已有后续提交':'已发送至负责人 · '+shot.summary
 }catch(e){
  shot.reason='未确认送达 · 照片保存在本机，可重发或导出记录。'+(e.name==='TimeoutError'||e.name==='TypeError'?'请检查网络。':e.message);
  shot.retry=true
 }
 const all=crewData();
 if(all[spot]?.pending!==shot.pending)return;
 if(!shot.retry)delete shot.pending;
 delete shot.retry;
 all[spot]=shot;localStorage.setItem(crewKey(),JSON.stringify(all))
}
Object.assign(handlers,{
 retryCrew:async d=>{await deliverCrew(d.id);taskPage()},
 createTask:openCode,
 qrCopy:async()=>{await navigator.clipboard.writeText($('#openCrewTask').href);$('#popup h2').textContent='已复制手机任务链接'},
 qrSave:()=>save('场地'+site+'-内部任务码.png',bytes($('#assignmentQR').src),'image/png'),
 qrStop:()=>{localStorage.removeItem(assignmentKey());handlers.close();toast('本机已停止接收此任务码')},
 qrSubmit:async()=>{
  const {r,url}=activeCrewPhoto,result=compareAB(r,r.features,await features(url));
  const reason=r.special?'待负责人用定稿复核':result.parts.some(v=>v.kind==='fail')?result.reason:'已打卡，待负责人用定稿复核';
  const shots=crewData();shots[r.id]={url,reason:dropKey?'暂未确认送达，可重发':reason,summary:reason,pending:dropKey?Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join(''):null,stamp:new Date().toLocaleString('zh-CN',{hour12:false})};
  localStorage.setItem(crewKey(),JSON.stringify(shots));
  if(dropKey){
   const btn=$('[data-do=qrSubmit]');if(btn)btn.textContent='正在发送…';
   await deliverCrew(r.id)
  }
  if(activeCrewPhoto?.url===url)handlers.close();taskPage();toast(r.id+' · '+(crewData()[r.id]?.reason||'本机记录已清理'))
 },
 qrDeliver:()=>{
  const shots=crewData();if(!Object.keys(shots).length)throw Error('请先拍照打卡。');
  save('任务'+taskMobile.code.slice(-6)+'-内部交接.json',JSON.stringify({type:'CJ-Assigned-1',code:taskMobile.code,site,shots}),'application/json')
 },
 qrClear:()=>{if(confirm('删除此码下的本机打卡照片？')){localStorage.removeItem(crewKey());taskPage()}}
});
$('#popup').addEventListener('close',()=>{activeCrewPhoto=null});
