'use strict';
// Temporary comparisons never enter the execution record.
async function practiceField(d){
 const p=pointList().find(r=>r.id===d.code)||pointList()[0],s=site;
 popup('试验比对 · 不写入进度',`<div class="stack">
 <small>仅限项目内部验收使用。可按项目点位换图、改件数，正式提交请回到点位卡。</small>
 <div class="ops"><select id="labSpot" aria-label="试验点位">${pointList().map(r=>'<option value="'+r.id+'" '+(p.id===r.id?'selected':'')+'>'+r.id+' '+r.name+'</option>').join('')}</select>
 <label>预期件数 <input type="number" id="trialN" min="1" max="500" step="1" required value="${p.q}"></label></div>
 <div class="ops">${btn('与参考相近','tryField','sm','data-mode="same" data-code="'+p.id+'"')+btn('空墙','tryField','sm','data-mode="blank" data-code="'+p.id+'"')+
 (isA()?btn('红金错版','tryField','sm','data-mode="red" data-code="P02"')+btn('只装两块展板','tryField','sm','data-mode="two" data-code="P03"'):'')}
 <label class="btn sm">换现场图<input id="trialShot" type="file" hidden accept="image/*"></label></div>
 <div class="photos"><div>参考图<img alt="比对参考" class="photo" id="trialA"></div><div>试验照片<img alt="临时照片" class="photo" id="trialB"></div></div>
 <div id="trialCheck" role="status">正在比对…</div></div>`);
 const el=$('#trialCheck'),num=$('#trialN'),photo=$('#trialB'),ref=$('#trialA');
 let epoch=0;
 $('#labSpot').onchange=e=>practiceField({code:e.target.value});
 const a=await renderRef(p);
 if(!el.isConnected||s!==site)return;
 ref.src=a;
 const b=d.mode==='blank'?await renderRef(p,0):['two','red'].includes(d.mode)?sceneTests[p.id]:await renderRef(p,p.q,2);
 photo.src=b;
 async function check(){
  const seq=++epoch;
  if(!num.checkValidity()){el.textContent='件数应为 1 至 500 的整数';return}
  try{
   const spec={...p,q:+num.value};
   const chosen=spec.q===p.q||uploadRefs[p.id]?a:await renderRef(spec);
   if(seq!==epoch)return;
   ref.src=chosen;
   const v=compareAB(spec,await features(chosen),await features(photo.src));
   if(seq===epoch)el.innerHTML='<strong>'+E(v.reason)+'</strong>'+verdictRows(v)
  }catch(e){el.textContent=e.message}
 }
 num.oninput=check;
 $('#trialShot').onchange=async e=>{
  const f=e.target.files[0];if(!f)return;
  try{photo.src=await cameraThumbnail(f);await check()}catch(err){el.textContent=err.message}
 };
 await check()
}
handlers.tryField=practiceField;
handlers.smallBill=()=>{
 draft=baseline();scenario='';auditTrail=[];
 const line=draft.lines[0];
 line.measure=String(+line.measure+1);
 draft.lines[1].price=dec(precise(draft.lines[1].price)+1000n);
 draft.lines[2].sub=dec(precise(draft.lines[2].sub)+100n);
 draft.vat=dec(precise(draft.vat)+100n);draft.cap='人民币零元整';
 quotePage();$('#errors').scrollIntoView({block:'center'})
};
handlers.cardTrial=async d=>{
 const m=catalog().find(m=>m.id==='M06'),k=Number(d.k),s=site;
 const old=artFiles.M06;delete artFiles.M06;
 const svg=svgArt(m);if(old)artFiles.M06=old;
 const img=await bitmap('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg));
 if(site!==s||step!==29)return;
 const ctx=canvasAB(200*k,100*k);
 ctx.drawImage(img,0,0,200*k,100*k);
 currentArt=catalog().findIndex(item=>item.id===m.id);
 artFiles.M06={url:ctx.canvas.toDataURL('image/png'),width:200*k,height:100*k};printPage()
};
