'use strict';
const utf=s=>fflate.strToU8(s),serialized=doc=>utf(new XMLSerializer().serializeToString(doc));
function exportSpec(r){
 if(!r.mult||r.mult==='1')return r.spec;
 return (r.spec||'').trim()+'（共 '+r.mult+' 套）'
}
function wordOut(d,t){
 const z=unzip(d.raw),path='word/document.xml',doc=xmlRead(zipText(z,path)),rows=els(els(doc,'tbl')[0],'tr');
 function set(i,j,val){
  const ts=els(els(rows[i],'tc')[j],'t');
  if(!ts.length)throw Error('无法定位 Word 单元格');
  if(ts.map(x=>x.textContent).join('').trim()===String(val))return;
  ts.forEach((x,k)=>x.textContent=k?'':val)
 }
 d.rows.forEach((r,i)=>{
  const j=r.row-1;if(r.next)set(j,0,r.next);
  set(j,2,r.q);set(j,3,r.unit);set(j,4,r.price);set(j,5,decimalText(t.sums[i],2));set(j,6,exportSpec(r))
 });
 set(rows.length-1,els(rows.at(-1),'tc').length-1,decimalText(t.base,2));
 if(d.customerNote?.trim()){
  const body=els(doc,'body')[0],tag=s=>doc.createElementNS(body.namespaceURI,'w:'+s);
  const next=els(body,'tbl')[0].nextElementSibling;
  const p=next?.localName==='p'&&!next.childElementCount?next:body.insertBefore(tag('p'),next);
  const run=tag('r'),txt=tag('t');txt.textContent=d.customerNote.trim();run.append(txt);p.append(run)
 }
 z[path]=serialized(doc);return fflate.zipSync(z)
}
function excelOut(d,t){
 const z=unzip(d.raw),path='xl/worksheets/sheet1.xml',doc=xmlRead(zipText(z,path));
 const ns=doc.documentElement.namespaceURI,node=tag=>doc.createElementNS(ns,tag);
 const find=(root,tag,addr)=>root.querySelector(tag+'[r="'+addr+'"]');
 const col=i=>XLSX.utils.encode_col(i),alpha=d.cols,cell=(idx,r)=>col(alpha[idx])+r;
 function write(addr,val,formula='',kind='n',style=''){
  const row=find(doc,'row',addr.match(/\d+/)[0]);if(!row)throw Error('原表没有可写行 '+addr);
  let c=find(row,'c',addr);
  if(!c){
   c=node('c');c.setAttribute('r',addr);
   const x=XLSX.utils.decode_cell(addr).c;
   const next=els(row,'c').find(m=>XLSX.utils.decode_cell(m.getAttribute('r')).c>x);
   row.insertBefore(c,next||null)
  }
  if(style)c.setAttribute('s',style);
  c.replaceChildren();c.removeAttribute('t');
  if(kind==='s'){
   c.setAttribute('t','inlineStr');const is=node('is'),txt=node('t');txt.textContent=String(val);is.append(txt);c.append(is)
  }else{
   if(formula){const f=node('f');f.textContent=formula;c.append(f)}
   const v=node('v');v.textContent=String(val);c.append(v)
  }
 }
 const text=(a,v,s)=>write(a,v,'','s',s);
 const head=xmlRead(zipText(z,'xl/workbook.xml'));
 const printArea=els(head,'definedName').find(n=>n.getAttribute('localSheetId')==='0'&&n.getAttribute('name')==='_xlnm.Print_Area');
 if(printArea&&alpha[7]>=0&&d.rows.some(r=>r.note!==r.initial.note)){
  const area=printArea.textContent.match(/^(.*!\$A\$1:\$)([A-Z]+)(\$\d+)$/);
  if(area&&XLSX.utils.decode_col(area[2])<alpha[7]){
   printArea.textContent=area[1]+col(alpha[7])+area[3];z['xl/workbook.xml']=serialized(head);
   const props=els(doc,'sheetPr')[0]||doc.documentElement.insertBefore(node('sheetPr'),doc.documentElement.firstChild);
   (els(props,'pageSetUpPr')[0]||props.appendChild(node('pageSetUpPr'))).setAttribute('fitToPage','1');
   const setup=els(doc,'pageSetup')[0];
   if(setup){setup.removeAttribute('scale');setup.setAttribute('fitToWidth','1');setup.setAttribute('fitToHeight','0')}
  }
 }
 if(els(head,'sheet')[0].getAttribute('name')!==d.sheet)throw Error('工作表顺序有变化，已停止写回');
 const id=els(head,'sheet')[0].getAttribute('r:id'),ref=els(xmlRead(zipText(z,'xl/_rels/workbook.xml.rels')),'Relationship').find(e=>e.getAttribute('Id')===id);
 if(!ref||!/(?:^|\/)worksheets\/sheet1\.xml$/.test(ref.getAttribute('Target')))throw Error('首表位置不同，请用核价明细');
 const tcell=find(doc,'c',d.cell),totalRow=+d.cell.match(/\d+/)[0],style=tcell.getAttribute('s')||'';
 const height=(n,h)=>{const row=find(doc,'row',n);row.setAttribute('ht',Math.max(h,Number(row.getAttribute('ht'))));row.setAttribute('customHeight',1)};
 const textAt=(j,r,value)=>{if(alpha[j]<0)throw Error('原表缺少对应列，请使用单独清单');text(cell(j,r),value)};
 d.rows.forEach((r,i)=>{
  const j=r.row;
  if(r.next&&r.next!==r.no)write('A'+j,r.next);
  if(r.unit!==r.initial.unit)textAt(2,j,r.unit);
  if(exportSpec(r)!==r.initial.spec){textAt(1,j,exportSpec(r));height(j,52)}
  if(r.note!==r.initial.note){if(els(find(doc,'c',cell(7,j))||doc.createElement('c'),'f').length)throw Error('图片列不可覆盖');textAt(7,j,r.note);height(j,60)}
  if(!r.fixed){
   if(r.q!==r.initial.q){
    const addr=cell(3,j),c=find(doc,'c',addr),old=c&&els(c,'f')[0]?.textContent;
    const f=old&&/^[0-9.()+*/ -]+$/.test(old)&&r.mult!=='1'&&precise(r.initial.q,6)*precise(r.mult,0)===precise(r.q,6)?'('+old+')*'+precise(r.mult,0):'';
    write(addr,decimalText(precise(r.q,6),6),f)
   }
   if(r.price!==r.initial.price)write(cell(4,j),dec(precise(r.price)))
  }
  const f=r.fixed?'':'ROUND('+cell(3,j)+'*'+cell(4,j)+',2)';
  write(r.loc,dec(t.sums[i]),f)
 });
 if(!d.rows.every((r,i)=>r.row===d.rows[0].row+i)||d.rows.at(-1).row!==totalRow-1)throw Error('原表包含间断行或分段小计，禁止直接覆盖');
 write(d.cell,dec(t.base),'SUM('+d.rows[0].loc+':'+d.rows.at(-1).loc+')');
 const qa=cell(3,totalRow),qc=find(doc,'c',qa);
 if(qc&&els(qc,'f')[0]?.textContent==='SUM('+cell(3,d.rows[0].row)+':'+cell(3,totalRow-1)+')'){
  const sum=d.rows.reduce((a,r)=>a+precise(r.q,6),0n);
  els(qc,'v')[0].textContent=decimalText(sum,6)
 }
 if(d.taxFromFile&&d.tax!=='另加')throw Error('原表已有单列税额，不能在保留税额行时切换税费口径');
 if(d.tax==='已含'&&alpha[7]>=0&&qc&&d.checks?.some(x=>x.includes('混合多个'))){
  const addr=cell(7,totalRow),blank=find(doc,'c',addr);
  if(blank&&!blank.childElementCount)text(addr,'含税 '+d.rate+'%｜数量混合单位，分项为准')
 }
 if(d.tax==='另加'){
  const ac=col(alpha[5]);
  for(const n of [totalRow+1,totalRow+2]){
   const row=find(doc,'row',n);
   if(!d.taxFromFile&&(!row||els(row,'v').length||els(row,'is').length||els(row,'f').length))throw Error('原表合计下方没有两行空位，请分开导出税费说明')
  }
  text('A'+totalRow,'未税合计');
  const tax=ac+(totalRow+1);
  text('B'+(totalRow+1),'税额 '+d.rate+'%',style);write(tax,dec(t.vat),'ROUND('+d.cell+'*'+precise(d.rate)+'/10000,2)','n',style);
  text('B'+(totalRow+2),'含税合计',style);write(ac+(totalRow+2),dec(t.gross),d.cell+'+'+tax,'n',style)
 }
 if(d.delivery){
  const sheet=XLSX.read(d.raw,{type:'array',cellHTML:false}).Sheets[d.sheet];
  for(let i=totalRow+1;i<totalRow+25;i++)if(/^交货时间/.test(valueOf(sheet,'B'+i).replace(/^[\d、.\s]+/,'')))text('C'+i,d.delivery)
 }
 z[path]=serialized(doc);return fflate.zipSync(z,{level:3})
}
function ledgerBook(d,t,quote){
 const ws=XLSX.utils.aoa_to_sheet,book=XLSX.utils.book_new();
 const add=(name,grid,widths)=>{
  const sheet=ws(grid);sheet['!cols']=widths.map(w=>({wch:w}));XLSX.utils.book_append_sheet(book,sheet,name);return sheet
 };
 const list=d.rows.map((r,i)=>[r.loc,r.point||'',r.name,exportSpec(r)||'',r.material||'',r.unit||'',r.fixed?'整项':Number(r.q),effectiveInstall(d,r),r.note||'',r.action||'',reviewArea(r),r.paramPage?'技术参数 P'+r.paramPage:d.route?.nodes.find(n=>n.id===r.point)?.page?'方案 P'+d.route.nodes.find(n=>n.id===r.point).page:'']);
 if(!quote){
  add('物料与施工交接',[['原表位置','点位','项目','规格与制作要求','材质','计价单位','计价量','安装口径','原表备注','交接说明','面积参考（非下单尺寸）','核对来源'],...list],[16,11,26,70,34,12,13,21,35,48,64,22]);
  const notes=[['项目',d.title],['客户需求',d.brief],['执行范围',d.basis],['交付时间',d.delivery],['计量说明','报价面积不等于成品件数。以签样、实测及施工图确认单件尺寸。']];
  if(d.route)for(const n of d.route.nodes)notes.push([n.id+' '+n.name,n.check]);
  add('交接说明',notes,[28,100])
 }else{
  const s=add('报价核对',[['位置','项目','规格','单位','数量','单价（元）','金额（元）','说明'],...d.rows.map((r,i)=>[r.loc,r.name,r.spec,r.unit,r.fixed?'':Number(r.q),r.fixed?'':Number(r.price),Number(t.sums[i])/100,r.note||'']),['','合计','','','','',Number(t.base)/100]],[14,25,70,10,13,14,16,42]);
  const end=d.rows.length+2;
  d.rows.forEach((r,i)=>{if(!r.fixed)s['G'+(i+2)].f='ROUND(E'+(i+2)+'*F'+(i+2)+',2)'});
  s['G'+end].f='SUM(G2:G'+(end-1)+')';
  if(d.tax==='另加'){
   XLSX.utils.sheet_add_aoa(s,[['','税额','','','',Number(d.rate)/100,Number(t.vat)/100],['','含税合计','','','','',Number(t.gross)/100]],{origin:'A'+(end+1)});
   s['G'+(end+1)].f='ROUND(G'+end+'*F'+(end+1)+',2)';s['G'+(end+2)].f='G'+end+'+G'+(end+1)
  }
 }
 return new Uint8Array(XLSX.write(book,{type:'array',bookType:'xlsx'}))
}
const encode64=arr=>{let s='';for(let i=0;i<arr.length;i+=32768)s+=String.fromCharCode(...arr.subarray(i,i+32768));return btoa(s)};
const decode64=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
function safeImage(s){return typeof s==='string'&&/^data:image\/(?:jpeg|png|webp);base64,/.test(s)}
async function loadImg(src){if(!safeImage(src))throw Error('需要本地图片');const im=new Image();im.src=src;await im.decode();return im}
function board(width=1800,height=1200){
 const c=Object.assign(document.createElement('canvas'),{width,height}),g=c.getContext('2d');
 g.fillStyle='#fff';g.fillRect(0,0,width,height);
 const label=(s,x,y,sz=30,color='#173e3d',bold=false)=>{g.fillStyle=color;g.font=(bold?'bold ':'')+sz+'px "Microsoft YaHei",sans-serif';g.fillText(s,x,y)};
 const para=(text,x,y,limit,size=31)=>{
  let line='';g.font=size+'px "Microsoft YaHei",sans-serif';
  for(const ch of text){if(ch==='\n'||g.measureText(line+ch).width>limit){label(line,x,y,size);line='';y+=size*1.6}if(ch!=='\n')line+=ch}
  label(line,x,y,size);return y+size*1.6
 };
 async function draw(src,x,y,w,h){
  const im=await loadImg(src),k=Math.min(w/im.width,h/im.height),a=k*im.width,b=k*im.height,l=x+(w-a)/2,t=y+(h-b)/2;
  g.drawImage(im,l,t,a,b);return {x:l,y:t,w:a,h:b}
 }
 return {c,g,label,para,draw,jpg:()=>decode64(c.toDataURL('image/jpeg',.94).split(',')[1])}
}
function isConcept(d){
 return !!(d.plan||d.route||d.ext==='brief'||d.photo||d.brief||d.rows.some(r=>r.picKey))
}
function clientTables(d,f,t,out){
 // Build clean tables rather than hiding the pictures in an existing workbook.
 const groups=new Map((d.route?.nodes||[]).map((n,i)=>[n.id,f.points[i]]));
 const articles=[/KT板画面/,/画面造型喷绘桁架/,/气球固定架/,/\d{1,2}mmPVC造型画面/,/造型背景铁架/,/灯笼/,/喷绘背景\+桁架/,/柱子KT板/,/方案设计/,/灯箱/,/展架/,/背景板/,/易拉宝/,/横幅/,/导视/,/运费/,/安装费/,/舞台/,/喷绘/,/设计费/,/人工费/,/音响/];
 let group=-1;
 const clean=d.rows.map((r,i)=>{
  if(r.picKey)group++;
  const point=groups.get(r.point)||(!d.route&&!r.fixed?f.points[group]:null);
  const name=articles.map(re=>String(r.name).match(re)?.[0]).find(Boolean)||'物料 '+(i+1);
  const spec=[NewConcept.dims(r.spec),+r.mult>1?'共 '+Number(r.mult)+' 套':'',/修改.*印刷文件制作/.test(r.spec)?'含修改和印刷文件制作':'',String(r.spec).match(/\d+\s*块/)?.[0]].filter(Boolean).join('　');
  return {point:point?.id||'共同费用',name,spec,unit:r.fixed?'整项':/^(个|套|㎡|平方|平方米|米|项|块|张|组|台|条|件|次|天|人|m2|m²)$/.test(r.unit)?r.unit:'待核',q:r.fixed?1:Number(r.q),price:r.fixed?Number(t.sums[i])/100:Number(r.price)}
 });
 for(const priced of [false,true]){
  const grid=[[f.name,priced?'报价测算':'物料清单',ready(d).length?'待核对':'已复核'],['点位','项目','规格参考','计价单位','计价量',...(priced?['单价（元）','金额（元）']:[])],
   ...clean.map((r,i)=>[r.point,r.name,r.spec,r.unit,r.q,...(priced?[r.price,Number(t.sums[i])/100]:[])])];
  const end=grid.length;
  if(priced){
   grid.push(['',d.tax==='另加'?'未税合计':d.tax==='已含'?'含税合计':'明细合计','','','','',Number(t.base)/100]);
   if(d.tax==='另加')grid.push(['','税额','','','',Number(d.rate)/100,Number(t.vat)/100],['','含税合计','','','','',Number(t.gross)/100])
  }
  grid.push(['','尺寸及安装条件以复测和签样为准，计价量不等于成品件数。']);
  const b=XLSX.utils.book_new(),s=XLSX.utils.aoa_to_sheet(grid);
  s['!cols']=[{wch:26},{wch:25},{wch:56},{wch:13},{wch:13},{wch:15},{wch:18}];
  if(priced){
   for(let i=3;i<=end;i++)s['G'+i].f='ROUND(E'+i+'*F'+i+',2)';
   s['G'+(end+1)].f='SUM(G3:G'+end+')';
   if(d.tax==='另加'){
    s['F'+(end+2)].z='0.##%';s['G'+(end+2)].f='ROUND(G'+(end+1)+'*F'+(end+2)+',2)';
    s['G'+(end+3)].f='G'+(end+1)+'+G'+(end+2)
   }
  }
  XLSX.utils.book_append_sheet(b,s,priced?'报价':'清单');
  out[priced?'05-报价测算.xlsx':'04-物料清单.xlsx']=new Uint8Array(XLSX.write(b,{type:'array',bookType:'xlsx'}))
 }
}
function reviewText(d,t){
 const result=[d.title,d.file,'原合计 '+d.total+'　原明细复算 '+d.before+'　当前计价 '+dec(t.base)+' 元',d.tax==='未定'?'税额未另计，按原单口径':d.tax+'税 '+d.rate+'%　税额 '+dec(t.vat)+' 元　含税 '+dec(t.gross)+' 元',d.basis,d.delivery,'','原表提示',...flags(d),'','逐行核对'];
 for(const [i,r] of d.rows.entries())result.push([r.loc,r.name,r.spec,r.material,r.note,reviewArea(r),r.initial?.amount+' → '+dec(t.sums[i])+' 元',effectiveInstall(d,r),safety(r),r.action].filter(Boolean).join('　'));
 result.push('','当前复核',...ready(d),...liveIssues(d),d.acceptDifference?'负责人选择保留差异':'',d.customerNote||'');
 return result.join('\r\n')
}
function saveFile(raw,name){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([raw]));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
function projectJSON(d){return JSON.stringify({...d,raw:encode64(d.raw),format:'field-2'})}
function handoff(d){
 const route=structuredClone(d.route);
 route.title=d.title;route.memo=d.basis;route.questions=[];
 route.rate=d.tax==='另加'?d.rate:'';
 route.rows=d.rows.map(r=>{
  const prev=route.rows.find(a=>a.loc===r.loc&&a.name===r.name)||{};
  return {...prev,...r,press:prev.press??r.press,amount:dec(lineValue(r)),point:r.point||'ALL',note:[r.note,r.action].filter(Boolean).join(' '),scope:'计入',
   process:r.action||prev.process||''}
 });
 delete route.audit;
 for(const n of route.nodes){
  const grouped=route.rows.filter(r=>r.point===n.id);
  n.note=grouped.map(r=>r.action).filter(Boolean).join(' ');
  if(d.manual&&n.note){n.ask='按确认记录复核现场条件及签样。'+n.note;n.conflict=false}
 }
 return route
}
async function produce(d,internal=false){
 const t=rollup(d),out={};
 if(isConcept(d)&&!internal){
  const f=NewConcept.facts(d);
  if(d.rows.length)clientTables(d,f,t,out);
  await NewConcept.renderPDF(NewConcept.draw(f),out);
  return out
 }
 if(d.ext==='xlsx')out['05-报价修订.xlsx']=excelOut(d,t);
 if(d.ext==='docx')out['05-报价修订.docx']=wordOut(d,t);
 if(d.ext==='pdf')out['合同原件.pdf']=d.raw.slice();
 if(d.rows.length){
  if(!['xlsx','docx'].includes(d.ext)||d.tax==='另加'&&d.ext==='docx')out['05-报价复核.xlsx']=ledgerBook(d,t,true);
  out['04-物料清单.xlsx']=ledgerBook(d,t,false)
 }
 if(d.plan)out['原始布置方案.pdf']=decode64(d.plan.source);
 if(d.route&&d.rows.length&&(!d.plan||d.plan.groups.every(g=>g.pin&&g.page)))out['内部点位交接.json']=utf(JSON.stringify(handoff(d)));
 out['内部核对记录.txt']=utf('\ufeff'+reviewText(d,t));
 return out
}
