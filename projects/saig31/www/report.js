'use strict';
// Append only. Older snapshots refer to the positions of R1–R6 in evidence.js.
const sourceId={search:0,invoiceScan:1,quiz:2,crm:3,bi:4,rate:5};
for(const [key,title,note,url] of [
 ["room","Odoo 餐饮｜桌位与预订","餐桌可设置座位数，也可另管预订。回答“坐得下吗”时，仍要单独确认当晚是否有空位。","https://www.odoo.com/zh_CN/app/point-of-sale-restaurant-features"],
 ["ret","Shopify｜退货期限和例外商品","退货期限和不可退商品可以分开设定。审核答复时，两项都要核实，天数以本店规定为准。","https://help.shopify.com/zh-CN/manual/fulfillment/managing-orders/returns/return-rules"],
 ["escalate","微软 Copilot Studio｜转接人工客服","转交问题时可以带上对话背景。建议同时交代顾客诉求、已查条款和仍需确认的地方。","https://learn.microsoft.com/zh-cn/microsoft-copilot-studio/advanced-hand-off"],
 ["sales","HubSpot｜给跟进任务指定负责人","任务能关联客户、负责人、截止时间和提醒。可逐项检查一次沟通留下了哪些明确约定。","https://knowledge.hubspot.com/zh-cn/tasks/create-tasks"],
 ["lead","Odoo｜找出无人跟进的销售线索","报表依赖销售活动记录。先区分“没有记录”和“确实没有跟进”，再让主管处理。","https://www.odoo.com/documentation/18.0/zh_CN/applications/sales/crm/track_leads/unattended_leads_report.html"],
 ["activity","Odoo｜按到期日查看跟进活动","根据计划日期区分已过期、今天到期和后续活动。缺日期的记录需要另行补全。","https://www.odoo.com/documentation/18.0/zh_CN/applications/essentials/activities.html"],
 ["training","微软 Forms｜逐题查看测验结果","可以按问题检查回答并提供反馈。导师可从多人答错的同一步骤开始复讲。","https://support.microsoft.com/zh-cn/forms/check-and-share-your-quiz-results"],
 ["sop","微软 SharePoint｜文档审批与版本","文档提交后可以等负责人批准再发布。可用来区分正在修改的草稿和新人应使用的正式版。","https://learn.microsoft.com/zh-cn/sharepoint/dev/business-apps/power-automate/guidance/require-doc-approval"],
 ["quality","Odoo｜给工序设置检查点","可以指定检查环节、责任人和操作说明。把容易漏掉的动作放在交接或放行之前。","https://www.odoo.com/documentation/18.0/zh_CN/applications/inventory_and_mrp/quality/quality_management/quality_control_points.html"],
 ["group","微软 Power Query｜按多列分组和求和","选择多列分组后可计数或求和。先约定哪些行属于同一笔业务，再做汇总。","https://learn.microsoft.com/zh-cn/power-query/group-by"],
 ["merge","微软 Power Query｜用多个字段对照两张表","可以用多列匹配，也能单独找出只在一张表中出现的行。缺少关键编号时仍需人工核实。","https://learn.microsoft.com/zh-cn/power-query/merge-queries-overview"],
 ["duplicate","微软 Power Query｜筛出重复行","可按选定列保留重复项供核查。先看原始记录，避免误删同一订单下的多次正常收货。","https://learn.microsoft.com/zh-cn/power-query/working-with-duplicates"],
 ["lineage","微软 Power BI｜追查报表的数据来源","可以沿报表追查上游数据集和数据源。要核对到具体一行，仍需在底稿保留原始编号。","https://learn.microsoft.com/zh-cn/power-bi/collaborate-share/service-data-lineage"],
 ["ocr","百度智能云｜识别扫描表格","可以从图片或 PDF 中提取表格和单元格位置。试用前先拿原件抽查编号、数字和表头。","https://cloud.baidu.com/product/OCR/table.html"],
 ["file","阿里云百炼｜查找资料原文","检索结果可带回命中的原文和来源文档。审核草稿时，可直接比对当时引用的那一段。","https://help.aliyun.com/zh/model-studio/rag-knowledge-retrieval"],
 ["wms","GS1｜物流单元的唯一编号（英文）","物流单元有独立标识。一个箱或托盘的编号与采购订单行用途不同，核对时需保留两者的对应关系。","https://support.gs1.org/support/solutions/articles/43000734387"],
 ["receive","微软 Dynamics 365｜按采购订单收货","收货时可以逐行记录实收量和收货凭证号。分几次到货时，先看同一订单行累计收了多少。","https://learn.microsoft.com/zh-cn/dynamics365/supply-chain/procurement/product-receipt-against-purchase-orders"],
 ["match","Odoo｜采购、收货与账单的三方核对","按实收数量管账时可核对采购、收货和供应商账单。发现差异后还需财务确认付款条件。","https://www.odoo.com/documentation/18.0/zh_CN/applications/inventory_and_mrp/purchase/manage_deals/manage.html"],
 ["local","Ollama｜关闭云端功能（英文）","文档给出关闭云端功能及查看日志的方法。内网试点仍须另查文件去向、访问权限和网络设置。","https://docs.ollama.com/faq"],
 ["miit","工信部｜《中小企业数字化转型指南》解读","指南建议从企业实际需要出发，采用轻量应用并逐步改进。可以先验证一个步骤，再决定是否扩展。","https://www.miit.gov.cn/jgsj/xxjsfzs/gzdt/art/2022/art_104fde20fc97449fb9512d985d6aa091.html"],
 ["energy","华宝新能｜客服如何查产品资料 · AWS","客服先识别顾客问的是什么，再查企业知识库。可以借鉴查找顺序，具体答案应以本企业资料为准。","https://aws.amazon.com/cn/solutions/case-studies/hellotechenergy/"],
 ["cimc","中集集团｜维修人员怎样查资料 · AWS","中集把知识问答用到维修现场。可借鉴按具体故障找说明的做法，现场操作仍由合格人员确认。","https://aws.amazon.com/cn/solutions/case-studies/cimc/"],
 ["shennong","云南神农集团｜新员工如何查流程 · AWS","神农把分散的企业资料放到统一入口供员工查询。带新人时，可以先收齐一项任务的有效版本。","https://aws.amazon.com/cn/blogs/china/building-an-enterprise-ai-assistant-on-aws-a-case-study-of-yunnan-shennong-group/"],
 ["salesStory","AWS 销售团队｜客户交接摘要（英文）","销售团队把分散的客户资料整理成摘要。交接时可以借鉴这一做法，逐项核对尚未兑现的约定。","https://aws.amazon.com/cn/blogs/machine-learning/aws-boosts-sales-pipeline-using-generative-ai-solution-built-on-amazon-bedrock/"],
 ["retail","Central Retail Food｜门店报表 · Google Cloud（英文）","该零售商将多份表格汇到统一数据源。可以先选一个跨店指标，对齐各店的统计规则。","https://cloud.google.com/customers/centralretailfood"],
 ["invoice","Oldcastle｜从送货回单提取信息 · AWS（英文）","这家建材企业用识别工具读取送货回单。可参考怎样收集凭证，是否收齐仍要逐行对照订单。","https://aws.amazon.com/blogs/machine-learning/oldcastle-accelerates-document-processing-with-amazon-bedrock/"],
 ["trust","Trustly｜业务人员查报表 · AWS","分析人员用自然语言创建和查看看板。可借鉴按业务问题查看数据的方式，数字仍需拿原表复算。","https://aws.amazon.com/cn/solutions/case-studies/trustly-using-amazon-quicksight-case-study/"],
 ["stay","Vernost｜预订前后的问答 · AWS（英文）","旅行平台把预订前咨询、预订协助和后续服务分开处理。可借鉴这个分工，明确何时需要人工确认。","https://aws.amazon.com/solutions/case-studies/vernost-case-study/"]
]){
 sourceId[key]=referenceBook.push([title,note,url])-1;
}

