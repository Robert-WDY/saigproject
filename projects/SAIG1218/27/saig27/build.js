const fs=require('node:fs');
process.chdir(__dirname);
const read=f=>fs.readFileSync('src/'+f,'utf8');
const body=['data','engine','io','app'].map(f=>read(f+'.js')).join('\n');
fs.writeFileSync('核价台.html',read('index.html').replace('/*STYLE*/',()=>read('style.css')).replace('/*SCRIPT*/',()=>body));
