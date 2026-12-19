"use strict";
// Project drafts only. Field evidence and published versions never enter this stack.
const editState={undo:[],redo:[],clip:null,id:null,rev:null,busy:false};
function resetEdits(d){
 Object.assign(editState,{undo:[],redo:[],clip:null,id:d.id,rev:d.rev});
 undoJob=null
}
function editTools(){
 return `<div class="editTools">
 <div class="actions">${[['撤销','undo','Ctrl Z'],['重做','redoEdit','Ctrl Shift Z'],['复原','restoreEdit','恢复本次编辑前的草稿'],['复制','copyPoint','Ctrl C'],['粘贴','pastePoint','Ctrl V']].map(([a,b,k])=>btn(a,b,'','small light','title="'+a+' · '+k+'"')).join('')}
 ${btn('快捷键','editHelp','','small light')}</div><small id="clipInfo"></small></div>`
}
function refreshEdits(){
 const h=editState;
 for(const [action,ready] of Object.entries({undo:h.undo.length,redoEdit:h.redo.length,restoreEdit:h.undo.length,copyPoint:!!activePoint,pastePoint:h.clip}))
  document.querySelectorAll('.editTools [data-action="'+action+'"]').forEach(b=>b.disabled=h.busy||!ready);
 if($('#clipInfo'))$('#clipInfo').textContent=h.busy?'正在保存…':h.clip?'已复制 '+h.clip.p.id+' · '+h.clip.p.name:'点选图上编号后可复制'
}
async function saveEdit(job,reason,msg,back=true,way=''){
 const h=editState;
 if(h.busy)throw Error('上一步正在保存，请稍后再试');
 const before=copy(S.job),id=S.id,rev=S.rev,prior={job:before,code:before.points?.some(p=>p.id===activePoint)?activePoint:h.clip?.p.id||activePoint,reason};
 if(way)prior.code=h.lastSelected;
 if(h.id!==id||h.rev!==rev)resetEdits(S);
 h.busy=true;refreshEdits();
 try{
  await post('save',{job,reason});
  if(S.id!==id)return;
  hero='';await updated(msg);
  if(S.id!==id)return;
  if(S.rev!==rev+1&&S.rev!==rev){resetEdits(S);return}
  h.rev=S.rev;
  if(way){
   h[way].pop();h[way==='undo'?'redo':'undo'].push(prior)
  }else if(JSON.stringify(before)!==JSON.stringify(S.job)){
   h.redo=[];
   if(back){h.undo.push(prior);if(h.undo.length>40)h.undo.shift()}else h.undo=[]
  }
  undoJob=h.undo.length?{id,rev:S.rev}:null;
  renderTop()
 }finally{h.busy=false;refreshEdits()}
}
async function replayEdit(redo){
 const h=editState,way=redo?'redo':'undo',entry=h[way].at(-1);
 if(!entry||S.id!==h.id||S.rev!==h.rev||h.busy)return;
 const old=activePoint;
 activePoint=entry.code;editState.lastSelected=old;
 try{await saveEdit(entry.job,redo?'重做草稿操作':'撤销草稿操作',redo?'已重做':'已撤销',true,way)}
 catch(err){activePoint=old;throw err}
}
function copyPoint(){
 const p=spot(activePoint);if(!p||editState.busy)return;
 const rates={};
 for(const suffix of ['','-P'])if(S.job.overrides?.[p.id+suffix])rates[suffix]=copy(S.job.overrides[p.id+suffix]);
 editState.clip={p:copy(p),rates};refreshEdits();toast('已复制 '+p.id+'，粘贴时将自动找空位')
}
async function pastePoint(){
 const clip=editState.clip;if(!clip||editState.busy)return;
 const {p,rates}=clip,original=S,job=copy(S.job);
 if(['booth','chair'].includes(p.kind)&&(job.info.mode==='market'?'booth':'chair')!==p.kind)throw Error('当前布置类型不支持此点位');
 const {id,x,y,name}=await post('add',{kind:p.kind,size:{w:p.w,d:p.d}});
 if(S!==original||editState.busy||page!=='layout')throw Error('项目已变化，请重新粘贴');
 const q={...copy(p),id,x,y};
 if(p.kind==='booth'&&/^\d+ 号摊位$/.test(p.name)){
  q.name=name;if(q.art.text===p.name)q.art.text=name
 }
 if(['booth','chair'].includes(p.kind))job.info.count++;
 job.points.push(q);
 for(const [suffix,rate] of Object.entries(rates)){job.overrides??={};job.overrides[id+suffix]=rate}
 const old=activePoint;activePoint=id;layoutAction='move';
 try{await saveJob(job,'复制 '+p.id+' 为 '+id,'新增 '+id+' · 已更新用量，请核对画面与报价')}
 catch(e){activePoint=old;throw e}
}
const eventCases=[
 ['亲子市集','江岸亲子手作市集','亲子家庭','体验手作，按摊位顺序逛展','market',12,20,14,2.4,7200,'#a0452e','滨江社区广场'],
 ['校园分享会','青年成长分享会','学生','后排看清主屏，散场分流','forum',48,16,14,2,6800,'#2c5685','学校报告厅'],
 ['品牌发布会','江岸新品发布会','企业客户','签到合影，观看发布与交流体验','forum',80,20,16,2.4,12500,'#194c51','会展中心一号厅'],
 ['社区展售','街坊好物展售日','社区居民','分流选购，方便补货','market',8,18,12,2,5200,'#977032','社区中心']
];
const visitKinds=['亲子家庭','学生','企业客户','社区居民','媒体嘉宾','其他'];
function newCases(){return `<section class="caseShelf"><div class="rowbetween wrap"><b>一键填充案例</b><small>可继续修改，提交后才建项目</small></div><div class="actions">${eventCases.map(([label],n)=>btn(label,'fillEvent','','small','data-n="'+n+'"')).join('')}</div></section>`}
function visitOptions(){
 return `<datalist id="visitorList">${visitKinds.map(a=>'<option>'+a+'</option>').join('')}</datalist><datalist id="targetList">${eventCases.map(a=>'<option>'+a[3]+'</option>').join('')}</datalist>
 <div class="actions audienceOptions" aria-label="来宾快捷选择"><small>来宾</small>${visitKinds.map(a=>btn(a,'audienceChoice','','small light','data-visitor="'+a+'"')).join('')}</div>
 <div class="actions audienceOptions" aria-label="活动目标快捷选择"><small>目标</small>${['互动体验','后排看清主屏','合影打卡','分流选购','交流洽谈'].map(a=>btn(a,'goalChoice','','small light','data-goal="'+a+'"')).join('')}</div>`
}
actions.goalChoice=d=>{
 const el=$('#briefForm [name=goal]');el.value=d.goal;el.focus()
};
actions.audienceChoice=d=>{
 const el=$('#briefForm [name=audience]');el.value=d.visitor==='其他'?'':d.visitor;
 el.placeholder=d.visitor==='其他'?'填写其他来宾类型':'选择来宾或直接输入';el.focus()
};
actions.fillEvent=d=>{
 const [,title,audience,goal,mode,count,width,depth,aisle,budget,color,venue]=eventCases[+d.n],f=$('#briefForm');
 const notes=title+'，'+venue+'，净区 '+width+' × '+depth+' 米，'+count+(mode==='market'?' 个摊位':' 个座席')+'，主通道 '+aisle+' 米。面向'+audience+'，希望'+goal+'。含税预算 '+budget+' 元。';
 for(const [k,v] of Object.entries({title,audience,goal,mode,count,width,depth,aisle,budget,color,venue,notes,sessions:1}))f.elements.namedItem(k).value=v;
 $('#parseResult').textContent='已填入示例，可修改。日期、客户、附件及价格来源保持原选项。';
 $('#briefForm .caseShelf').querySelectorAll('button').forEach(b=>b.classList.toggle('primary',b.dataset.n===d.n))
};
function spinButtons(modes,key){
 return `<button class="spin leftSpin" data-action="spin" data-dir="-1" aria-label="上一张">‹</button><button class="spin rightSpin" data-action="spin" data-dir="1" aria-label="下一张">›</button><span class="spinCount">${modes.findIndex(m=>m[0]===key)+1} / ${modes.length}</span>`
}
Object.assign(actions,{copyPoint,pastePoint,
 restoreEdit:async()=>{
  const first=editState.undo[0];
  if(!first||editState.busy||S.rev!==editState.rev||S.id!==editState.id)return;
  if(confirm('恢复到当前可撤销历史的起点？点位、画面和报价草稿一起复原。可再次撤销，不影响已发布的施工版。'))await saveJob(first.job,'复原草稿')
 },redoEdit:()=>replayEdit(true),
 editHelp:()=>modal('点位快捷键','<div class="stack"><b>Ctrl / ⌘ + Z　撤销　　Shift + Z（按住 Ctrl / ⌘）或 Ctrl + Y　重做</b><p>Ctrl / ⌘ + C、V 复制粘贴选中点位，D 直接复制一份。Delete 预览移除，方向键每次移动 50 mm，按住 Shift 移动 250 mm。</p><p>同一项目当前页面保留最近 40 次草稿操作。切换项目、确认开工或刷新会清除历史。粘贴保留规格、画面与单项价格，不复制打卡。输入框中仍可编辑文字。</p></div>'),
 spin:d=>{const m=picModes();actions.hero({mode:m[(m.findIndex(a=>a[0]===hero)+Number(d.dir)+m.length)%m.length][0]})}
});
let gesture;
document.addEventListener('touchstart',e=>{gesture=e.touches.length===1&&e.target.closest('.visual')?e.touches[0]:null},{passive:true});
document.addEventListener('touchend',e=>{
 if(!gesture||!e.target.closest('.visual'))return;
 const end=e.changedTouches[0],dx=end.clientX-gesture.clientX,dy=end.clientY-gesture.clientY;gesture=null;
 if(Math.abs(dx)>50&&Math.abs(dx)>2*Math.abs(dy))actions.spin({dir:dx<0?1:-1})
},{passive:true});
document.addEventListener('keydown',async e=>{
 if(!S||e.isComposing||e.altKey||e.defaultPrevented||e.target.closest('input,textarea,select,[contenteditable=true]'))return;
 const ctrl=e.ctrlKey||e.metaKey,k=e.key.toLowerCase(),arrows={arrowleft:[-1,0],arrowright:[1,0],arrowup:[0,-1],arrowdown:[0,1]};
 if(!ctrl&&(k==='arrowleft'||k==='arrowright')&&($('#modal').open?$('#modal .visual'):$('#overviewVisual .visual'))){
  e.preventDefault();actions.spin({dir:k==='arrowleft'?-1:1});return
 }
 if(page!=='layout'||!$('#floor')||$('#modal').open||drag||(!ctrl&&!arrows[k]&&k!=='delete')||(ctrl&&!['z','y','c','v','d'].includes(k)))return;
 if(ctrl&&k==='c'&&window.getSelection()?.toString())return;
 if(ctrl&&k==='v'&&!editState.clip){toast('请先选中点位，按 Ctrl / ⌘ + C 复制');return}
 e.preventDefault();if(e.repeat||editState.busy)return;
 try{
  if(ctrl){
   if(k==='z'||k==='y')return await replayEdit(k==='y'||e.shiftKey);
   if(k==='c'||k==='d')copyPoint();
   if(k!=='c')await pastePoint()
  }else if(k==='delete')await actions.removePoint({code:activePoint});
  else{
   const j=copy(S.job),p=j.points.find(p=>p.id===activePoint),step=e.shiftKey?250:50;
   p.x+=arrows[k][0]*step;p.y+=arrows[k][1]*step;
   await saveJob(j,'微调 '+p.id)
  }
 }catch(err){fail(err)}
});