// Keep the evidence and wording together. Industry examples are illustrative, never interview facts.
function explainReport(r,answers,d,missing,dialog){
 const [,industry,pain,v,m,n,privacy]=d, i=industry??5,j=pain??5;
 const a=answers[1].source,b=r.brief,p=r.first;
 const notes=a.turn?dialog.slice(a.turn-1).map(t=>t.q).join(' '):a.text||a.quote||'';
 const room=j===0&&/包间|座位|桌位/.test(notes);
 const returns=j===0&&!room&&(/退货|换货|退换|退款/.test(notes)||(!notes&&i===0));
 const noId=j===1&&b.title.includes('仓管确认');
 const delivery=j===1&&(noId||/入库|采购|收货|分批|到货|送货/.test(notes)||(!notes&&[0,1].includes(i)));
 const repeated=/重复行|重复登记|重复录入|去重/.test(notes);
 const design=j===2&&(/校稿|校对|交稿|设计稿/.test(notes)||(!notes&&i===2));
 const topic=industries[i][j+5];
 let method,second,third,story,why;
 function propose(title,step,example,gate){
   if(!b.origin.startsWith('AI 建议'))Object.assign(b,{title,step,example,gate});
 }
 if(j===0){
   method=room?'room':returns?'ret':'file';second='escalate';third='group';
   story=room||i===3?'stay':i===1?'cimc':'energy';
   why='客服反复查同一类问题时，最容易漏掉的是适用条件。先让每条回复都能查到原文。';
   if(returns){
     why='顾客问能不能退货，光看购买日期还不够。还要确认商品是否属于例外。';
     propose('先让店员查清这件商品能不能退','请客服主管挑出最近的退换咨询，把现行规定、例外商品和生效日期放在一起。让助手起草回复，店员核准后再发。',
       '顾客问“昨天买的特价品能退吗？”助手先找特价品条款。条款没写清楚，就请店长判断。','请店员拿旧问题试答。每次都能指出适用条款，遇到例外会交给店长，再让更多人用。');
     p.input='现行退换规定、例外商品清单和已处理的咨询';
     p.flow='逐条查退换期限和例外商品，给店员一份附原文的回复草稿。规定有冲突就交店长判断。';
   }else if(room){
     why='包间能坐几个人，查座位表就知道。今晚有没有空位，要看实时预订，两件事分开答。';
     p.input='包间座位表、拼桌限制和预订须知';
     p.flow='查座位表回答容量，给出对应包间和人数上限。当天是否有空位，由前台另查预订记录。';
     r.plans[1].flow='把人数、到店时间和已查的包间一起转给前台。缺少预订记录时，不确认留位。';
   }else if(!notes){
     propose('先把“'+topic+'”这一类问题答准','请客服主管找出'+p.input+'，对照最近的咨询，圈出能直接回答和必须请人确认的情况。',
       '有人来问'+topic+'。助手列出相关条款和适用条件，缺少关键信息就请客服追问。',b.gate);
   }else if(!b.origin.startsWith('AI 建议'))b.example='同一问题在两版说明里有不同答案。助手列出两处原文，先请主管确认哪版有效。';
 }else if(j===1){
   method=noId?'merge':repeated?'duplicate':delivery?'receive':'merge';
   second=method==='merge'?'duplicate':'merge';third='group';
   story=delivery||i===4||/回单/.test(notes)?'invoice':'miit';
   why='两张表的合计相同，也可能一笔重复、一笔漏记。先把每处差异指回原始记录。';
   if(noId){
     why='两张单缺少共同编号，只凭物料名称容易把不同订单合在一起。先请仓管确认对应关系。';
     second='receive';
   }else if(delivery&&!repeated){
     why='同一笔订单可能分几次到货。只看其中一张入库单，容易把还在路上的货当成少收。';
     propose('先查清哪一行没收齐，再找仓库核实','请仓管和财务取同一批单据的副本。按采购单号和行号，把同一行的实收量加起来，只查有差异的行。',
       '第 2 行订了 100 件，先到 60 件，又到 36 件。助手标出还差 4 件，并列出两张入库单，让仓管查是否在途。',
       '拿结过账的单据试一遍。每个差额都能查回原单，分批收齐时也不会报错，再扩大试用。');
     p.input='同一批采购单和入库单副本，保留原始单号、行号和单位';
     p.flow='按采购单号和行号核对，先排查重复入库，再统一单位、合计实收量。缺编号就请仓管确认，财务核查后再入账。';
   }else if(repeated){
     propose('先找出可能重复的记录','请财务按单据编号和行号筛出重复项，逐条打开原单核对，先保留所有原始行。',
       '同一编号出现两次。助手并排列出两行和来源文件，由经办人确认是否重复导入。','用已核实的记录复查。不同业务被当作重复项时，先调整比对条件，不自动删行。');
   }else{
     propose('先找出两份记录对不上的地方','请财务取一批已核实的记录副本，按业务编号逐行对照，把缺行、重复和数值不同的地方列出来。',
       '记录 A17 在第一张表里出现一次，在第二张表里出现两次。助手列出原始行，请经办人确认原因。',b.gate);
   }
   if(!delivery&&i!==4){
     Object.assign(r.plans[1],{owner:'经办人与财务',input:'差异清单、原始凭证和更正记录',flow:'按业务编号找出差异两侧的原始凭证，标记重复导入或漏记等可能原因。凭证不全就交经办人核实。'});
   }
 }else if(j===2){
   method=design?'sop':i===1?'quality':'quiz';second='file';third='training';
   story=i===1?'cimc':'shennong';
   why='新人看完手册，不一定知道哪一步要停下来请人确认。先让导师示范一个最容易出错的动作。';
   if(design){
     why='交稿前即使看过操作手册，新人也可能发错版本。让他在发送前能查到谁校过稿、哪版可以发。';
     propose('先教新人认准可以发给客户的那一版','请带教人找一份改过几版的旧稿，把版本号、校对人和批准记录做成一张交稿检查单。',
       '文件夹里有“终稿”和“终稿改”。只有前一份有校对记录，助手提醒新人先找负责人确认，暂不发送。',
       '换一份旧项目让新人独立试做。能选对版本，缺少批准记录时知道找谁确认，再把检查单用到别的项目。');
     p.input='已交付的设计稿、校对记录和正式交付规范';
     p.flow='把版本、尺寸、校对和发送批准拆成四步。新人逐项对照原稿，缺一项就请带教人确认。';
   }else if(!notes){
     propose('让新人独立做一遍'+topic,'从'+p.input+'里选出一个常出错的步骤。请导师示范一次，再让新人照着检查单复做。',
       '练习“'+topic+'”时少了一项确认。助手指到手册对应位置，请导师示范后再试。',b.gate);
   }else if(!b.origin.startsWith('AI 建议'))b.example='两版手册的步骤不同。助手先提示版本冲突，由导师核准后再给新人练习。';
 }else if(j===3){
   method='sales';second='crm';third='lead';story='salesStory';
   why='一段沟通里可能谈了好几件事。把谁来做、哪天跟进和客户原话放在一起，交班时就能核对。';
   propose('把客户约好的下一步交到具体的人手里','请销售主管选一周的沟通记录，圈出约定、日期和负责人。让助手先列出缺人或缺日期的事项。',
     '客户说“周五前再联系我”。助手附上原话和日期，负责人一栏留给组长指派，不自动发消息。',b.gate);
 }else if(j===4){
   method=repeated?'duplicate':'group';second=repeated?'merge':'duplicate';third='lineage';story=i===0?'retail':'trust';
   why='如果同一项数据每周都要重新解释，先把统计时间和重复记录怎么算写清楚。';
   propose('先让周报里的一个数字能查回原表','请运营拿出上周的明细和周报，选一个指标'+(!notes?'，例如“'+topic+'”':'')+'。先说清哪些行该算，再请助手重算。',
     '人工统计是 40 条，表里有 42 行。助手列出两个重复编号，让运营核实是否属于同一笔业务。',b.gate);
 }else{
   method='file';second='sop';third='group';story='miit';
   why='还需要确认具体做法。先挑一份有标准答案的旧记录，看助手能否准确还原其中一步。';
 }
 const reading=new Map();
 function add(key,role,description){
   const id=sourceId[key], [title,note,url]=referenceBook[id];
   if(!reading.has(id))reading.set(id,{id,role,title,note:description||note,url});
   return id;
 }
 const feature=add(story,story==='miit'?'试点指南':'企业案例');
 const roles=['首项做法','第二项','第三项'];
 [method,second,third].forEach((key,k)=>{
   const plan=r.plans[k];
   plan.ref=add(key,roles[k],key==='duplicate'&&!delivery?'按业务编号筛出重复项，单独保留供人工比对。先检查原因，再决定是否合并。':undefined);
 });
 if(j===1&&delivery&&/发票|账单/.test(notes))add('match','财务复核');
 if(j===1&&i===4)add('wms','物流标识');
 if(j===3)add('activity','逾期判断');
 if(j===0)add('file','查找原文');
 if(j===2)add('quiz','设计练习');
 if(j===4)add('bi','报表摘要');
 if(m===0)add(j===1&&/发票/.test(notes)?'invoiceScan':'ocr','扫描资料');
 if(m===1&&j===1)add('merge','表格核对');
 if(m===3||j===5)add('miit','准备工作');
 if(m===2&&j===1&&!noId&&delivery&&reading.size<6)add('duplicate','排查重复');
 if(privacy===0)add('local','内网试用');
 if(reading.size<5)add(j===1?'duplicate':'miit','准备工作');
 if(reading.size<5)add('search','核对原文');
 // Reserve one place for the cost benchmark on the printed source page.
 if(reading.size>7)reading.delete(sourceId.wms);
 add('rate','费用依据','表 4.7 列出武汉软件开发人月费率。工时和预留时间由问策估算，具体算法见预算明细。');
 r.reading=[...reading.values()];r.refs=[...reading.keys()];
 p.why=why;
 const unit=['次咨询','份单据','次带教任务','条跟进任务','条业务记录','件任务'][j];
 const count=v==null||v===3?'每天的工作量还需确认。':'每天'+['不到 20','约 20–100','超过 100'][v]+' '+unit+'。';
 const material=['先把纸质或扫描资料和原件对一遍','从现有表格或文档里取一份副本','先从业务系统导出一份只读副本','先整理一份有标准答案的样本'];
 const access=['资料只在内网使用','资料脱敏并获准后再上云','权限确认前只用模拟资料'][privacy??2];
 const start=(material[m]||'先确认资料放在哪里')+'，'+access+'。';
 const context=(v==null?'':count)+why;
 const links=n>0&&n<4?n:0;
 const days=p.days-links*2, manual={days,high:Math.ceil(days*1.25),daily:p.daily};
 const alternative=links?'若暂缓对接 '+links+' 个系统，改用文件导入，预计 '+span(manual)+'，约 '+price(manual)+'。':
   (n===0?'本次按文件导入估算，不含系统对接。':'要接几个系统还没定，暂按文件导入估算。');
 r.story={context,start,alternative,feature,lead:reading.get(feature),method:reading.get(p.ref)};
 r.reason=why;
 r.overview=(industry==null?'':choices[0][i]+'。')+(pain==null?'优先环节待确认。':['客服反复回答相同的问题。','人工核单容易出错。','新人上手需要反复指导。','客户跟进容易遗漏。','整理经营周报费时。'][j])+count+start;
 if(!missing.length)r.advice=alternative;
 if(j===1){
   p.test='在副本里故意漏掉 3 行、重复 3 行、改错 3 个数。请财务核对能否找全这 9 处，并检查有无误报。';
   r.plans[1].test='选 10 笔已查清的差异，比对助手找到的凭证。再抽掉几张凭证，看助手是否会把原因标为待查。';
   r.plans[1].why='如果找出差额后还得翻很多张单，才需要它帮忙查原因。';
   r.plans[2].flow='每周把没处理完的差异按类型列出来，附上原单编号。请主管核实并安排下一步。';
   if(delivery&&!noId&&!repeated)p.start='请仓管和财务准备同一批次的采购单和入库单，标出已知差异。';
   if(delivery)r.plans[1].flow='打开原单和签收备注，核实是否分批到货、单位是否一致。查不到凭证就留给仓管核实，不改账。';
 }
 if(j===0)p.test='拿 20 个常见问题核对答案和出处，再问 5 个超出规定的问题。答复有据可查、例外都能交给人处理，再开放试用。';
 if(j===2)p.test='让新人照着步骤卡做 3 项任务。导师核对顺序，不能漏关键步骤，未经批准的内容不能发布。';
 r.basis='先做'+p.title+'。以下三项分别参考 '+r.plans.map(x=>'R'+(x.ref+1)).join('、')+'。后两项等有实际记录再决定。';
 r.scope='按一人依次实施，每项只做一个流程。假设已有可用环境，接口只读且符合标准。采购、审批和等资料的时间另计。';
 r.risk='先比较试做前后的耗时和错漏，再决定是否投入。估算不代表供应商报价，不承诺收益。';
}

