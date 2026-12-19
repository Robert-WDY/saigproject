'use strict';
// All inputs below are fictional. Controls never write into the interview or a report.
function caseBook(j,context){
 const pick=(name,tech,label,options,show,initial=0)=>({name,tech,label,options,show,initial});
 const range=(name,tech,label,max,initial,show)=>({name,tech,label,max,initial,show});
 const fieldDemo=pick('提取字段','文本解析','模拟收货记录',[
  '订单 A17，物料 M8，收到 36 件','订单 A17，物料 M8，收到 2 箱','物料 M8，收到 36 件'
 ],(_,text)=>{
  const id=text.match(/订单 (\w+)/)?.[1],sku=text.match(/物料 (\w+)/)?.[1],qty=text.match(/收到 (\d+ [件箱])/)?.[1];
  return ['订单 '+(id||'待补')+'　物料 '+sku+'　实收 '+qty,!id?'缺订单号，仅列为候选，仓管确认前不入账。':qty.endsWith('箱')?'采购单以件计，缺少每箱件数，先暂停合计。':'从这句话中提取三个字段，再与采购记录逐项比对。'];
 });
 const guard=pick('异常复核','重复检测与人工复核','给订单 A17 再导入一条记录',[
  '沿用入库号 R01，重复 60 件','没有订单号，物料 M8','新入库号 R02，物料 M8，40 件'
 ],i=>{
  const rows=[{id:'R01',order:'A17',sku:'M8',n:60},[{id:'R01',order:'A17',sku:'M8',n:60},{id:'R02',order:null,sku:'M8',n:40},{id:'R02',order:'A17',sku:'M8',n:40}][i]];
  const seen=new Set();let n=0,reason='';
  for(const r of rows){
    if(!r.order){reason='缺订单号，物料相同也要先由仓管确认。';continue}
    if(seen.has(r.id)){reason='R01 已出现过，先隔离疑似重复记录。';continue}
    seen.add(r.id);n+=r.n;
  }
  return [(reason?'待复核':'已配对')+' · 暂计 '+n+' 件','原有 R01 共 60 件。'+(reason||'R02 是另一批次，合计与订单的 100 件一致。')];
 },/编号不统一|没有编号|没有共同|没编号|对不上编号|没有订单号|缺订单号|没有单号/.test(context)?1:0);
 const code=/物料编码/.test(context)?'物料 M8':'第 2 行';
 const batch=range('分批合计','按订单和物料行归组','第二批到货数量（件）',65,36,n=>{
  const records=[['A17','M8',60],['A17','X3',12],['A17','M8',n]];
  const total=records.filter(([id,m])=>id==='A17'&&m==='M8').reduce((s,r)=>s+r[2],0);
  const delta=total-100;
  return ['60 + '+n+' = '+total+' 件　'+(delta===0?'数量一致':(delta<0?'差 ':'多 ')+Math.abs(delta)+' 件'),
   '采购单 A17 · '+code+' 订了 100 件。其他物料的 12 件已排除。'+(delta<0?'先核实剩余批次是否在途。':delta>0?'核查是否重复入库。':'无需报少货。')];
 });
 const capacity=range('查座位','条件检索','客人有几位',14,8,n=>{
  const rooms=[['甲',6],['乙',8],['丙',12]].filter(r=>r[1]>=n);
  return [rooms.length?rooms.map(r=>r[0]+'包间').join('、')+' 能坐下':'没有匹配的包间','模拟座位表有 6、8、12 人三间。容量符合也要另查当天空位。'];
 });
 const booking=pick('空位确认','实时信息核验','前台记录',['未同步预订表','前台刚确认有空位','前台刚确认已满'],i=>[
  ['转前台确认','可回复当前有空位','建议更换时段'][i],i?'本次状态由前台确认，仍需另办预订。':'只有座位数，没有可核对的预订记录，暂停答复。']);
 const query=pick('查条款','关键词检索与原文引用','换一句顾客提问',['签收后多久可以退货？','什么时间发货？','能保证明天送到吗？'],(_,s)=>{
  const row=[['退货','T01','普通未拆商品签收后 7 天内可申请退货。'],['发货','T02','现货确认后下一工作日发货。']].find(r=>s.includes(r[0]));
  return row?['命中模拟条款 '+row[1],row[2]+' 请客服确认适用范围。']:['未找到对应条款','只有发货时点，没有送达时间，转人工确认。'];
 });
 const escalation=pick('转人工','意图识别与分流','模拟咨询',['查公开说明','修改已确认的订单','要求赔付'],i=>[
  ['检索已批准的说明','转订单专员','转售后主管'][i],i?'涉及修改或赔付，保留原话，等待授权处理。':'只生成带出处的草稿，交客服确认。']);
 const handoff=pick('提取约定','联系日期提取','客户原话',['周五前发样品','下次再说','周二回电话'],(_,s)=>{
  const d=s.match(/周[一二三四五六日]/)?.[0];
  return [d?d+' · '+s.replace(d,'').replace(/^前/,''):'日期待确认',d?'从原话中提取相对日期，发出前核实具体哪一周。':'没有明确日期，不能擅自填入。'];
 });
 const owner=pick('检查交接','必填项校验','交接记录',['缺负责人','缺跟进时间','信息完整'],i=>[
  ['待分配给负责人','待核对客户约定','交接信息齐全'][i],['负责人缺失，提醒组长分配。','保留“待确认”，由接手人向客户核实。','交接记录附有原话，请双方复核后签收。'][i]]);
 const queue=pick('排待办','日期比较与权限检查','模拟今天是周三',['约好周二回访','约好周五回访','客户要求停止联系'],i=>[
  ['已过期，提醒销售','保留周五待办','从联系清单移除'][i],'仅在客户允许时提醒负责人，不会自动发送消息。']);
 const checklist=pick('交付检查','流程规则校验','当前交稿状态',['已出稿，未校对','已校对，主管未确认','校对和主管确认均完成'],i=>[
  ['暂停交付，缺校对','等待主管确认','交给负责人发送'][i],'模拟交付规范第 3 条要求先校对再签核，系统只检查状态。']);
 const teach=pick('查步骤','按岗位检索操作规程','新人提问',['怎么确认版本？','谁能批准交付？','能否替主管签字？'],i=>[
  ['核对终稿日期和版本号','由主管签核','转交主管，不代签'][i],['模拟手册 §1 · 使用已确认的终稿。','模拟手册 §3 · 审核后由负责人发送。','问题超出新人岗位权限。'][i]]);
 const quiz=pick('模拟练习','依据检查单判题','客户催稿，校对未完成',['直接发出','先完成校对再请主管确认','只核对文件名'],i=>[
  i===1?'通过 · 已保留两道检查':'请先补齐校对和签核','对照模拟交付清单复盘。练习结果不计入员工考核。']);
 const summary=range('合并报表','分组求和','乙组当周完成的工单',50,18,n=>[
  '本周共 '+(32+n)+' 单','甲组 32 单 + 乙组 '+n+' 单。双方使用同一统计周期，未完结不计。']);
 const unique=pick('去重核验','按工单号去重','本周的工单编号',['A01、A02、A02','A01、A02、A03'],(_,s)=>{
  const a=s.split('、'),n=new Set(a).size;
  return [n+' 笔有效工单','原始 '+a.length+' 行，重复 '+(a.length-n)+' 行。保留原始行号供复核。'];
 });
 const compare=range('解释变化','同期差额拆分','本周完结工单',80,48,n=>[
  n===40?'与上周持平':(n>40?'比上周多 ':'比上周少 ')+Math.abs(n-40)+' 单','上周 40 单，本周 '+n+' 单。只报告差额，没有明细不推断原因。']);
 if(j===1)return ['单据核对',guard.initial||/重复登记|重复录入|找不到对应的单/.test(context)?[guard,fieldDemo,batch]:/纸质|扫描/.test(context)?[fieldDemo,batch,guard]:[batch,fieldDemo,guard]];
 if(j===0&&/包间|座位/.test(context))return ['前台接待',/还要确认空位|直接预订/.test(context)?[booking,capacity,escalation]:[capacity,booking,escalation]];
 if(j===0)return ['客服咨询',/实时状态/.test(context)?[escalation,query,owner]:[query,escalation,owner]];
 if(j===2)return ['新人带教',/找不到操作/.test(context)?[teach,checklist,quiz]:[checklist,teach,quiz]];
 if(j===3)return ['商机跟进',/交接/.test(context)?[owner,handoff,queue]:[handoff,owner,queue]];
 if(j===4)return ['经营周报',/去重|重复行/.test(context)?[unique,summary,compare]:/变化|波动/.test(context)?[compare,summary,unique]:[summary,unique,compare]];
 return ['通用办公',[fieldDemo,handoff,unique]];
}

