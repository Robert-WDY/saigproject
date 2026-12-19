async()=>{let r=[],t=(name,ok,actual='')=>r.push({name,ok,actual})
for(let [i,d] of samples.entries()){let st=performance.now();reset();d.forEach(answer);let ms=performance.now()-st;t('六问到报告'+i,page===2&&pos===6&&ms<1200000,ms)
t('三项建议及优先项'+i,analyze(d).length===3&&analyze(d)[0].j===i);t('不许诺收益'+i,!/保证|提升收入|稳赚/.test(report(d)));t('估时'+i,totals(d).days===[22,25,20][i],totals(d).days)}
t('下限',totals(samples[0]).lo===26400);t('上限分项取整',totals(samples[0]).hi===52200,totals(samples[0]).hi)
reset();answer('');t('空值不推进',pos===0);answer('<b>甲</b>');t('用户输入转义',$('screen').innerHTML.includes('&lt;b&gt;'))
return r}