function browseSources(){
 const groups=[
  ['企业案例','energy cimc shennong salesStory retail invoice trust stay'],
  ['客服与预订','room ret escalate search file'],
  ['核单与收货','receive merge match duplicate invoiceScan wms ocr'],
  ['培训与审批','sop quality training quiz'],
  ['销售跟进','sales activity lead crm'],
  ['报表与统计','group lineage bi'],
  ['试点、内网与费用','miit local rate']
 ];
 const used=new Set(current?.body.r.refs||[]);
 openPanel('参考资料库','<p>收录 '+referenceBook.length+' 份资料。点击标题可读原文。案例用来了解做法，实际费用和效果需单独核实。</p>'+
 '<input id="findRef" type="search" placeholder="搜退货、收货、培训、R6…" aria-label="搜索参考资料">'+
 '<div class="topics">'+['全部',...(used.size?['本报告引用']:[]),...groups.map(g=>g[0])].map((title,i)=>'<button type="button" aria-pressed="'+(i===0)+'">'+title+'</button>').join('')+
 '</div><small id="matches" role="status"></small><div id="catalog"></div>');
 const field=$('#findRef'),tabs=[...modal.querySelectorAll('.topics button')];
 let selected='全部';
 function draw(){
   const q=field.value.trim().toLowerCase();
   let count=0;
   $('#catalog').innerHTML=groups.map(([group,keys])=>{
     if(!['全部','本报告引用',group].includes(selected))return '';
     return keys.split(' ').map(key=>{
       const id=sourceId[key],[title,note]=referenceBook[id];
       if(selected==='本报告引用'&&!used.has(id))return '';
       if(q&&!('R'+(id+1)+' '+group+' '+title+' '+note).toLowerCase().includes(q))return '';
       count++;
       return '<article class="record"><small>'+group+(used.has(id)?'　·　本报告引用':'')+'</small>'+refLink(id)+'<p>'+esc(note)+'</p></article>';
     }).join('');
   }).join('');
   $('#matches').textContent=count?'共 '+count+' 份资料':'没找到匹配的资料，试试其他分类或关键词。';
 }
 tabs.forEach(tab=>tab.onclick=()=>{
   selected=tab.textContent;tabs.forEach(x=>x.setAttribute('aria-pressed',String(tab===x)));draw();
 });
 field.oninput=draw;draw();
}