function mountCases(root,j,history){
 const [name,items]=caseBook(j,history.map(t=>t.q).join(' '));
 const state=items.map(item=>item.initial);
 root.innerHTML='<div class="caseHead"><b>'+name+' · 试试这 3 个案例</b><small>模拟数据 · 仅本机演示</small></div>'+
  '<div class="caseTabs" role="group" aria-label="技术案例">'+items.map((item,i)=>'<button type="button" aria-pressed="false"><span>0'+(i+1)+'</span>'+item.name+'</button>').join('')+'</div><div class="caseBody"></div>';
 const tabs=[...root.querySelectorAll('button')],body=root.querySelector('.caseBody');
 function open(i){
   const item=items[i];
   tabs.forEach((t,k)=>t.setAttribute('aria-pressed',k===i?'true':'false'));
   const choice=item.options?'<select id="caseInput">'+item.options.map((s,k)=>'<option value="'+k+'">'+s+'</option>').join('')+'</select>':
     '<div class="slider"><input type="range" id="caseInput" min="1" max="'+item.max+'"><output for="caseInput"></output></div>';
   body.innerHTML='<div class="tech"><b>'+item.tech+'</b><label for="caseInput">'+item.label+'</label></div>'+choice+
     '<div class="outcome" aria-live="polite"><b></b><p></p></div>';
   const input=body.querySelector('#caseInput');
   input.value=state[i];
   function update(){
     const n=state[i]=Number(input.value);
     if(!item.options)body.querySelector('output').textContent=n;
     const [headline,reason]=item.show(n,item.options?.[n]);
     body.querySelector('.outcome b').textContent=headline;
     body.querySelector('.outcome p').textContent=reason;
   }
   input.oninput=input.onchange=update;update();
 }
 tabs.forEach((tab,i)=>tab.onclick=()=>open(i));
 open(0);
}
if(typeof module!=='undefined')module.exports={caseBook};
