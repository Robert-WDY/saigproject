'use strict';
// Monetary arithmetic: read decimal strings once. BigInt stores mm, 10⁻⁶ m², fen, and 1/100 percent.
function scaled(v,n=2){
 let s=String(v??'').normalize('NFKC').trim().replace(/^[¥￥]\s*/,'').replace(/^\./,'0.');
 if(s.includes('.'))s=s.replace(/0+$/,'').replace(/\.$/,'');
 return fixed(s,n)
}
function precise(v,n=2,label='数字'){
 const x=scaled(v,n);
 if(x===null)throw Error(label+'须为非负数，最多 '+n+' 位小数');
 return x
}
const fen=x=>Number(precise(x)),cash=x=>money(BigInt(x)),words=x=>'人民币'+upper(BigInt(x));
function sameDecimal(x,y,n=2){const a=scaled(x,n),b=scaled(y,n);return a!==null&&a===b}
function decimalText(x,n){
 const s=x.toString().padStart(n+1,'0');return n?(s.slice(0,-n)+'.'+s.slice(-n)).replace(/0+$/,'').replace(/\.$/,''):s
}
function billRow(r){
 const area=/^(?:㎡|平方米|m2|m²|平米)$/i.test(r.unit),q=precise(r.q,0,r.id+' 件数');
 const m=area?precise(r.w,3,r.id+' 宽')*precise(r.h,3,r.id+' 高')*q:q*1000000n;
 if(!m||m>maxFen)throw Error(r.id+' 计价量为零或超出范围，请核对宽、高、件数和单位');
 const price=r.price===null||r.price===undefined||r.price===''?null:precise(r.price,2,r.id+' 单价');
 const sub=price===null?null:round(m*price,1000000n);
 if(sub!==null&&sub>maxFen)throw Error(r.id+' 金额过大');
 return {...r,area,measure:decimalText(m,6),sub:sub===null?null:Number(sub)}
}
function billTotals(list,rate){
 const net=list.reduce((sum,r)=>sum+BigInt(r.sub??0),0n),pct=precise(rate,2,'税率');
 if(pct>10000n)throw Error('税率不能大于 100%');
 const vat=round(net*pct,10000n),gross=net+vat;
 if(gross>maxFen)throw Error('金额超出大写支持范围');
 return {net:Number(net),vat:Number(vat),gross:Number(gross),cap:words(gross)}
}
function summaryStrings(t,rate){
 return {net:dec(BigInt(t.net)),vat:dec(BigInt(t.vat)),gross:dec(BigInt(t.gross)),cap:t.cap,rate:String(rate)}
}
const QUOTE_LABELS={quote:'报价单',price:'价格表',point:'点位清单'};
const totalKeys={net:'不含税合计',rate:'税率%',vat:'税额',gross:'含税总价',cap:'人民币大写'};
function csvMatrix(raw){
 const arr=[];let row=[],cell='',inside=false;
 raw=raw.replace(/^\ufeff/,'').replace(/\r\n?/g,'\n')+'\n';
 for(let i=0;i<raw.length;i++){
  const c=raw[i];
  if(c==='"'){
   if(inside&&raw[i+1]==='"'){cell+='"';i++}
   else inside=!inside
  }else if(!inside&&(c===','||c==='\n')){
   row.push(cell.trim());cell='';
   if(c==='\n'){arr.push(row);row=[]}
  }else cell+=c
 }
 if(inside)throw Error('CSV 引号没有闭合');
 return arr
}
const normQuote=x=>String(x??'').normalize('NFKC').trim().replace(/[\s:：]/g,'');
const priceUnit=x=>/^(平方米|平米|m2|m²|㎡)$/i.test(normQuote(x))?'㎡':normQuote(x);
const pointId=x=>normQuote(x).toUpperCase();
const columnsAB={
 id:['编号','点位编号','物料编号','点位编码','项目编号','编码','序号','id','ID'],
 name:['名称','物料名','点位或物料','点位/物料名称','点位名称','品名','物料名称','项目名称','点位/物料','物料'],
 material:['材质工艺','工艺','材质','材料','材质与工艺'],where:['点位','位置','安装位置','地点','点位位置'],art:['印件','印刷关联','印刷编号'],
 w:['宽m','宽(m)','宽','宽度','长(m)','长','宽度(m)'],h:['高或深m','高(m)','高','高m','高度','高度(m)'],q:['件数','数量','个数','套数','需求数量'],
 measure:['计价量','计价数量','面积','面积/数量','用量','面积(㎡)','计价面积','计费量'],
 unit:['单位','计价单位'],price:['未税单价','单价(元)','单价','标准单价','单价表','目录价','不含税单价','单价(未税)'],
 sub:['未税小计','小计(元)','小计','合计(元)','金额','行小计','金额(元)','不含税金额'],rate:['税率%','税率(%)','税率','税点']
};
const summaryAliases={net:['不含税合计','不含税小计','未税合计','未税小计','不含税总额'],rate:columnsAB.rate,vat:['税额','税金','增值税额'],gross:['含税总价','含税总额','含税合计','价税合计','含税总计'],cap:['人民币大写','大写','大写金额','金额大写','含税总价大写']};
const colKey=(dict,t)=>Object.keys(dict).find(k=>dict[k].some(v=>normQuote(v)===normQuote(t)));
function toRate(x){
 const t=normQuote(x);return t.endsWith('%')?t.slice(0,-1):t
}
function findTable(grid){
 for(let j=0;j<Math.min(grid.length,30);j++){
  const cols={};
  (grid[j]||[]).forEach((v,i)=>{const k=colKey(columnsAB,v);if(k&&cols[k]===undefined)cols[k]=i});
  if(cols.id===undefined)continue;
  const has=(...a)=>a.every(k=>cols[k]!==undefined);
  if(has('price','sub','measure'))return {type:'quote',j,cols};
  if(has('price','unit'))return {type:'price',j,cols};
  if(has('name','q'))return {type:'point',j,cols}
 }
 return null
}
function parseTableAB(src){
 const {type,j,cols}=findTable(src.grid)||{};
 if(!type)throw Error('表头不匹配。请使用下载的三表模板，按“编号”逐行填写。');
 const book={type,source:src.source,index:src.index,cols,items:[],summary:{},cells:{},raw:src.raw,hasFormulas:!!src.grid.formulas};
 const seen=new Set(),rates=new Set();
 const fail=(i,message)=>{throw Error(src.source+' 第 '+(i+1)+' 行 · '+message)};
 for(let i=j+1;i<src.grid.length;i++){
  const row=src.grid[i]||[],cleaned=row.map(v=>String(v??'').trim()),keyIdx=cleaned.findIndex(Boolean);
  if(keyIdx<0)continue;
  const get=k=>cleaned[cols[k]]??'';
  const sk=colKey(summaryAliases,cleaned[keyIdx]);
  if(type==='quote'&&sk){
   if(book.cells[sk])fail(i,'发现重复汇总项 '+totalKeys[sk]);
   const v=cleaned.findIndex((x,n)=>n>keyIdx&&x!=='');
   const val=v<0?'':cleaned[v];if(sk==='rate')book.percentRate=val.endsWith('%');book.summary[sk]=sk==='rate'?toRate(val):val;
   book.cells[sk]={row:i+1,col:v};continue
  }
  if(type==='quote'&&cleaned[keyIdx]==='追加需求'&&cleaned[keyIdx+1]==='P07'){book.legacyExtra=true;continue}
  const id=pointId(get('id'));
  if(!/^[\p{L}\d][\p{L}\d._/-]{0,39}$/u.test(id))fail(i,'缺少有效编号，无法按点位匹配');
  if(seen.has(id))fail(i,'编号 '+id+' 重复，请先拆分明细编号');
  seen.add(id);
  const item={id,row:i+1};
  for(const k of ['name','material','where','art','w','h','q','unit','measure','price','sub'])item[k]=get(k);
  item.unit=priceUnit(item.unit);
  if(type==='point'){
   if(!item.name||!scaled(item.q,0))fail(i,id+' 名称或件数无效');
   if([item.w,item.h].some(x=>x!==''&&scaled(x,3)===null))fail(i,'尺寸请填米，最多 3 位小数')
  }else if(type==='price'){
   if(!item.unit)fail(i,'请填写计价单位');
   if(item.price!==''&&scaled(item.price,2)===null)fail(i,'未税单价无效');
   if(get('rate')!==''){
    const rate=scaled(toRate(get('rate')));
    if(rate===null||rate>10000n)fail(i,'税率应为 0–100 之间的百分数');
    rates.add(decimalText(rate,2))
   }
  }else item.keep=true;
  book.items.push(item)
 }
 if(rates.size>1)throw Error('价格表中有不同的税率，请按同一税率分单核算。');
 book.rate=[...rates][0];
 if(!book.items.length)throw Error(src.source+' 无有效明细');
 if(book.items.length>600)throw Error('单表请保留 600 条以内的明细');
 return book
}
function readSheetAB(sheet){
 const range=XLSX.utils.decode_range(sheet['!ref']||'A1');
 if(range.e.r>3000||range.e.c>150)throw Error('请仅保留三表的数据区域后再导入');
 const grid=[];
 for(let i=0;i<=range.e.r;i++){
  const row=[];
  for(let j=0;j<=range.e.c;j++){
   const cell=sheet[XLSX.utils.encode_cell({r:i,c:j})];
   if(cell?.f)grid.formulas=true;
   if(cell?.f&&cell.v==null)throw Error('公式没有保存结果，请在 Excel 重算并保存后导入');
   const v=cell?.v;
   if(cell?.t==='n'&&cell.z?.includes('%')){
    const decVal=scaled(String(v),6);
    row.push(decVal===null?String(v):decimalText(decVal,4)+'%')
   }else row.push(String(v??''))
  }
  grid.push(row)
 }
 return grid
}
async function loadTablesAB(file,wanted){
 if(!file||!/\.(csv|xlsx|xls)$/i.test(file.name)||file.size>8e6)throw Error('请选择 8 MB 内的 CSV、XLS 或 XLSX');
 const raw=new Uint8Array(await file.arrayBuffer()),xlsx=/\.xlsx$/i.test(file.name);
 let sheets;
 if(/\.csv$/i.test(file.name)){
  let s;try{s=new TextDecoder('utf-8',{fatal:true}).decode(raw)}catch{s=new TextDecoder('gb18030').decode(raw)}
  sheets=[{grid:csvMatrix(s),source:file.name}]
 }else{
  if(xlsx){
   let size=0;fflate.unzipSync(raw,{filter(e){if((size+=e.originalSize)>35e6)throw Error('工作簿解压后过大');return false}})
  }
  const book=XLSX.read(raw,{type:'array',cellNF:true,cellHTML:false,cellFormula:true,cellText:false,sheetStubs:true});
  if(book.SheetNames.length>12)throw Error('请仅保留报价、价格和点位表');
  sheets=book.SheetNames.map((n,index)=>({grid:readSheetAB(book.Sheets[n]),source:file.name+' / '+n,index,raw:xlsx?raw:null}))
 }
 const pick=sheets.filter(s=>{const typ=findTable(s.grid)?.type;return typ&&(!wanted||wanted===typ)});
 if(!pick.length)throw Error(file.name+' 未找到'+(QUOTE_LABELS[wanted]||'报价、价格或点位')+'表头，请对照三表模板。');
 return pick.map(parseTableAB)
}
