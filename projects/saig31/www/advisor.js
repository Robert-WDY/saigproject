'use strict';
// The spending limit belongs to the decision, never to pricing or the online search vocabulary.
let trialFund=null;
function moneyNumber(s){
 if(/^\d+(\.\d+)?[万千百]?$/.test(s))return Number.parseFloat(s)*({万:10000,千:1000,百:100}[s.at(-1)]||1);
 if(!/^[零〇一二两三四五六七八九十百千万]+$/.test(s)||/[一二两三四五六七八九][一二两三四五六七八九]/.test(s))return NaN;
 if(/^[一二两三四五六七八九][百千万][一二两三四五六七八九]$/.test(s))s+=({万:'千',千:'百',百:'十'})[s[1]];
 let sum=0,v=0,n=0;
 for(const c of s){
   const unit={十:10,百:100,千:1000,万:10000}[c];
   if(c==='万'){sum+=(v+n||1)*unit;n=v=0}
   else if(unit){v+=(n||1)*unit;n=0}
   else n=n*10+'零一二三四五六七八九'.indexOf(c.replace('两','二').replace('〇','零'));
 }
 return sum+v+n;
}
function readFund(raw,asked=false,turn=0){
 let value;
 let s=raw.normalize('NFKC').replace(/(\d),(?=\d{3}(?!\d))/g,'$1').replace(/\s/g,'');
 if(/假如|如果|假设|别人家|我朋友|他们公司|上次说|我说过/.test(s))return null;
 s=s.replace(/预算(?:改成|改为|更正为)/g,'预算').replace(/(?:我)?(?:只有|就有)?([\d零一二两三四五六七八九十百千万.]+)(?:块钱?|元)?预算/g,'预算$1元');
 for(let part of s.split(/[,。;!？?\n]|改为|改成|更正为/)){
   if(/预算|试错|上限/.test(part)||asked)part=part.replace(/(?:[零一二两三四五六七八九十百千万\d.]+)(?:块|元)?(?:到|至|~|-|—)(?=[零一二两三四五六七八九十百千万\d.])/,'');
   if(!part||/回本|节省|能省|收益|营业额|销售额|月薪|工资|报价单|能不能|多少钱|要多少|预算多少|每月|每年|每周|每人|美元|美金|港币|日元|至少|以上|之前|原来/.test(part))continue;
   if(/预算(还)?(没定|未定|不清楚|待定|不确定|说不准|不方便)|没定预算|没想好|不说预算|预算先空|预算保密/.test(part)||asked&&/^(不知道|没定|先跳过|暂不确定|不方便说)$/.test(part)){value=null;continue}
   if(/不花钱|不想花钱|零采购|不(新增|增加|追加)预算|不打算花钱|没(有)?预算|零预算|预算为?零|不想花一分钱|一分钱(也|都)?不花/.test(part)){value=0;continue}
   const explicit=/预算|最多(愿意)?(花|拿出|投入|出)|愿意(花|拿出|投入|出)|试错|上限|只[能想]花|只[能想]出|最多(?=[\d零一二三四五六七八九十两])/.test(part);
   if(!explicit&&!asked)continue;
   if(/^[^预]*(?:我有|我只有|只有|就)\d+/.test(part)&&asked)part=part.replace(/^(我有|我只有|只有|就)/,'');
   const match=part.match(/(?:预算|最多|试错|上限|愿意|只想|只能|^)(?:现在|就|是|为|先|大概|大约|只有|有|可|能|在|想|愿意|钱不多只有|限额|大概是|打算|约|我|就给|不超过|不高于|控制到|花|拿出|给|出|投|投入|不超[过]?|控制在|最多|上限|定在|改到|人民币|¥|:)*((?:\d+(?:\.\d+)?[万千百]?)|[零〇一二两三四五六七八九十百千万]+)(?:块钱?|元)?(?:左右|以内|封顶|上下|试试|试水|吧|就行|可以|够不够|能做什么)?$/);
   if(!match)continue;
   const amount=moneyNumber(match[1]);
   if(Number.isSafeInteger(amount)&&amount>=0&&amount<=999999)value=amount;
 }
 if(value===undefined)return null;
 return {value,origin:turn?'对话第 '+turn+' 轮':'业务描述',turn,raw};
}
function fundText(f){return f?.value==null?'未定':fee(f.value)}
function fundEditor(){
 const v=Number.isSafeInteger(trialFund?.value)&&trialFund.value>=0&&trialFund.value<=999999?String(trialFund.value):'';
 return '<div class="fundEdit"><label for="fund">试错上限（元，可留空）</label><input type="text" id="fund" inputmode="numeric" maxlength="6" placeholder="未定" value="'+esc(v)+'"><small>不新增采购填 0。只用来判断是否值得定制，不影响估价。</small></div>';
}
function bindFund(){
 const field=$('#fund');
 if(!field)return;
 field.oninput=()=>{
   const raw=field.value.normalize('NFKC').trim();
   const valid=/^\d{0,6}$/.test(raw);
   field.setCustomValidity(!valid?'请填写整数金额，未定可留空':'');
   if(valid)trialFund={value:raw===''?null:Number(raw),origin:'手动填写'};
 };
}
function planDecision(body){
 const {r,d,dialog,answers,fund}=body;
 const [,industry,pain,volume,data,systems,privacy]=d,j=pain??5;
 const cap=fund?.value,low=r.first.days*r.first.daily,high=r.first.high*r.first.daily;
 const text=answers[1].source.type==='手动选择'?'':[answers[1].source.text||'',...dialog.map(t=>t.q)].join(' ');
 const numberStatus=text.match(/没有共同编号|编号不统一|没(?:有)?(?:订单号|编号)|缺订单号|只有物料编码|订单号和行号都有|订单号和物料编码/g)?.at(-1);
 const noId=j===1&&numberStatus&&!numberStatus.startsWith('订单号和');
 const booking=j===0&&/包间|座位|订位|餐桌/.test(text);
 const missing=data===3||data==null,blocked=privacy==null||privacy===2;
 const methods=[
 ['把常见问法和有效条款放在一起','用现有文档做一页速查表，写清顾客原话、答复和条款出处。让店员拿一条例外问题试查。','没有有效条款就转主管，别让机器人直接答复顾客。','条款有人维护，旧问题能查到原文，但客服仍反复翻找时，再考虑检索助手。'],
 ['先在副本上找出差额','用现有表格把两份单据按业务编号配对，分别列出原数、实数和差额，请经办人对照原单。','别让程序直接入账。重复行和未结单必须由人确认。','同一批单据能稳定配对，异常可逐行复查，手工核对仍费时，再定制差异清单。'],
 ['用一份旧稿试出最容易漏的步骤','用纸笔或已有文档列出交付前必须检查的步骤。让新人独立做一次，导师对照合格样本圈出遗漏。','别让新人凭自动评分上岗，也别让助手替主管签发。','导师能给出一致的判断、规程有版本，仍需反复讲同一步时，再做带教助手。'],
 ['先把下一次跟进写清楚','用现有日历或表格，给每条约定记下原话、负责人、日期。没有明确日期的单列待确认。','别自动发消息，也别把“再联系”当成已约好的日期。','约定能回查，交接后仍有已确认的任务漏掉，再做提醒助手。'],
 ['先把一个报表数字算明白','用现有表格选一个常出错的指标，标明截止时间和来源行。按同一口径重算一次，与已核准的结果对照。','同名指标口径不同就先停下，别自动合并或发布周报。','指标定义固定、结果能追到原始行，仍反复搬数据，再做汇总助手。'],
 ['先找出哪一步最耗人','拿一件刚完成的工作，用纸笔记下输入、重复动作和人工确认的结果。','还说不清哪个动作反复发生，先别买通用机器人。','能指出一个重复动作和判断对错的人，再讨论是否开发。']
 ];
 let [title,action,avoid,gate]=methods[j];
 if(booking){
   title='先把能坐几人和当天空位分开';
   action='在店里的表格记下包间、座位上限和拼桌限制。让前台拿一条旧咨询试答，再单独核对当天预订。';
   avoid='容量表不能证明今晚有位，别让助手直接订位。';
   gate='容量表有人更新，前台能核实实时状态，而且同类咨询仍占用人手，再试答复草稿。';
 }
 if(j===1&&/分批|入库|采购/.test(text)){
   title='先用一张表核对分批到货';
   action='拿一笔已结清的采购，复制入库记录。先查重，再按采购单号和行号合计每批实收数，和订购数对比，差额交仓管确认。';
 }
 if(noId){
   title='先认清哪两张单能对上';
   action='把物料、日期和批次相近的记录并排放在表里。仓管查原单、确认对应关系后，才能合计数量。';
   avoid='编号不统一，同一物料可能属于不同订单。先别自动合并或回写库存。';
 }
 if(j===2&&!/稿|校对|版本/.test(text))title='让新人试做一次最容易漏的步骤';
 if(missing){
   title=data===3?'先留下一份能核对的记录':'先确认有没有一份能复查的样本';
   action='用纸笔记下'+['一条咨询、店员答复和有效条款','一笔单据的来源、数量与核对结果','一次操作的步骤、漏项和导师意见','一次客户约定、日期和确认人','一个报表数字、口径和来源行','一次重复工作和处理结果'][j]+'。请经办人标出正确答案，再用同样的方法复做。';
   avoid='没有可核对的样本，先别花钱训练模型或接系统。'+avoid;
 }else if(data===0){
   action='先把一份纸质材料手工录成核对表，保留原件页码。'+action;
   avoid='先别批量买识别服务，错字和漏项要逐份抽查。'+avoid;
 }
 const limit=cap==null?'上限未定，先用现有工具验证，再决定要不要询价。':cap===0?'本轮只用现有资源，不安排付费开发。':
  cap<low?'比首项估算下限少 '+fee(low-cap)+'，本轮先不定制。':
  cap<high?'能覆盖首项下限，距上限还差 '+fee(high-cap)+'，先缩小范围。':'能覆盖首项开发估算，另需核实运行费用。';
 const needs=[];
 if(pain==null)needs.push('明确重复动作');
 if(industry==null)needs.push('确认核心业务');
 if(missing||data===0)needs.push('整理可复查的样本');
 if(noId)needs.push('确认配对规则');
 if(blocked)needs.push('确认数据授权');
 if(volume==null||volume===3)needs.push('记录实际频次');
 if(systems===null||systems===4)needs.push('核对接口范围');
 if(cap==null)needs.push('确认试错上限');
 const status=missing||noId||pain==null||data===0?'先补基础':cap!=null&&cap<low?'先用现成工具':volume===0?'暂缓定制':needs.length?'先核实条件':cap<high?'缩小范围':'可谈小试点';
 const boundary=blocked?'授权未确认，只用虚构记录演练。':privacy===0?'在内网做，原件不外传。':'只用获准的脱敏副本。';
 const reason=volume===0&&!missing&&!noId?'每天不足 20 件，先记录实际耗时和错漏，模板够用就停在这里。':needs.length?'下一步先'+needs.join('、')+'。':'先用已知结果试一遍，核对是否漏项，并记录人工复查时间。';
 return {title,action,avoid,gate,boundary,status,limit,reason,needs,cost:'不新增采购 · ¥0',terms:'沿用已有工具或纸笔，内部工时另计。',basis:'按行业与痛点选择试法，再核对频次、资料、接口和权限。试错上限只与首项开发区间比较。'};
}
function attachDecision(body){
 const r=body.r;
 r.decision=planDecision(body);
 r.version=r.version.split(' / 试点')[0]+' / 试点 1';
}
function fundOrigin(body){
 const f=body.fund;
 return '试错上限 '+fundText(f)+' · '+(f?.origin||'未提供');
}
function decisionTop(entry,r,head){
 const a=r.decision,b=r.brief;
 return '<section class="lead advisor"><div class="kicker">'+icon('star')+head+'　/　'+(r.web?(entry.sample>=0&&!r.web.refreshed?'联网报告快照':'联网检索 · AI 诊断'):'本地试算 · 未联网')+'</div>'+
 '<h1>'+a.title+'</h1><p class="context">'+r.story.context+'</p>'+
 '<div class="today"><strong>'+a.cost+'</strong><small>'+a.terms+'</small></div>'+
 '<h3>今天就能试</h3><p>'+a.action+' '+a.boundary+'</p>'+
 '<div class="hold"><strong>现在先别做</strong><p>'+a.avoid+'</p></div>'+
 '<h3>什么时候值得花钱</h3><p>'+a.gate+'</p>'+
 '<details class="pilot"><summary>看一个模拟例子和后续试点</summary><p>'+b.example+'</p><h4>'+b.title+'</h4><p>'+b.step+'</p><p>'+b.gate+'</p></details></section>'+
 '<section class="ready consultPrice"><div><small>如果定制 · '+r.first.title+' · '+b.effort+'</small><div class="summary"><strong>'+price(r.first)+'</strong><b>'+span(r.first)+'</b></div></div>'+button('cost','怎么算的 '+icon('arrow'),'link')+
 '<div class="compare"><b>'+esc(fundOrigin(entry.body))+'</b><p>'+a.limit+'</p></div>'+
 '<div class="nextStep"><b>'+a.status+'</b><p>'+a.reason+'</p></div>'+
 (b.estimated?'<p>'+r.advice+'</p>':'')+'<p>'+r.story.alternative+'</p></section>';
}
function consultLedger(body){
 const a=body.r.decision;
 if(!a)return '';
 return '<h2>先试还是定制　'+esc(a.status)+'</h2><p>'+esc(fundOrigin(body))+'</p>'+
 (body.fund?.raw?'<blockquote>'+esc(body.fund.raw)+'</blockquote>':'')+
 '<p>'+esc(a.basis)+'</p><p>'+esc(a.limit+' '+a.reason)+'</p><h3>'+esc(a.title+' · '+a.cost)+'</h3><p>'+esc(a.terms+a.action+a.boundary)+'</p>'+
 '<p><b>现在先别做</b>　'+esc(a.avoid)+'</p><p><b>何时再考虑</b>　'+esc(a.gate)+'</p>'+
 '<small>以上是问策按访谈条件作出的建议。W 或 R 引文支持相应操作，无法证明企业能实现具体收益。</small>';
}
