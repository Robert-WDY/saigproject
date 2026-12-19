const fs=require('node:fs');
process.chdir(__dirname);
const read=f=>fs.readFileSync('src/'+f,'utf8');
const body=['data','engine','io','excel','app','excel-ui'].map(f=>read(f+'.js')).join('\n');
const worker=[fs.readFileSync('vendor/xlsx.full.min.js','utf8'),read('engine.js'),read('excel.js'),
 'self.onmessage=e=>{try{postMessage({book:xread(e.data.buffer,e.data.reuse)})}catch(e){postMessage({error:e.message})}}'].join('\n');
fs.writeFileSync('核价台.html',read('index.html').replace('/*STYLE*/',()=>read('style.css')+read('excel.css')).replace('/*WORKER*/',()=>worker).replace('/*SCRIPT*/',()=>body));
