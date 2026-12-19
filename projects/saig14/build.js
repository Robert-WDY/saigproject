const fs=require('node:fs');
const src=name=>fs.readFileSync(__dirname+'/src/'+name,'utf8');
const html=`<!doctype html>
<html lang="zh-CN">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'none'; base-uri 'none'; form-action 'none'">
<title>豚豚互助 · 互评与信用</title>
<style>${src('style.css')}</style>
<body><div id="app"></div><dialog aria-labelledby="dialogTitle"></dialog>
<script>(()=>{\n${['engine.js','art.js','app.js'].map(src).join('\n')}\n})();</script></body></html>`;
fs.writeFileSync(__dirname+'/index.html',html);
const {generate,names,tasks}=require('./src/engine');
const records=generate().map(o=>({
  订单号:o.id,任务:tasks[o.task],结束时间:new Date(o.minute*60000).toISOString().slice(0,16).replace('T',' '),
  求助方:names[o.people[0]],帮忙方:names[o.people[1]],状态:o.state,求助方给出星数:o.stars[0],帮忙方给出星数:o.stars[1]
}));
fs.writeFileSync(__dirname+'/模拟订单.json',JSON.stringify(records,null,2)+'\n');
