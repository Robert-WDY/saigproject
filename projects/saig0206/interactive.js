
const $=id=>document.getElementById(id);
function show(){
 let mode=$('filter').value,cut=+$('cut').value/100;
 $('value').textContent=Math.round(cut*100)+'%';
 const fixed=mode==='02'||mode==='props';
 $('set').disabled=fixed;$('cut').disabled=mode==='02';
 let pos=0,neg=0,tp=0,fp=0,prop=0;
 for(const f of document.querySelectorAll('figure')){
  let d=f.dataset,score=+d.s,ok=score>=cut,y=d.y;
  f.hidden=true;
  if(y==='02'){f.hidden=mode!=='02';continue}
  if(fixed?d.source!=='ai':d.source!==$('set').value)continue;
  if(y==='1'){pos++;if(ok)tp++}else if(y==='0'){neg++;if(ok)fp++}else if(ok)prop++;
  const bad=y==='1'&&!ok||y==='0'&&ok;
  f.hidden=mode==='02'||(mode==='bad'&&!bad)||(mode==='props'&&y!=='prop');
  f.querySelector('span').textContent=(y==='prop'?'道具 · ':bad?(ok?'误报 · ':'漏检 · '):'')+(ok?'有候选 '+(score*100).toFixed(1)+'%':'无候选')
 }
 const pct=(a,b)=>b?(100*a/b).toFixed(1)+'%':'—';
 $('metric').textContent=mode==='02'?'统一假设 1 m/s，仅检查模型姿态与几何。':mode==='props'?'道具剑有候选 '+prop+'/4，未测真实动态。':'精确率 '+pct(tp,tp+fp)+'　召回率 '+pct(tp,pos)+'　正例命中 '+tp+'/'+pos+'　负例触发 '+fp+'/'+neg;
}
for(const x of ['filter','cut','set'])$(x).oninput=show;show()
