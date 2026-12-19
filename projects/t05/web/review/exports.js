"use strict";
function sendFile(bytes,suffix,mime){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([bytes],{type:mime}));a.download=state.file.name.replace(/\.[^.]+$/,'')+suffix;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
function saveTable(){
 const rows=[['定位','项目','数量','单价','行额','复算','核对状态','备注','计费口径','天数或次数'],...state.rows.map(r=>[r.loc,r.name,...r.cols.map(c=>c?.text||''),r.expected==null?'':dec(BigInt(r.expected)),r.expected==null?'未复算':r.amount===r.expected?'数值相符':'待核',r.remark||'',r.factorLabel||'',r.factor?.text||'']),
 ['行额合计',fmt(state.sum)],['原合计',fmt(state.base)],['税额',fmt(state.tax)],['含税金额',fmt(state.gross)],['优惠后',fmt(state.offer)],['待核事项',state.alerts.length],...state.alerts.map(a=>[a.place,a.text]),['修改位置','原值','核对值'],...state.edits.map(e=>[loc(e.c),e.before,e.after]),['清单','匹配行'],...state.matches.map(m=>[m.name,m.found.map(r=>r.loc).join(' / ')||'未匹配'])];
 const quote=t=>'"'+String(t??'').replace(/^\s*[=+\-@]/,"'$&").replaceAll('"','""')+'"';
 sendFile('\ufeff'+rows.map(r=>r.map(quote).join(',')).join('\r\n'),'－核对记录.csv','text/csv;charset=utf-8')
}
function originalRect(p,box){
 const [x,y,w,h]=box;
 if(p.rotation===90)return [y*p.w/p.h,(p.w-x-w)*p.h/p.w,h*p.w/p.h,w*p.h/p.w];
 if(p.rotation===270)return [(p.h-y-h)*p.w/p.h,x*p.h/p.w,h*p.w/p.h,w*p.h/p.w];
 if(p.rotation===180)return [p.w-x-w,p.h-y-h,w,h];
 return box
}
async function proof(){
 if(!window.PDFLib)await new Promise((ok,fail)=>{const e=document.createElement('script');e.src='vendor/pdf-lib.min.js';e.onload=ok;e.onerror=()=>fail(Error('无法加载 PDF 工具'));document.head.append(e)});
 const {PDFDocument,rgb}=PDFLib;
 const doc=pdf?await PDFDocument.load(state.bytes):await PDFDocument.create();
 if(!pdf){
  const p=state.pages[0],image=await doc.embedPng(p.canvas.toDataURL()),page=doc.addPage([p.w,p.h]);page.drawImage(image,{x:0,y:0,width:p.w,height:p.h})
 }
 const lines=['文件　'+state.file.name,'范围　'+state.pages.map(p=>p.name).join('、')+'　 明细 '+state.rows.length+' 行　行额合计 '+fmt(state.sum),'此副本仅供核对，原页数字未改写。签章效力请以原件为准。','修改记录　'+state.edits.length+' 处'];
 if(state.hand)lines.splice(2,0,'手写原合计　'+fmt(state.base)+'　'+$('#compareHand').textContent);
 const marked=new Set();
 function mark(c){
  if(!c||marked.has(c))return;marked.add(c);
  const p=state.pages[c.p],page=doc.getPage(p.num-1),{x,y,width,height}=page.getCropBox(),[l,t,w,h]=originalRect(p,c.box);
  if(page.getRotation().angle%360){lines.push(p.name+' 有旋转，仅提供位置索引');return}
  page.drawRectangle({x:x+l*width/p.w,y:y+height-(t+h)*height/p.h,width:w*width/p.w,height:h*height/p.h,borderColor:rgb(.93,.32,.05),borderWidth:1.2,opacity:0,borderOpacity:1})
 }
 const place=c=>{const p=state.pages[c.p],box=originalRect(p,c.box);return loc(c)+'（横 '+Math.round(cx({box})/p.w*100)+'% 纵 '+Math.round(cy({box})/p.h*100)+'%）'};
 for(const e of state.edits){mark(e.c);lines.push(place(e.c)+'　'+e.before+' → '+e.after)}
 lines.push('尚待核实　'+state.alerts.length+' 项');
 for(const a of state.alerts){mark(a.c);lines.push(a.place+'　'+a.text)}
 if(!state.refs.length)lines.push('未提供独立清单，无法判断是否漏项。');
 const canvas=document.createElement('canvas');canvas.width=1190;canvas.height=1684;const ctx=canvas.getContext('2d');let y=0;
 const begin=()=>{ctx.fillStyle='white';ctx.fillRect(0,0,1190,1684);ctx.fillStyle='#106455';ctx.font='bold 44px sans-serif';ctx.fillText('报价审校记录　/　内部复核',72,110);ctx.fillStyle='#203b34';ctx.font='26px sans-serif';y=190};
 const flush=async()=>{const image=await doc.embedPng(canvas.toDataURL());doc.addPage([595,842]).drawImage(image,{x:0,y:0,width:595,height:842})};
 begin();
 for(const line of lines){
  let s='';for(const ch of line+'\n'){
   if(ch==='\n'||ctx.measureText(s+ch).width>1040){
    if(y>1590){await flush();begin()}
    ctx.fillText(s,72,y);y+=42;s=''
   }
   if(ch!=='\n')s+=ch
  }
 }
 await flush();return doc.save()
}
async function downloadCopy(){
 $('#save').disabled=true;note('');
 try{
  if(state.excel)sendFile(excelCopy(),'－修订.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  else sendFile(await proof(),'－审校副本.pdf','application/pdf')
 }catch(e){msg(e)}finally{$('#save').disabled=false}
}
