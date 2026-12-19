const fs=require('node:fs');
process.chdir(__dirname+'/..');
const {example,csv}=Function(['data','engine','io'].map(n=>fs.readFileSync('src/'+n+'.js','utf8')).join('\n')+';return {example,csv}')();
fs.mkdirSync('samples',{recursive:true});
function sample(name,d){fs.writeFileSync('samples/'+name+'.csv',csv(d))}
sample('01-音乐会公开数字',example(2));
sample('02-市集正确模板',example(1));
sample('03-五处错漏',example(0));
sample('04-金额相抵',example(3));
const d=example(1);
d.bill.title='市集 · 双入口';
d.needs[2].qty='1';d.needs.push({...d.needs[2],site:'出口'});
d.lines[2].qty='1';d.lines[2].amount='70';d.lines.push({...d.lines[2],site:'出口'});
sample('05-双入口对照',d);
d.lines.splice(2,1);
d.lines.at(-1).qty='2';d.lines.at(-1).amount='140';
Object.assign(d.lines[0],{w:'12.8',price:'12.25'});
d.bill.words='壹仟捌佰零叁元捌角陆分';
sample('06-双入口混合挑战',d);
