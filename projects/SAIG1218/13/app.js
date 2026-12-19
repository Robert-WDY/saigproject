const seed=()=>({balance:50000,paid:0,list:[],logs:[],cap:5000,day:12000})
let db=JSON.parse(localStorage.getItem('tun13v2')||'null')||seed()
const yuan=n=>(n/100).toFixed(2),money=s=>/^\d{1,6}(\.\d{1,2})?$/.test(s)?Math.round(+s*100):0,held=()=>db.list.filter(x=>x.s<3).reduce((a,x)=>a+x.f,0),used=()=>db.list.filter(x=>x.day===new Date().toDateString()).reduce((a,x)=>a+x.f,0),states=['待接单','已接单','争议中','已放款','已退款']
function sync(){db=JSON.parse(localStorage.getItem('tun13v2')||'null')||seed()}
function txn(fn){return navigator.locks?navigator.locks.request('tun13-book',()=>{sync();fn()}):(sync(),fn())}
addEventListener('storage',ev=>{if(ev.key==='tun13v2'){sync();if(page===2||page===3)go(page,'账本已同步')}})
function settle(id,a){if(a.startsWith('仲裁')&&!confirm('仅限模拟人工仲裁员。请核实凭据，确认执行'+a+'？'))return;txn(()=>{let ok=act(id,a);go(2,ok?'处理完成':'已变更，拒绝重复操作')})}
function store(){localStorage.setItem('tun13v2',JSON.stringify(db))}
function record(x,reason){db.logs.unshift({id:x.id,t:new Date().toLocaleString(),reason,f:x.f,b:db.balance,h:held(),p:db.paid});store()}
function start(name,f,sec){
 if(!name||!Number.isInteger(f)||f<=0||!Number.isInteger(sec)||sec<1||sec>86400)return '请填写事项、正金额与 1–86400 的整数秒数'
 if(f>db.cap||used()+f>db.day||f>db.balance)return '超过单笔、每日上限或可用余额'
 let x={name,id:db.list.length+1,f,s:0,until:Date.now()+sec*1000,day:new Date().toDateString()}
 db.list.unshift(x);db.balance-=f;record(x,'冻结');return '已冻结'
}
function act(id,a,now=Date.now()){
 let x=db.list.find(x=>x.id===id);if(!x)return false
 if(x.s===0&&now>=x.until)a='超时退回'
 let next=[{'接单':1,'超时退回':4},{'确认收货':3,'提出争议':2},{'仲裁退回':4,'仲裁放款':3}][x.s]?.[a]
 if(!Number.isInteger(next)||a==='超时退回'&&now<x.until)return false
 x.s=next;if(next===3)db.paid+=x.f;if(next===4)db.balance+=x.f;record(x,a);return true
}
function scan(){let changed=false;for(let x of db.list)if(!x.s&&x.until<=Date.now())changed=act(x.id,'超时退回')||changed;if(changed)go(page,'超时未接单，已自动退回')}
setInterval(()=>txn(scan),750)
function send(){let s=start(v('name'),money(v('fee')),+v('sec'));if(s==='已冻结')go(2,s);else say(s)}
function limits(){let a=money(v('single')),b=money(v('daily'));if(!a||b<a||a>5000)return say('单笔须在 0.01–50，每日不低于单笔');db.cap=a;db.day=b;store();go(4,'已保存，已有订单不受影响')}
function view(i){
 let head=stats({'主人可用':yuan(db.balance),'担保冻结':yuan(held()),'跑腿员所得':yuan(db.paid)})
 let list=db.list.map(x=>line('<mark>#'+x.id+'　'+states[x.s]+'</mark>　'+e(x.name)+'　¥'+yuan(x.f)+(x.s?'':'　截止 '+new Date(x.until).toLocaleTimeString())+' '+([['接单'],['确认收货','提出争议'],['仲裁退回','仲裁放款'],[],[]][x.s]).map(a=>btn(a,"settle("+x.id+",'"+a+"')")).join(''))).join('')
 return head+[
 box('创建一笔托管',field('帮我做什么','name','食堂带一份午餐')+field('跑腿费 · 元','fee','6.50')+field('超时秒数','sec','60','number')+btn('确认冻结并发布','txn(send)','primary')+' 今日已用 '+yuan(used())+' / '+yuan(db.day)),
 box('处理队列',list||'暂时没有订单。发起一笔后在这里接单、确认或仲裁。')+box('角色说明','接单由跑腿员操作。收货与争议由主人发起，争议只能由人工仲裁。'),
 box('资金守恒 · 合计 '+yuan(db.balance+held()+db.paid),db.logs.map(l=>line('#'+l.id+' '+l.t+'　'+l.reason+'　¥'+yuan(l.f)+'　余额 '+yuan(l.b)+' · 冻结 '+yuan(l.h)+' · 所得 '+yuan(l.p))).join('')||'期初主人余额 500.00，尚无流水'),
 box('下单前校验',field('单笔上限（最高50）','single',yuan(db.cap))+field('每日上限','daily',yuan(db.day))+btn('保存上限','txn(limits)','primary')+btn('重置虚拟账本',"if(confirm('重置演示积分及流水？')){db=seed();store();go(1)}")),
 box('担保路径',['发起 → 限额与余额校验 → 冻结 → 待接单','待接单 → 到时未接 → 原账户退回','已接单 → 主人确认收到 → 放款','已接单 → 提出争议 → 暂停结算 → 人工仲裁 → 放款或退回','已结算 → 拒绝重复操作'].map(line).join(''))][i-1]
}
window.core={start,act,held,money};txn(scan)
