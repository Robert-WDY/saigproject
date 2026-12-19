'use strict';
const $=id=>document.getElementById(id);
const el=(tag,text)=>{const node=document.createElement(tag);node.textContent=text;return node};
const image=r=>{const i=new Image();i.src='img/'+r.id;i.alt=r.caption;return i};
const action=(text,run)=>{const b=el('button',text);b.onclick=run;return b};
const points={A:[92,140],B:[260,68],C:[550,68],D:[710,140]};
const records=()=>JSON.parse(localStorage.getItem('xf.review07')||'[]');
let rows,places,seed,hits=[],kept=new Set(),fields={};
const title=r=>r.camera+' · '+places[r.camera]+'　'+r.time;
const select=()=>hits.filter(r=>kept.has(r.id));
async function request(path,options){
 const r=await fetch(path,options);
 if(!r.ok)throw Error('操作失败，请重新选择起始图');
 return options?r.blob():r.json()
}
window.onunhandledrejection=()=>{$('msg').textContent='请检查服务或浏览器存储权限，操作未完成。'};
function pick(r){
 seed=r;hits=[];fields={};kept.clear();
 $('image').src='img/'+seed.id;$('meta').textContent=seed.camera+' · '+seed.time;
 $('caption').textContent=places[seed.camera]+'　'+seed.caption;
 $('note').value='';$('msg').textContent='';draw()
}
function gallery(cam){
 $('filters').replaceChildren(...Object.keys(places).map(k=>{
  const b=action(k+'　'+places[k],()=>gallery(k));
  b.dataset.camera=k;b.className=k===cam?'main':'';return b
 }));
 $('wall').replaceChildren(...rows.filter(r=>r.camera===cam).map(r=>{
  const b=action('',()=>{pick(r);$('gallery').close()});
  b.dataset.id=r.id;b.append(image(r),el('b',title(r)),el('small',r.caption));return b
 }))
}
async function search(record){
 const anchor=seed.id;
 const result=await request('find?id='+anchor);
 if(seed.id!==anchor)return;
 hits=result.items;fields=result.features;
 kept=new Set(record?record.ids:hits.map(r=>r.id));
 $('note').value=record?.note||'';$('msg').textContent='';draw()
}
function compare(r){
 $('pair').replaceChildren(...[seed,r].map((x,i)=>{
  const a=el('section','');a.append(image(x),el('h2',(i?'候选　':'起始　')+title(x)),el('p',x.caption));return a
 }));$('detail').showModal()
}
function draw(){
 const path=select().map(r=>r.camera);
 $('order').textContent=path.join('　→　')||'请选择起始图';
 $('count').textContent=hits.length?'保留 '+path.length+' / '+hits.length:'尚未检索';
 $('path').innerHTML='<polyline fill="none" stroke="#008577" stroke-width="5" stroke-dasharray="10 6" points="'+path.map(k=>points[k].join(',')).join(' ')+'"/>'+
 Object.entries(points).map(([k,[x,y]])=>'<g transform="translate('+x+' '+y+')"><circle stroke="white" stroke-width="4" r="21" fill="'+(k===seed.camera?'#b95f21':path.includes(k)?'#00796b':'#607f87')+'"/><g text-anchor="middle" font-size="17" font-weight="bold"><text y="6" fill="white">'+k+'</text><text y="'+(y>80?-32:43)+'" fill="#18383d">'+places[k]+'</text></g></g>').join('');
 $('cards').replaceChildren(...hits.map(r=>{
  const on=kept.has(r.id),a=el('article',''),b=action('',()=>compare(r));
  a.className=on?'box':'box off';b.className='photo';b.append(image(r));
  const line=el('div','');line.className='line';line.append(el('b',title(r)));
  const toggle=action(on?'排除':'恢复',()=>{if(on)kept.delete(r.id);else kept.add(r.id);$('msg').textContent='已调整本次选择，请重新保存。';draw()});
  toggle.className='toggle';line.append(r.anchor?el('em','起始图'):toggle);
  a.append(b,line,el('p',r.why.join(' · ')));return a
 }));
 $('handover').style.display=hits.length?'flex':'none'
}
$('pick').onclick=()=>{gallery('A');$('gallery').showModal()};
$('find').onclick=()=>search();
$('save').onclick=()=>{
 const record={anchor:seed.id,ids:select().map(r=>r.id),note:$('note').value,at:new Date().toLocaleString('zh-CN')};
 localStorage.setItem('xf.review07',JSON.stringify([record,...records()].slice(0,50)));
 $('msg').textContent='已保存至检索后台 · 本机保留最近 50 条。'
};
$('export').onclick=async()=>{
 const data=await request('export',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({anchor:seed.id,ids:select().map(r=>r.id),note:$('note').value})});
 const a=el('a','');a.href=URL.createObjectURL(data);a.download='寻帧-复核交接.zip';a.click();
 setTimeout(()=>URL.revokeObjectURL(a.href),60000);$('msg').textContent='已生成交接包，包含清单及 '+select().length+' 张图片。'
};
$('ops').onclick=()=>{
 $('stats').replaceChildren(...Object.keys(places).map(k=>el('div',k+' · '+places[k]+'　'+rows.filter(r=>r.camera===k).length+' 张')));
 $('features').textContent=(Object.entries(fields).map(([k,v])=>k+' · '+v).join('　 /　 ')||'待检索')+'　｜　不提取人脸特征，不比对身份';
 const list=records().filter(item=>rows.some(r=>r.id===item.anchor));
 $('history').replaceChildren(...list.map(item=>{
  const r=rows.find(x=>x.id===item.anchor);
  return action(item.at+'　'+title(r)+'　保留 '+item.ids.length+' 个机位　'+item.note,()=>{pick(r);$('monitor').close();return search(item)})
 }));
 if(!list.length)$('history').textContent='暂无记录';
 $('monitor').showModal()
};
document.querySelectorAll('dialog').forEach(d=>d.querySelector('button').onclick=()=>d.close());
(async()=>{({places,rows}=await request('catalog'));pick(rows.find(r=>r.camera==='A'&&r.caption.includes('行李箱'))||rows[0]);await search()})();