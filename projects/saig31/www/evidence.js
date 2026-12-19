'use strict';
const referenceBook=[
 ['Azure AI Search · 检索增强生成','可先检索组织自己的资料，再让模型基于检索内容回答。','https://learn.microsoft.com/zh-cn/azure/search/retrieval-augmented-generation-overview'],
 ['Azure 文档智能 · 发票数据提取','可从采购订单等单据识别字段和行项。配对、容差和差异判定需另设规则。','https://learn.microsoft.com/zh-cn/azure/ai-services/document-intelligence/prebuilt/invoice?view=doc-intel-4.0.0'],
 ['Microsoft Forms · 创建测验','可以由模型生成测验草稿，再由负责人编辑和确认。','https://support.microsoft.com/zh-cn/forms/create-a-quiz-with-microsoft-forms'],
 ['Dynamics 365 Sales · Copilot 概述','可围绕授权的商机记录做摘要、查看变化和准备跟进。','https://learn.microsoft.com/zh-cn/dynamics365/sales/copilot-overview'],
 ['Power BI · Copilot 概述','可以基于报表和语义模型生成摘要，数据口径仍要由业务方确认。','https://learn.microsoft.com/zh-cn/power-bi/create-reports/copilot-introduction'],
 ['《2026 年中国软件行业基准数据》表 4.7','武汉软件开发人月费率中位数 23,589 元。按每人月 21.75 天折算，含税及合理利润。','https://www.csbmk.com/uploads/soft/261030/2026年中国软件行业基准数据.pdf#page=13']
];
function refLink(i){
 const ref=referenceBook[i];
 return ref?'<a class="reference" target="_blank" rel="noopener noreferrer" href="'+ref[2]+'">[R'+(i+1)+'] '+ref[0]+' ↗</a>':'';
}
// Restored records may contain arbitrary text. Only allow URLs in the local catalogue.
function readingLink(row,caption){
 const ref=referenceBook[row.id];
 const label=caption||row.title;
 if(!Array.isArray(ref)||ref[2]!==row.url)return esc(label);
 return '<a class="reference" target="_blank" rel="noopener noreferrer" href="'+esc(ref[2])+'">'+esc(label)+' ↗</a>';
}
function referenceList(entry){
 const r=entry.body.r;
 if(!r.refs)return '';
 if(r.reading)return '<section class="tip references"><h2>这份方案参考了什么</h2><p>按本次问题和资料条件从已整理的资料库中选取。案例供借鉴，具体规则由贵公司确认。点击标题可查看原文。</p>'+
 r.reading.map(row=>'<div><small>'+esc(row.role)+'　/　R'+(Number(row.id)+1)+'</small>'+readingLink(row)+'<p>'+esc(row.note)+'</p></div>').join('')+'</section>';
 return '<section class="tip references"><h2>可核查的参考资料</h2><p>以下资料支持技术方法和费率口径。具体业务量来自访谈，工作量与验收门槛由问策估算。技术示例不代表已选定供应商或获准上云。</p>'+
 r.refs.map(i=>'<div>'+refLink(i)+'<p>'+esc(referenceBook[i]?.[1]||'')+'</p></div>').join('')+'</section>';
}
function contextNote(entry){
 const {answers,r}=entry.body;
 if(!r.refs)return '';
 const rows=answers.slice(0,6).map((a,k)=>a.source.quote?'<p><b>'+esc(a.label)+'</b>　“'+esc(a.source.quote)+'” <small> · 第 '+Number(a.source.turn)+' 轮</small></p>':'').join('');
 return '<section class="tip"><b>为什么从这里开始</b><p>'+esc(r.reason)+'</p>'+(rows?'<details><summary>对照访谈原话</summary>'+rows+'</details>':'')+'</section>';
}
// Use only business terms present in the accepted answer. Keep free text out of the PDF.
function personalize(r,answers,d){
 const source=answers[1].source,raw=source.quote||source.text||'',p=r.first;
 if(!raw)return;
 const j=d[2],byTurn=source.turn?'第 '+source.turn+' 轮':'访谈';
 const terms=[
  ['包间','座位','停车','早餐','配送','发货','退货','换货','退款','退换','运费','发票','入住','预订','规格','保修','交期'],
  ['采购单','采购订单','入库单','送货单','发票','签收单','收款流水','出库单','对账单','库存','合同','回单','订单','数量','金额','货号'],
  ['交付规范','校稿','交接班','设备点检','上岗','操作流程','陈列','收银','开店','接待','投诉','操作规程'],
  ['回访','询价','客户跟进','报价','试用','线索','合同','商机','续费'],
  ['库存','销售','门店','经营','项目','汇总','工时','日报','周报','月报','财务']
 ][j].filter((s,i,all)=>raw.includes(s)&&!all.slice(0,i).some(x=>x.includes(s)&&raw.includes(x))).slice(0,3);
 if(!terms.length)return;
 const subject=terms.join('、'),link=byTurn+'提到“'+subject+'”。';
 r.reason=link+r.reason;
 p.why=link+p.why;
 if(j===0){
   p.input=terms.includes('包间')?'各包间座位表、拼桌限制和预订须知':subject+'相关的现行说明和例外条款';
   p.flow=terms.includes('包间')?'按人数查包间座位表，附容量依据，超出上限转店员。空位由前台确认，助手不自动订位。':'检索“'+subject+'”的有效条款，生成带出处的答复草稿。政策冲突或缺少依据时转人工。';
 }
 if(j===1){
   p.input=subject+'相关原始单据及对应台账';
   p.flow='围绕“'+subject+'”核对编号、数量或金额。找出缺失、重复和差异，附原始行号，交财务复核，不写回。';
 }
 if(j===2)p.flow='围绕“'+subject+'”制作带出处的步骤卡与错题单。导师审核后发布，关键动作由导师现场示范。';
 if(j===3)p.flow='围绕“'+subject+'”整理下次联系时间、责任人和原话。缺失日期先补录，销售确认后再联系。';
 if(j===4)p.flow='核准“'+subject+'”的统计口径，按原始行汇总，缺数单列。由运营核对异常摘要后发布。';
}
