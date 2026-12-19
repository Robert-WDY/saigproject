"use strict";
/* Read only. Files never leave this worker. No external URLs or formula execution. */
importScripts("vendor/xlsx.full.min.js");
function csvRows(bytes){
 let text;try{text=new TextDecoder("utf-8",{fatal:true}).decode(bytes)}catch{text=new TextDecoder("gb18030",{fatal:true}).decode(bytes)}
 text=text.replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n");
 const delim=text.split("\n")[0].includes("\t")?"\t":",";
 let rows=[],row=[],item="",quoted=false,closed=false;
 function cell(){row.push(item);item="";closed=false}
 for(let n=0;n<text.length;n++){
  const c=text[n];
  if(quoted){
    if(c==='"'){if(text[n+1]==='"'){item+='"';n++}else{quoted=false;closed=true}}
    else item+=c;continue
  }
  if(c===delim)cell();
  else if(c==="\n"){cell();rows.push(row);row=[]}
  else if(c==='"'&&!item&&!closed)quoted=true;
  else if(c==='"'||closed)throw Error("引号格式错误，请重新导出 CSV");
  else item+=c;
  if(row.length>100||rows.length>3000||item.length>2000)throw Error("表格过大，请只保留本项目区域")
 }
 if(quoted)throw Error("存在未闭合的引号");
 if(row.length||item||closed){cell();rows.push(row)}
 return rows
}
self.onmessage=({data:{file,kind,reference,reuse,display}})=>{
 try{
  const bytes=new Uint8Array(file);
  if(bytes.length>12*1024*1024)throw Error("文件过大，选择 12 MB 以内的表格");
  if(kind==="ledger"){
   importScripts("ledger.js");
   const sheets=xread(file,reuse),baseline=reference?xread(reference,reuse):null;
   const delta=baseline?xcompare(sheets,baseline):[];
   if(!sheets.some(s=>s.rows.length))throw Error("未识别出报价明细，请检查物料、数量和单价表头");
   if(sheets.some(s=>Object.values(s.header).length&&s.rows.some(r=>Object.values(r.values).some(v=>v.length>500))))throw Error("单元格过长，请仅保留报价区域");
   postMessage({sheets,delta,hasBase:!!baseline});
   return
  }
  if(kind==='csv'){postMessage({data:csvRows(bytes)});return}
  const book=XLSX.read(bytes,{type:"array",cellFormula:true,cellHTML:false,bookVBA:false,cellText:true,sheetRows:3002});
  if(book.SheetNames.length!==1)throw Error("请仅保留一张待核对的工作表");
  const sheet=book.Sheets[book.SheetNames[0]];
  if(!sheet["!ref"])throw Error("工作表为空");
  const range=XLSX.utils.decode_range(sheet["!fullref"]||sheet["!ref"]);
  if(range.e.r>=3000||range.e.c>99)throw Error("工作表超出 3000 行或 100 列，请只保留报价区域");
  let count=0;
  for(const [key,c] of Object.entries(sheet)){
   if(key.startsWith('!'))continue;
   if(c.f){count++;if(c.v==null||c.t==='e')throw Error(key+" 公式没有有效的保存值，请在 Excel 重算并保存")}
   if(c.t==='e')throw Error(key+" 单元格含公式错误");
  }
  const data=XLSX.utils.sheet_to_json(sheet,{header:1,defval:"",raw:!display,blankrows:true,range:0});
  for(let r=0;r<data.length;r++)for(let j=0;j<data[r].length;j++){
   const cell=sheet[XLSX.utils.encode_cell({r,c:j})];if(cell?.w?.endsWith("%"))data[r][j]=cell.w
  }
  postMessage({data,count})
 }catch(err){postMessage({error:err.message||"表格未能读取，请使用导出的模板"})}
};
