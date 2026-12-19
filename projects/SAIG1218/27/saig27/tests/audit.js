const fs=require('node:fs'),assert=require('node:assert/strict');
process.chdir(__dirname+'/..');
const {example,audit,csv,parseCSV}=Function(['data','engine','io'].map(n=>fs.readFileSync('src/'+n+'.js','utf8')).join('\n')+';return {example,audit,csv,parseCSV}')();
const clean=()=>JSON.parse(fs.readFileSync('samples/07-冬日展台对照.json','utf8'));
const original=audit(clean());
assert.deepEqual(original.issues,[]);
assert.deepEqual([original.net,original.tax,original.total],[28298n,2038n,30336n]);
assert.deepEqual(original.rows.map(v=>[v.count,v.tax,v.total]),[['12',738n,13038n],['7',1300n,11298n],['3',0n,6000n]]);
console.log('PASS independent 3-line mixed order, net/tax/total 282.98/20.38/303.36');
for (const [d,index,expected] of [[clean(),0,'12 ㎡'],[clean(),1,'7 米'],[example(1),1,'5.76 ㎡']]){
 d.lines.splice(index,1);
 assert.ok(audit(d).issues.find(v=>v.code==='missing').detail.endsWith('共 '+expected));
}
console.log('PASS missing area and length labels');
const s=csv(clean());
assert.deepEqual(parseCSV(s),clean());
for(const malformed of ['"10".25','10"."25','"10.25"x'])assert.throws(()=>parseCSV(s.replace('"10.25"',malformed)),/CSV/);
console.log('PASS reject 3 malformed CSV price fields');
