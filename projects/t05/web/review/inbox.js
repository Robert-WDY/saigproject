'use strict';
const dropKey=taskMobile&&location.hash.split('~')[3];
const syncKey=()=>storeKey(site)+'.inbox'+fieldSuffix();
const currentBox=()=>JSON.parse(localStorage.getItem(syncKey())||'null');
async function inboxRequest(action,token,info={}){
 const response=await fetch('../site-sync/'+action,{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json','X-Requested-With':'Changji',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(info),signal:AbortSignal.timeout(action==='send'?30000:15000)});
 const value=await response.json().catch(()=>({}));
 if(!response.ok)throw Error(value.error||'此环境无同步服务，可使用文件交接');
 return value
}
function drawInbox(){
 const box=currentBox(),valid=box&&box.signature===taskSignature()&&Date.now()<box.until*1000;
 const desc=!box?'开启后，手机提交的照片将直接回到本页。':!valid?'任务已过期或定稿有变动，请关闭后重新发码。':'每 4 秒接收一次 · 截止 '+new Date(box.until*1000).toLocaleTimeString('zh-CN')+' · 最近序号 '+box.after;
 return `<section id="inbox" class="card bar"><div><h2>${valid?'● 正在接收现场照片':'现场协作'}</h2><p id="inboxStatus">${desc}</p><small>仅限项目内部。照片经本站中转，最长 8 小时，关闭任务即清除中转副本。报价与设计稿留在本机。</small></div><div class="ops">${!box?btn('开启同步打卡','openInbox','main'):(valid?btn('查看打卡码','showInbox','main'):'')+btn('结束同步','closeInbox')}</div></section>`
}
handlers.openInbox=async()=>{
 const fragment=await openCode('live'),s=site,signature=taskSignature();
 if(currentBox())return;
 const res=await inboxRequest('open','',{site});
 if(step!==28||site!==s||signature!==taskSignature()){await inboxRequest('close',res.owner);return}
 localStorage.setItem(syncKey(),JSON.stringify({...res,fragment,signature,after:0}));
 fieldPage();handlers.showInbox()
};
handlers.showInbox=()=>{
 const box=currentBox();
 if(!box||box.signature!==taskSignature())throw Error('定稿已变，请先结束同步');
 const link=location.href.split('#')[0]+box.fragment+'~~'+box.drop;
 popup('施工队手机入口',`<div class="taskQR"><img alt="内部任务码" src="${qrImage(link)}"><div><h2>${E(singleName()||cfg.title)}</h2><p>扫码选点位，拍照后提交。负责人在当前浏览器接收，手机只能提交，看不到其他人的照片。</p><p>任务最长 8 小时，服务重启后失效。请勿公开转发。</p><a class="btn main" id="openCrewTask" target="_blank" rel="noopener noreferrer" href="${E(link)}">打开手机页 ↗</a> ${btn('复制链接','qrCopy')}</div></div>`)
};
handlers.closeInbox=async()=>{
 const k=syncKey(),box=currentBox();
 if(box&&box.until*1000>Date.now())try{await inboxRequest('close',box.owner)}catch(e){if(!e.message.includes('过期')&&!e.message.includes('到期'))throw e}
 localStorage.removeItem(k);if(k===syncKey()&&step===28)fieldPage()
};
let checkingInbox=false;
async function receiveInbox(){
 if(taskMobile||step!==28||crewOnly||checkingInbox||$('#popup').open)return;
 const box=currentBox();if(!box||box.until*1000<Date.now()||box.signature!==taskSignature())return;
 const valid=()=>step===28&&!crewOnly&&!$('#popup').open&&box.owner===currentBox()?.owner&&box.signature===taskSignature();
 checkingInbox=true;
 try{
  const reply=await inboxRequest('read',box.owner,{after:box.after});
  if(!reply.items.length||!valid())return;
  const updates={};
  for(const item of reply.items){
   const r=pointList().find(x=>x.id===item.spot);if(!r)continue;
   const result=await analyse(r,item.url,false);
   if(!valid())return;
   updates[r.id]={...result,stamp:new Date(item.at*1000).toLocaleString('zh-CN',{hour12:false})}
  }
  if(!valid())return;
  storeField({...recordMap(),...updates});
  localStorage.setItem(syncKey(),JSON.stringify({...box,after:reply.seq}));
  fieldPage();toast('已接收并比对 '+Object.keys(updates).join('、'))
 }catch(e){if($('#inboxStatus'))$('#inboxStatus').textContent='同步暂停 · '+e.message}
 finally{checkingInbox=false}
}
if(!taskMobile)setInterval(receiveInbox,4000);
