// Synthetic Excel fixtures for offline demonstrations. No real quotation data.
const fs=require('node:fs'),assert=require('node:assert/strict');
process.chdir(__dirname+'/..');
const XLSX=require('../vendor/xlsx.full.min.js');
const {xread,xcompare}=Function('XLSX',fs.readFileSync('src/engine.js','utf8')+'\n'+fs.readFileSync('src/excel.js','utf8')+';return {xread,xcompare}')(XLSX);
function make(changed,bookType='xlsx'){
 const wb=XLSX.utils.book_new();
 const rows=[
 ['夏日阅读节 · 两站物料模拟报价'],
 ['点位','项目名称','数量','单位','次数','单价','小计','备注'],
 ['舞台','屏幕',1,'套',changed?1:2,800,1600],
 ['入口','指示架',changed?3:4,'个',2,50,400],
 ['服务区','桌椅',2,'套',2,changed?190:90,360],
 ['舞台','背景布',1,'块',2,400,changed?540:400,'重复使用'],
 ['出口','展架',2,'套',1,70,140],
 ['合计',null,null,null,null,null,2900]];
 if(changed)rows.splice(6,1);
 const t=XLSX.utils.aoa_to_sheet(rows);
 t['!merges']=[XLSX.utils.decode_range('A1:H1')];
 XLSX.utils.book_append_sheet(wb,t,'展陈');
 XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([
 ['物料','宽(cm)','高(cm)','单位','数量','单价','金额'],
 ['KT板',120,240,'㎡',2,25,144],['合计',null,null,null,null,null,144],
 ['大写','人民币壹佰肆拾肆元整']]),'画面');
 return XLSX.write(wb,{bookType,type:'buffer'});
}
for(const type of ['xls','xlsx']){
 const original=make(false,type),modified=make(true,type);
 const a=xread(original),b=xread(modified);
 assert.equal(a[0].sum,290000);assert.equal(a[1].sum,14400);
 assert(!a.some(s=>s.issues.length));
 assert.deepEqual(xcompare(b,a).map(v=>v.f||v.kind).sort(),['amount','missing','price','qty','times']);
 if(type==='xlsx'){
   fs.writeFileSync('samples/07-阅读节基准.xlsx',original);
   fs.writeFileSync('samples/08-阅读节五改.xlsx',modified);
 }
 console.log('PASS',type,'2 sheets, merged title, cm area, reuse, physical deletion, 5 edits');
}
assert.throws(()=>xread(Buffer.from('not excel')));
console.log('PASS invalid file');
