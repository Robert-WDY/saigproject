"use strict";
const addr=(r,c)=>XLSX.utils.encode_cell({r:r-1,c});
function openBook(bytes){
 const book=XLSX.read(bytes,{type:"array",cellFormula:true,cellHTML:false,cellText:false,sheetStubs:true});
 if(book.SheetNames.length>40)throw Error('请拆分为 40 张表以内');
 return book.SheetNames.map((name,i)=>{
  const sheet=book.Sheets[name],grid=excelRows(sheet),cells=[],byAddr={};
  for(const {n,row} of grid)row.forEach((c,j)=>{
   const ref=addr(n,j),item=sheet[ref];
   if(item&&item.t!=='z'){
    const field={ref,text:String(item.v??''),original:String(item.v??''),formula:item.f||'',num:item.t==='n',p:i,score:100};
    cells.push(field);byAddr[ref]=field
   }
  });
  return {name,sheet,cells,byAddr,index:i}
 })
}
// Recompute only explicit, same-sheet products and contiguous sums. Do not run workbook code.
function refreshSheet(p){
 const {sheet,byAddr}=p,active=new Set(),done=new Set();
 p.unsupported=0;
 function value(ref){
  const c=byAddr[ref];
  if(!c)return null;
  if(!c.formula)return c.num?Number(c.text):null;
  if(active.has(ref))return null;
  if(done.has(ref))return c.stale?null:Number(c.text);
  active.add(ref);
  const s=c.formula.replace(/[$\s]/g,'').toUpperCase(),m=s.match(/^SUM\(([A-Z]+)(\d+):\1(\d+)\)$/);
  let v=null;
  if(m&&+m[3]>=+m[2]&&+m[3]-m[2]<=6000){
   v=0;
   for(let i=+m[2];i<=+m[3];i++){
    const a=value(m[1]+i);
    if(a===null){v=null;break}v+=a
   }
  }else if(/^[A-Z]+\d+(\*[A-Z]+\d+)+$/.test(s)){
   const a=s.split('*').map(value);if(!a.includes(null))v=a.reduce((a,b)=>a*b,1)
  }
  active.delete(ref);done.add(ref);
  c.stale=v===null||!Number.isFinite(v);
  if(c.stale){p.unsupported++;return null}
  c.text=String(+v.toPrecision(15));sheet[ref].v=Number(c.text);return Number(c.text)
 }
 const changed=p.cells.some(c=>!c.formula&&c.original!==c.text);
 for(const c of p.cells)if(!c.formula)sheet[c.ref].v=c.num?Number(c.text):c.text;
 for(const c of p.cells)if(c.formula){
  if(changed)value(c.ref);
  else {c.text=c.original;sheet[c.ref].v=c.original===''?undefined:Number(c.original)}
 }
}
function bookAudit(p){
 refreshSheet(p);
 const a=xaudit(p.name,p.sheet,true),cell=(field,n)=>p.byAddr[(a.header[field]||'').replace(/\d+$/,n)];
 for(const r of a.rows){
  const cols=['qty','price','amount'].map(f=>cell(f,r.n));
  p.rows.push({loc:p.name+' · 第 '+r.n+' 行',name:[r.values.site,r.values.item,r.values.spec].filter(Boolean).join(' '),cols,anchor:cols[2]||cols[0]||cell('item',r.n),amount:r.orig,expected:r.expected})
 }
 for(const issue of a.issues)flag(issue.msg,p.byAddr[issue.cell]||cell(issue.f,issue.n)||p.cells.find(c=>c.ref.match(/\d+/)[0]==issue.n),p.name+' · '+issue.cell);
 if(p.unsupported)flag('有 '+p.unsupported+' 个复杂公式，缓存未重算，请在 Excel 中刷新后复核',p.cells.find(c=>c.stale),p.name);
 p.notes=a.notes;p.total=a.reported;
}
function excelCopy(){
 if(!/\.xlsx$/i.test(state.file.name))throw Error("旧版 XLS 请先在 Excel 中另存为 XLSX");
 let size=0,entries=fflate.unzipSync(state.bytes,{filter(e){size+=e.originalSize;if(size>120e6)throw Error("解压后超过 120 MB");return true}});
 if(Object.keys(entries).some(k=>/vbaProject|_xmlsignatures/i.test(k)))throw Error("含宏或签名的工作簿只提供核对表");
 const doc=path=>{
  if(!entries[path])throw Error("工作表部件缺失，请另存为标准 XLSX");
  const d=new DOMParser().parseFromString(fflate.strFromU8(entries[path]),'application/xml');
  if(d.querySelector('parsererror'))throw Error('无法安全修改该工作簿');return d
 },all=(d,k)=>Array.from(d.getElementsByTagNameNS('*',k)),write=(path,d)=>entries[path]=fflate.strToU8(new XMLSerializer().serializeToString(d));
 const wb=doc("xl/workbook.xml"),rels=all(doc("xl/_rels/workbook.xml.rels"),"Relationship");
 let changed=false;
 for(const p of state.pages){
  const edits=p.cells.filter(c=>c.original!==c.text);
  if(!edits.length)continue;
  changed=true;
  const id=all(wb,'sheet')[p.index].getAttribute("r:id"),rel=rels.find(r=>r.getAttribute("Id")===id);
  const path=new URL(rel.getAttribute("Target"),"https://local/xl/workbook.xml").pathname.slice(1),sheet=doc(path);
  if(all(sheet,"sheetProtection").some(e=>/^(1|true)$/i.test(e.getAttribute('sheet'))))throw Error("原表有保护，请联系制表人，或导出核对表");
  const nodes=new Map(all(sheet,'c').map(el=>[el.getAttribute('r'),el]));
  for(const c of edits){
   const node=nodes.get(c.ref);
   if(!node)throw Error("无法定位 "+c.ref);
   const create=t=>sheet.createElementNS(node.namespaceURI,t);
   if(c.num||c.formula){
    let v=all(node,'v')[0];if(!v)node.appendChild(v=create('v'));v.textContent=c.text
   }else{
    node.setAttribute("t","inlineStr");
    const is=create("is"),t=create("t");t.textContent=c.text;t.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve');is.append(t);node.replaceChildren(is)
   }
  }
  write(path,sheet)
 }
 if(!changed)throw Error("尚未修改单元格。请在左侧选择原值修改，或导出核对表。");
 const calc=all(wb,'calcPr')[0];if(calc){calc.setAttribute("fullCalcOnLoad","1");write('xl/workbook.xml',wb)}
 return fflate.zipSync(entries,{level:5})
}
