const qs=['怎样称呼这家企业？','属于哪一类业务？','最想先改善哪件事？','现有资料在哪里？','要接入几个业务系统？','资料的使用边界？']
const options=[[],['零售','制造','专业服务'],['客服咨询','单据核对','内部培训'],['纸质档案','电子表格','结构化系统'],['0','1','2','3'],['仅内部可见','可使用脱敏云服务']]
const samples=[['江岸日杂铺','零售','客服咨询','电子表格','1','仅内部可见'],['青禾零件厂','制造','单据核对','结构化系统','3','仅内部可见'],['汉水设计室','专业服务','内部培训','纸质档案','0','可使用脱敏云服务']]
const source={'零售':['门店商品与退换说明','补货单与签收单','新品陈列手册'],'制造':['规格手册与质保条款','物料清单与入库凭证','设备操作规程'],'专业服务':['服务范围与项目约定','项目工时与结算表','历史交付规范']}
const plans=[['问答助手','业务主管','按章节整理并检索条款，每条答复附条款，找不到时转人工','冻结20个常见问题及5个范围外问题，核对引用和转人工',4],['核单助手','财务审核员','抽取编号和金额或数量，按编号对齐两张表，输出差异清单，人工签核后处理','植入缺行、重复、错量各3处，逐条核对漏报与误报，禁止写回',6],['带教助手','培训负责人','按岗位拆步骤，生成带出处的练习和错题单，由导师发布','选三项工作，导师逐步核对操作次序与遗漏，未批准不得发布',5]]
let draft=[],pos=0,current=samples[0]
function analyze(d){
 let extra=({'纸质档案':4,'电子表格':2,'结构化系统':1})[d[3]]+2*Number(d[4])+(d[5]==='仅内部可见'?3:1)
 let ids=[0,1,2].sort((a,b)=>Number(b===options[2].indexOf(d[2]))-Number(a===options[2].indexOf(d[2])))
 return ids.map((j,index)=>{let [name,owner,how,verify,k]=plans[j],days=k+(index===0?extra:0),high=Math.ceil(days*1.25)
 return {j,name,owner,how,verify,k,input:source[d[1]][j],days,high,lo:days*1200,hi:high*1800}})
}
const summary=d=>d[0]+' · '+d[1]+'，优先改善'+d[2]+'。资料为'+d[3]+'，接入 '+d[4]+' 个系统，'+d[5]+'。'
const range=p=>p.days+'–'+p.high+' 人日，¥'+p.lo+'–'+p.hi
function basis(d){return '一次性准备记在第一项。资料整理 '+({'纸质档案':4,'电子表格':2,'结构化系统':1})[d[3]]+' 天，接口 '+d[4]+' × 2 天，权限配置 '+(d[5]==='仅内部可见'?3:1)+' 天。各项开发基础人日见明细。上界增加25%并向上取整。按1人顺序实施，假设每天1200–1800元，未含硬件、运维、模型费用及税费。以现场复核为准。'}
function totals(d){let all=analyze(d);let sum=k=>all.reduce((s,p)=>s+p[k],0);return {days:sum('days'),high:sum('high'),lo:sum('lo'),hi:sum('hi')}}
function report(d){return ['企业初诊 | '+d[0],summary(d),d[5]==='仅内部可见'?'先安排本地只读试点，不上传文档。':'先做脱敏抽检，未获准资料留在内网。',...analyze(d).map((p,i)=>[i+1+'. '+p.name+' · '+p.owner,p.input,p.how,p.verify,'基础 '+p.k+' 天 · '+range(p)].join('\n')),'整体 '+range(totals(d)),basis(d)].join('\n\n')}
function dl(d){if(!d)return say("请先完成本次访谈");save('初诊报告.txt',report(d))}
function answer(s){if(pos===0&&/承诺|回报|增收|收益|提升|增长|回本|保底|翻倍|利润|降本|[％%]|保证|稳赚|ROI/i.test(s.normalize('NFKC')))return say('仅填写企业简称，不填写收益预测或承诺');if(!s||s.length>40||pos>0&&!options[pos].includes(s))return say('请给出有效回答（企业简称不超过40字）');current=null;draft[pos++]=s;if(pos===6){current=draft.slice();go(2,'六问完成 · 已生成报告')}else go(1)}
function reset(){current=null;draft=[];pos=0;go(1)}
function view(i){
 if(!current&&[2,3,4].includes(i))return box('新访谈尚未完成','旧报告已从当前访谈清除。'+btn('继续回答','go(1)'))
 if(i===1)return '<div class="cols">'+box('访谈进度 '+pos+' / 6',draft.slice(0,pos).map((s,j)=>line('<small>'+qs[j]+'</small><p>'+e(s)+'</p>'+btn('修改','current=null;pos='+j+';go(1)'))).join('')||'从企业简称开始。也可直接到三家样例切换案例。')+box(qs[pos]||'访谈已完成',pos===0?field('企业简称','company',draft[0]||'')+btn('开始',"answer(v('company'))",'primary'):pos===6?btn('重新访谈','reset()'):options[pos].map((s,j)=>btn(s,'answer(options[pos]['+j+'])')).join(''))+'</div>'
 if(i===2)return box('当前报告 · '+e(current[0]),btn('下载 TXT 报告','dl(current)','primary')+btn('重新访谈','reset()')+'<div style="white-space:pre-wrap;margin-top:16px">'+e(report(current))+'</div>')
 if(i===3)return '<div class="cols">'+analyze(current).map((p,j)=>box((j+1)+' / '+p.name,'<mark>'+p.owner+'</mark><p>'+p.input+'</p><p>'+p.how+'</p><b>验收</b><p>'+p.verify+'</p>'+range(p))).join('')+'</div>'
 if(i===4)return stats({'预计工期':totals(current).days+'–'+totals(current).high+' 工作日','低档预算':'¥'+totals(current).lo,'高档预算':'¥'+totals(current).hi})+box('估算假设与范围',basis(current)+analyze(current).map(p=>line(p.name+' · 基础 '+p.k+' 天　'+range(p))).join(''))
 return '<div class="cols">'+samples.map((d,j)=>box(d[0],summary(d)+'<p>'+range(totals(d))+'</p>'+btn('打开报告','current=samples['+j+'];go(2)','primary')+btn('下载','dl(samples['+j+'])'))).join('')+'</div>'
}
