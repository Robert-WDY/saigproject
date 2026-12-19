
'use strict';
const $=s=>document.querySelector(s),E=v=>String(v??'').replace(/[<>&"']/g,c=>'&#'+c.charCodeAt(0)+';');
const show=(v)=>Number(v).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});

const zip=files=>fflate.zipSync(Object.fromEntries(Object.entries(files).map(([n,v])=>[n,typeof v==='string'?fflate.strToU8(v):v])),{level:5});
const bytes=url=>Uint8Array.from(atob(url.split(',')[1]),c=>c.charCodeAt(0));
const csv=rows=>'\ufeff'+rows.map(r=>r.map(s=>'"'+String(s??'').replace(/^\s*[=+@-]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n');
const btn=(t,act,cls='',extra='')=>`<button data-do="${act}" class="${cls}" ${extra}>${t}</button>`;
const pill=(t,k='')=>`<span class="tag ${k}">${E(t)}</span>`;
const stats=a=>'<div class="metrics">'+a.map(([k,v])=>`<div><span>${E(k)}</span><b>${E(v)}</b></div>`).join('')+'</div>';
const table=(h,b,id='')=>`<div class="scroll"><table id="${id}"><thead><tr>${h.map(x=>'<th>'+x+'</th>').join('')}</tr></thead><tbody>${b.map(r=>'<tr>'+r.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`;
function save(name,data,type='application/octet-stream'){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
function popup(t,body){
 $('#popup').innerHTML=`<div class="bar"><h2>${E(t)}</h2>${btn('关闭','close')}</div>${body}`;
 $('#popup').showModal()
}
let timer;
function toast(t){clearTimeout(timer);$('#toast').hidden=false;$('#toast').textContent=t;timer=setTimeout(()=>$('#toast').hidden=true,3300)}
function warn(t){$('#msg').hidden=!t;$('#msg').textContent=t}
const handlers={close:()=>$('#popup').close()};
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-do]');if(!b||b.disabled)return;
 try{b.disabled=true;await handlers[b.dataset.do](b.dataset,b)}
 catch(err){warn(err.message);toast(err.message);if(!/^(停止整批导出|停止导出|有未保存|缺少 AI)/.test(err.message))console.error(err)}
 finally{b.disabled=false}
});
const templates={
 A:{title:'江岸科技沙龙',length:14,width:10,ceiling:3.6,wall:8,door:2,corridor:6,depth:3,requested:3,panel:6,people:120,budget:6000,theme:'深蓝与白色，科技沙龙。主视觉居中，签到布置在厅外走廊。',tax:6,prices:[65,65,85,95,15,18,1200],boards:4,stands:4,cards:12,rev:1},
 B:{title:'江岸造物集',length:8,width:5,ceiling:2.8,wall:4,door:1.6,corridor:0,depth:0,requested:3,panel:3.4,people:30,budget:2500,theme:'暖木色社区市集。两侧展示手作，中央留通道，入口旁设门型展架。',tax:6,prices:[65,150,15,850],boards:0,stands:1,cards:10,rev:1,columns:[[1.05,3.5],[3.95,3.5]]}
};
const storeKey=k=>'cj.ab.3.'+k;
let site=location.hash.includes('#B')?'B':'A',step=Number(location.hash.split('/')[1])||26,cfg,view='scene',draft,extra=false,scenario='',currentArt=0,files={},shots=[],artFiles={},uploadRefs={},checkResult=null;
const isA=()=>site==='A',copyAB=x=>JSON.parse(JSON.stringify(x));
function loadSite(){
 copyWhich=focusGroup="";
 try{cfg=JSON.parse(localStorage.getItem(storeKey(site)))||copyAB(templates[site])}catch{cfg=copyAB(templates[site])}
 if (![26,27,28,29].includes(step))step=26;
 books={};auditTrail=[];draft=null;extra=false;scenario='';view='scene';currentArt=0;files={};artFiles={};shots=[];uploadRefs={};checkResult=null;
}
function commit(){
 rememberRoom();
 cfg.rev++;localStorage.setItem(storeKey(site),JSON.stringify(cfg));if(!Object.keys(books).length){draft=null;extra=false;scenario='';auditTrail=[]}checkResult=null
}
function dims(){
 const h=Math.max(.1,Math.min(cfg.requested,Math.round((cfg.ceiling-.4)*100)/100));
 return [Math.min(cfg.panel,cfg.wall,cfg.width),h]
}
function rows(){
 const [w,h]=dims(),a=isA();
 const src=a?[
 ['P01','主舞台背景板','桁架 + 哑面喷绘',w,h,1,'㎡','北墙','M01'],
 ['P02','签到墙','桁架 + 阻燃喷绘',Math.min(cfg.corridor,4),Math.min(2.4,cfg.ceiling-.3),1,'㎡','南门外走廊','M02'],
 ['P03','主题展板','5mm KT 板覆哑膜',1.2,2,cfg.boards,'㎡','厅内两侧','M03 / M04'],
 ['P04','迎宾易拉宝','铝合金 + PP 纸',.8,2,cfg.stands,'套','舞台两翼','M05'],
 ['P05','导师席台卡','300g 白卡 · 覆哑膜双面',.2,.1,cfg.cards,'个','首排','M06'],
 ['P06','舞台地毯','一次性针刺',w,3,1,'㎡','舞台区','非印件'],
 ['S01','市区运输与搭撤人工','含进撤场',0,0,1,'批','全场','服务']
 ]:[
 ['P01','拍照打卡墙','木纹主视觉 · 哑面喷绘',w,h,1,'㎡','北墙','M01'],
 ['P04','入口门型展架','金属门架 + 写真',.8,1.8,cfg.stands,'套','入口右侧','M05'],
 ['P05','桌面台卡','白卡纸覆哑膜',.2,.1,cfg.cards,'个','摊桌','M06'],
 ['S01','市区运输与搭撤人工','含进撤场',0,0,1,'批','全场','服务']
 ];
 return src.map(([id,name,material,width,height,q,unit,where,art],i)=>{
  return billRow({id,name,material,w:width,h:height,q,unit,where,art,price:cfg.prices[i]})
 })
}
function calc(list=rows(),rate=cfg.tax){return billTotals(list,rate)}
const spec=r=>r.special?'展位全景':r.w?r.w+' × '+r.h+' m':'按批';
function itemTable(){
 return table(['编号','点位与物料','位置','净尺寸','件数','印刷关联'],rows().map(r=>[r.id,r.name+'<small>'+r.material+'</small>',r.where,spec(r),r.q,r.art]))
}
function renderHeader(){
 $('#sites').innerHTML=['A','B'].map(k=>btn(k+'　'+(k==='A'?'室内会议厅':'老街咖啡馆'),'site',k===site?'active':'','data-site="'+k+'"')).join('');
 $('#top').innerHTML=`<div class="bar"><div><div class="eyebrow">T05　/　蜂鸟创意　·　场地 ${site}　 V${cfg.rev}</div><h1>${E(cfg.title)}</h1><p>${cfg.people} 人　 ${cfg.length} × ${cfg.width} m　 净高 ${cfg.ceiling} m　 预算 ¥${show(cfg.budget)}</p></div><div class="ops">${location.protocol==='file:'?'':'<a class="btn" href="core.html">需求与报价</a><a class="btn" href="roadshow.html">点位与图稿</a><a class="btn" href="../?new=1" target="_blank" rel="noopener">新建项目 ↗</a>'}${btn('恢复本场示例','reset')+btn('导出方案与清单','bundle','main')}</div></div>`;
 $('nav').innerHTML=[[26,'布置方案',rows().length-1+' 组点位'],[27,'报价核算','¥'+cash(calc().gross)],[29,'印前出稿',catalog().length+' 款印件'],[28,'现场验收',rows().length-1+' 个检查点']].map(([n,t,m])=>btn(`<i>${n}</i><span><strong>${t}</strong><small>${m}</small></span>`,'step',step===n?'on':'','data-step="'+n+'"')).join('')
}
let crewOnly=step===28&&location.hash.endsWith('/phone');
function draw(){
 document.documentElement.dataset.area=String(step);
 if(taskMobile){taskPage();return}
 if(step!==28)crewOnly=false;
 document.body.classList.toggle('crew',crewOnly);
 warn('');$('#toast').hidden=true;renderHeader();workspaceHeading();workNav();history.replaceState({},'','#'+site+'/'+step+(crewOnly?'/phone':''));
 ({26:designPage,27:quotePage,29:printPage,28:fieldPage})[step]();
}
function designPage(){
 const [w,h]=dims(),a=isA(),g=geometry();
 const form=(label,k,min,max,inc=.1)=>`<label>${label}<input name="${k}" type="number" step="${inc}" required min="${min}" max="${max}" value="${cfg[k]}"></label>`;
 $('#content').innerHTML=`<section class="card" id="stations" style="margin-bottom:18px"></section><div class="split"><div class="stack"><section class="card">
 <div class="bar"><h2>场地与点位</h2><div class="ops">${[['scene','效果示意'],['plan','尺寸平面图'],['source','现场资料']].map(([k,t])=>btn(t,'view',k===view?'active sm':'sm','data-view="'+k+'"')).join('')}</div></div>
 ${groupMenu()}<div class="studioSlides"><button class="spin leftSpin" aria-label="上一张" data-do="slideRoom" data-dir="-1">‹</button><button class="spin rightSpin" aria-label="下一张" data-do="slideRoom" data-dir="1">›</button><div id="visual" class="hero">${view==='scene'?'<img alt="AI 场景效果示意" src="'+sceneURL()+'">':view==='plan'?plan():uploadPanel()}</div></div>
 <div class="pair op"><p>${view==='scene'?(sceneCurrent()?'本机合成，四角由人工指定。尺寸与数量以物料表为准。':'AI 风格参考，点位与尺寸以动态平面图为准。'):view==='plan'?'按室内净尺寸排布，平面占地按暂估支架深度绘制。':'图片仅在当前页使用。'}</p>
 <div class="ops">${fileInput('photo',files.photo?'换照片':'上传照片合成')+(files.photo?btn('重选四角','placeArt','sm')+btn('移除照片','removePhoto','sm'):'')+(view!=='source'?btn(view==='plan'?'下载 SVG':'下载效果图','picture','sm'):'')}</div></div></section>
 ${roomTools()}${placementCheck()}
 <section class="card"><div class="bar"><h2>布置与费用</h2>${pill('含税 ¥'+cash(calc().gross),calc().gross>fen(cfg.budget)?'danger':'')}</div>
 <p>${E(cfg.theme)}</p><div class="note op">${a?'北墙居中布置主视觉，舞台地面铺毯，首排设导师台卡。走廊对侧安排签到，南门保留进场通道。桌椅及讲台假设由场地提供。':'仅摆放移动展架和轻型拍照墙。两柱之间留出中央通道，手作摊桌由店方提供。30 人按分批到访规划。'}</div>
 <div class="note op">主背景 ${w} × ${h} m　·　${a?'签到墙 '+rows()[1].w+' m ≤ 走廊 '+cfg.corridor+' m':'两柱坐标以西北角为原点，单位 m'}　·　${calc().gross>fen(cfg.budget)?'超预算':'预算余量 ¥'+cash(fen(cfg.budget)-calc().gross)}</div>
 ${g.map(t=>'<div class="note amber op">'+t+'</div>').join('')}<p class="op">净空预留是本案假设。人数、通道、配重、电源及结构由场地和施工负责人现场确认。</p></section></div>
 <div><section class="card op"><h2>一键填充 · 可编辑</h2><div class="ops op">${btn(a?'科技厅案例':'咖啡厅案例','fillAB','sm','data-case="base"')+btn('限高测试','fillAB','sm','data-case="limit"')}</div><small>主要来宾</small><div class="ops wide">${['亲子家庭','学生','企业客户','其他'].map(v=>'<button type="button" class="sm" data-do="visitAB" data-v="'+v+'">'+v+'</button>').join('')}</div></section><form id="conditions" class="card stack"><div class="pair"><h2>场地硬约束</h2>${pill('尺寸单位 m')}</div><div class="form">
 <label class="wide">活动名称<input name="title" value="${E(cfg.title)}" required maxlength="32"></label>
 ${form('场地进深','length',6,18)+form('场地宽','width',4,11)+form('净高','ceiling',2.4,8)+form('可用墙宽','wall',2,11)+form('门宽','door',.8,5)+form('参与人数','people',1,500,1)+form('需求背景宽','panel',1,9)+form('需求背景高','requested',1,6)}
 ${a?form('走廊宽','corridor',1,10)+form('走廊深','depth',1,5)+form('主题展板数量','boards',1,20,1):cfg.columns.map(([x,y],i)=>['X','Y'].map((v,j)=>`<label>柱 ${i+1} · ${v}<input type="number" name="col${i}${j}" value="${j?y:x}" step=".05" min=".2" max="18" required></label>`).join('')).join('')}
 ${form('展架数量','stands',1,20,1)+form('台卡数量','cards',1,300,1)+form('预算上限（元）','budget',1,1000000,.01)}
 <label class="wide">主要来宾<input name="audience" value="${E(cfg.audience||'')}" placeholder="点选或自由输入" maxlength="24"></label><label class="wide">客户需求<textarea name="theme" rows="2" maxlength="500">${E(cfg.theme)}</textarea></label></div>
 <button class="main" type="submit">更新方案、用量与报价</button></form></div></div>
 <section class="card op"><div class="bar"><h2>同单物料</h2>${btn('查看报价 →','step','sm','data-step="27"')}</div>${itemTable()}</section><div class="op">${pricePanel(true)}</div>`;
 bindRates();
 $('#conditions').onsubmit=e=>{
  e.preventDefault();const v=new FormData(e.target);
  for(const [k,s] of v)if(k.startsWith('col'))cfg.columns[+k[3]][+k[4]]=+s;else cfg[k]=['title','theme','audience'].includes(k)?s.trim():+s;
  delete files.inputs;commit();delete files.sheet;delete files.order;delete files.batchNote;view='plan';draw();toast('点位、计价量及关联净尺寸已更新')
 };
 const formAB=$('#conditions');
 if(files.inputs){
  for(const [k,v] of Object.entries(files.inputs))if(formAB.elements.namedItem(k))formAB.elements.namedItem(k).value=v;
  formAB.dataset.dirty='1'
 }
 formAB.oninput=()=>{formAB.dataset.dirty='1';files.inputs=Object.fromEntries(new FormData(formAB))};
 mountStations();bindRoom();bindSlides()

}
function imageURL(file){
 if(!file||!['image/png','image/jpeg'].includes(file.type)||file.size>32e6)throw Error('请使用 32 MB 以内的 JPG 或 PNG');
 return new Promise((res,rej)=>{const f=new FileReader();f.onload=()=>res(f.result);f.onerror=rej;f.readAsDataURL(file)})
}
async function bitmap(url){const img=new Image();img.src=url;await img.decode();return img}
function downloadPicture(){
 if(view==='plan'&&layoutAB().blocked.length)throw Error('点位冲突尚未解决，请先核对禁放范围。');
 if(view==='scene')save(site+'-AI生成效果示意.jpg',bytes(sceneURL()),'image/jpeg');else save(site+'-点位平面图.svg',plan(),'image/svg+xml')
}
Object.assign(handlers,{
 site:e=>{if(site===e.site)return;if((files.inputs||files.rates||Object.keys(books).length||files.photo||files.mock||files.base||Object.keys(artFiles).length||Object.keys(uploadRefs).length)&&!confirm('切换场地会移除本页尚未保存的参数、导入表和临时图片。已导出文件不受影响。继续切换？'))return;site=e.site;loadSite();draw()},
 step:e=>{step=+e.step;draw();window.scrollTo(0,0)},view:e=>{view=e.view;designPage()},picture:downloadPicture,
 reset:()=>{if(confirm('恢复当前场地初始参数与价格？当前场地的现场照片可在验收页单独清理。')){cfg=copyAB(templates[site]);commit();loadSite();draw()}}
});


window.addEventListener('hashchange',()=>{
 if(taskMobile||parseAssignment(location.hash)){location.reload();return}
 const hit=/^#([AB])\/(26|27|29|28)(\/phone)?$/.exec(location.hash);
 if(!hit)return;
 if(site!==hit[1]){site=hit[1];loadSite()}
 step=Number(hit[2]);crewOnly=step===28&&!!hit[3];draw();scrollTo(0,0)
});
