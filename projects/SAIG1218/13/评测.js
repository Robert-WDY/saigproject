async()=>{let r=[];const t=(name,ok,actual='')=>r.push({name,ok,actual})
t('非分金额拒绝',money('2.005')===0);t('单笔超限',start('a',5001,5)!=='已冻结')
$('fee').value='7.35';document.querySelector('.primary').click();await navigator.locks.request('tun13-book',()=>{});t('界面冻结',held()===735&&db.balance===49265)
t('未接不放款',!act(1,'确认收货'));act(1,'接单');act(1,'确认收货');t('到帐',db.paid===735&&held()===0)
t('重复无效',!act(1,'确认收货')&&db.paid===735);start('b',4000,1);await new Promise(r=>setTimeout(r,2200));t('自动退款',held()===0&&db.balance===49265)
start('c',5000,60);act(3,'接单');act(3,'提出争议');t('争议锁定',!act(3,'确认收货')&&held()===5000);act(3,'仲裁退回')
t('人工退回',db.balance===49265);t('日累计含退款',start('d',2300,5)!=='已冻结');start('e',2265,60);act(4,'接单');act(4,'提出争议');act(4,'仲裁放款')
t('恰达日限',db.paid===3000);t('逐条守恒',db.logs.length===13&&db.logs.every(x=>x.p+x.h+x.b===50000),db.logs.length);t('逐单唯一终态',[1,2,3,4].every(i=>db.logs.filter(l=>l.id===i&&/退回|放款|确认收货/.test(l.reason)).length===1));go(4);$('single').value='2';$('daily').value='10';limits();sync();t('双限持久化',db.cap===200&&db.day===1000);db.list.forEach(x=>x.day='昨日');t('自然日归零',used()===0&&start('新日',201,60)!=='已冻结');return r}
