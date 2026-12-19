async()=>{let r=[],t=(name,ok)=>r.push({name,ok})
for(let [i,d] of samples.entries())for(let j=0;j<3;j++){
 let vals=d.slice();vals[2]=['客服咨询','单据核对','内部培训'][j];let a=analyze(vals)
 t('行业交叉'+i+j,a[0].name===['问答助手','核单助手','带教助手'][j]&&a.every(p=>p.owner&&p.input&&p.verify.length>12))
 t('报价交叉'+i+j,totals(vals).lo===[26400,30000,24000][i]&&totals(vals).hi===1800*([4,6,5].reduce((s,k,l)=>s+Math.ceil((k+(j===l?[7,10,5][i]:0))*1.25),0)))
}
reset();answer('承诺年增收100万元');t('拒绝收益承诺',pos===0);go(2);t('重开无旧报告',!$('screen').textContent.includes('下载'));return r}
