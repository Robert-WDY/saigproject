const allFields=Object.keys(labels);
const header=['表名',...Object.values(labels)];
function validateFile(data){
 if(!data?.bill||Array.isArray(data.bill))throw Error('缺少原单汇总');
 const result={};
 for(const tab of Object.keys(layout)){
   const a=tab==='bill'?[data.bill]:data[tab];
   if(!Array.isArray(a)||a.length>1000)throw Error(names[tab]+'格式错误或超过 1000 行');
   const rows=a.map((r,i)=>Object.fromEntries(layout[tab].map(f=>{
     if(typeof r?.[f]!=='string'||r[f].length>300)throw Error(names[tab]+'第 '+(i+1)+' 行需要文本字段「'+labels[f]+'」，最多 300 字');
     return [f,r[f].trim()];
   })));
   result[tab]=tab==='bill'?rows[0]:rows;
 }
 return result;
}
function csv(d){
 const a=[header];
 for(const t of ['bill','lines','needs','prices']){
   for(const r of t==='bill'?[d.bill]:d[t])a.push([names[t],...allFields.map(f=>r[f]??'')]);
 }
 return '\ufeff'+a.map(row=>row.map(s=>{
   if(/^[\s\u0000-\u001f]*[=+@-]/.test(s.normalize('NFKC')))throw Error('存在公式起始符，请修改后导出 CSV 或保存 JSON');
   return '"'+s.replaceAll('"','""')+'"';
 }).join(',')).join('\r\n');
}
function parseCSV(s){
 const rows=[];let row=[],str='',q=false,closed=false;
 s=s.replace(/^\ufeff/,'').replace(/\r\n?/g,'\n')+'\n';
 for(let i=0;i<s.length;i++){
   const c=s[i];
   if(closed&&c!==','&&c!=='\n')throw Error('CSV 闭引号后只能接逗号或换行');
   if(c==='"'){
     if(!q&&str)throw Error('CSV 字段内的双引号需要转义');
     if(q&&s[i+1]==='"'){str+='"';i++}else {closed=q;q=!q}
   }else if(!q&&(c===','||c==='\n')){
     row.push(str.trim());str='';closed=false;
     if(c==='\n'){if(row.some(Boolean))rows.push(row);row=[]}
   }else str+=c;
 }
 if(q||JSON.stringify(rows.shift())!==JSON.stringify(header))throw Error('请用本工具导出的 UTF-8 CSV 模板，保留表头与列顺序');
 const d={lines:[],needs:[],prices:[]};
 for(const [i,cells] of rows.entries()){
   const t=Object.keys(names).find(k=>names[k]===cells[0]);
   if(!t||cells.length!==header.length||t==='bill'&&d.bill)throw Error('第 '+(i+2)+' 行表名、列数错误或重复汇总');
   const r=Object.fromEntries(layout[t].map(f=>[f,cells[allFields.indexOf(f)+1]]));
   if(t==='bill')d.bill=r;else d[t].push(r);
 }
 return validateFile(d);
}
function download(s,ext){
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([s],{type:ext==='csv'?'text/csv;charset=utf-8':'application/json'}));
 a.download='报价核对.'+ext;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
