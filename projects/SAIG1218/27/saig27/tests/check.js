const fs=require('node:fs'),assert=require('node:assert/strict');
process.chdir(__dirname+'/..');
const {example,compute,upper,audit,parseCSV,csv,validateFile,fromNeed}=Function(
 ['data','engine','io'].map(f=>fs.readFileSync('src/'+f+'.js','utf8')).join('\n')+'; return {example,compute,upper,audit,parseCSV,csv,validateFile,fromNeed}')();
let pass=0;
function check(name,fn){fn();console.log('PASS',++pass,name)}
const clean=()=>example(1);
function verify(i,net,tax,total,words,errors=[]){
 const a=audit(example(i));
 assert.deepEqual([a.net,a.tax,a.total,upper(a.total)],[net,tax,total,words]);
 assert.deepEqual(a.issues.map(e=>e.code).sort(),errors.sort());
}
check('公开明细 6 行两场',()=>verify(2,1816000n,18160n,1834160n,'壹万捌仟叁佰肆拾壹元陆角整'));
check('模拟市集 无误报',()=>verify(1,169134n,11251n,180385n,'壹仟捌佰零叁元捌角伍分'));
check('五处错误和四条联动',()=>verify(0,533950n,31518n,565468n,'伍仟陆佰伍拾肆元陆角捌分',['price','amount','amount','rate','qty','missing','words','tax','total']));
check('总价相同的错位和重复',()=>verify(3,169134n,11251n,180385n,'壹仟捌佰零叁元捌角伍分',['amount','amount','extra','unit','missing','duplicate']));
for(const [name,fn,code] of [
 ['报价场次少乘',d=>d.lines[0].times='1','times'],
 ['税额差一分',d=>d.bill.tax='181.61','tax'],
 ['报价总额差一分',d=>d.bill.total='18341.61','total'],
 ['空大写',d=>d.bill.words='','words'],
 ['金额单位写万',d=>d.bill.words=d.bill.words.replace('元','万'),'words'],
 ['大写与小写同步写错',d=>Object.assign(d.bill,{total:'10',words:'壹拾元整'}),'total'],
 ['错价',d=>d.lines[1].price='24','price'],
 ['漏项',d=>d.lines.splice(0,1),'missing'],
 ['单价含税误填',d=>d.lines[2].mode='含税','mode'],
 ['单价空白',d=>d.lines[1].price='','price'],
 ['错税率',d=>d.lines[0].rate='0','rate'],
 ['空税率',d=>d.lines[0].rate='','rate'],
 ['空点位表',d=>d.needs=[],'empty'],
 ['缺价表',d=>d.prices=[],'noPrice'],
 ['负数量',d=>d.lines[2].qty='-1','qty'],
 ['数量 0',d=>d.lines[2].qty='0','qty'],
 ['单价三位小数',d=>d.lines[0].price='4.001','price'],
 ['重复价格',d=>d.prices.push(d.prices[1]),'repeat'],
 ['重复点位',d=>d.needs.push(d.needs[1]),'repeat'],
 ['多报',d=>d.lines.push({...d.lines[0],site:'入口'}),'extra'],
 ['原行额缺失',d=>d.lines[1].amount='','amount'],
 ['未定义单位',d=>d.lines[1].unit='','unit'],
 ['数量小数',d=>d.lines[1].qty='1.2','qty'],
 ['非法场次',d=>d.lines[1].times='2e1','times'],
 ['数字分组错误',d=>d.bill.total='18,34,1.60','total']
])check(name,()=>{const d=example(2);fn(d);const r=audit(d);assert(r.issues.some(e=>e.code===code));if(name==='大写与小写同步写错')assert(!r.issues.some(e=>e.code==='words'))});
check('毫米厘米转换',()=>{const d=clean();Object.assign(d.lines[1],{w:'1200',h:'2400',scale:'mm',unit:'平方米'});assert.equal(audit(d).issues.length,0)});
check('非重复拆单',()=>{const d=clean();d.lines[4].qty='1';d.lines[4].amount='56';d.lines.push({...d.lines[4],qty:'3',amount:'168'});assert.deepEqual(audit(d).issues,[])});
check('同材两点正常',()=>{const d=clean();d.needs[2].qty=d.lines[2].qty='1';d.lines[2].amount='70';d.lines.push({...d.lines[2],site:'出口'});d.needs.push({...d.needs[2],site:'出口'});assert.deepEqual(audit(d).issues,[])});
check('五处同时改动且合计不变',()=>{
 const d=clean();d.needs[2].qty='1';d.needs.push({...d.needs[2],site:'出口'});d.lines[2].site='出口';
 Object.assign(d.lines[0],{w:'12.8',price:'12.25'});d.bill.words='壹仟捌佰零叁元捌角陆分';
 const a=audit(d);assert.equal(a.total,180385n);assert.deepEqual(a.issues.map(e=>e.code).sort(),['missing','price','qty','size','words']);
});
check('不合法尺寸阻止合计',()=>{const d=clean();d.lines[0].h='';assert.equal(audit(d).total,null)});
check('空白单不通过',()=>assert.equal(audit(example(4)).total,null));
check('从点位生成',()=>{const d=clean();d.lines=d.needs.map(n=>fromNeed(d,n));assert.deepEqual(audit(d).issues,[])});
check('行额半分进位',()=>{const r=compute({...clean().lines[0],w:'0.001',h:'1',price:'5'});assert.equal(r.amount,1n)});
check('税额半分进位',()=>assert.equal(compute({...clean().lines[2],qty:'1',price:'0.05',rate:'10'}).tax,1n));
check('含税拆分',()=>assert.equal(compute({...clean().lines[2],qty:'1',price:'113',mode:'含税',rate:'13'}).net,10000n));
check('人民币与圆正兼容',()=>{const d=example(2);d.bill.words='人民币壹万捌仟叁佰肆拾壹圆陆角正';assert.deepEqual(audit(d).issues,[])});
for(const [x,s] of [[0,'零元整'],[1,'零元壹分'],[10,'零元壹角整'],[101,'壹元零壹分'],[1000010,'壹万元壹角整'],[10001000100,'壹亿零壹万零壹元整'],[10000000100,'壹亿零壹元整'],[10010000000,'壹亿零壹拾万元整'],[120030045607,'壹拾贰亿零叁拾万零肆佰伍拾陆元零柒分']])check(s,()=>assert.equal(upper(BigInt(x)),s));
check('CSV 含双引号和换行',()=>{const d=clean();d.bill.note='样例,"春天"\n第二行';assert.deepEqual(parseCSV(csv(d)),d)});
check('CSV 拒绝公式',()=>{const d=clean();d.bill.title='=123';assert.throws(()=>csv(d))});
check('JSON 结构错误拒绝',()=>assert.throws(()=>validateFile({})));
check('坏模板拒绝',()=>assert.throws(()=>parseCSV('a,b')));
console.log('TOTAL',pass);
