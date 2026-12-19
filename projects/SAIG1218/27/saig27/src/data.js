const layout = {
 prices:['item','unit','price','mode','rate','source'],
 needs:['site','item','w','h','scale','qty','times'],
 lines:['site','item','unit','w','h','scale','qty','times','price','mode','rate','amount'],
 bill:['title','tax','total','words','note']
};
const labels={site:'点位',item:'物料',unit:'计价单位',w:'宽 / 长',h:'高',scale:'尺寸单位',qty:'数量',times:'场次',price:'单价',mode:'单价口径',rate:'税率 %',amount:'原行金额',source:'价格依据',title:'项目名称',tax:'原税额',total:'原含税合计',words:'原金额大写',note:'备注'};
const names={lines:'报价明细',needs:'点位清单',prices:'价格表',bill:'原单汇总'};
const scenarios=['市集 · 五处错漏','市集 · 正确对照','音乐会 · 公开明细','市集 · 合计相同仍有错','空白项目'];
function example(i){
 const d={bill:{title:'春日创意市集',tax:'112.51',total:'1803.85',words:'壹仟捌佰零叁元捌角伍分',note:'按两校公开限价构造演示约定价。点位、税率均为模拟。'},prices:[],needs:[],lines:[]};
 function add(site,item,unit,qty,price,amount,source,w='',h='',scale='m',mode='未税',rate=6,times=1){
   const p={item,unit,price:String(price),mode,rate:String(rate),source};
   const n={site,item,w:String(w),h:String(h),scale,qty:String(qty),times:String(times)};
   d.prices.push(p);d.needs.push(n);d.lines.push({...n,...p,amount:String(amount)});delete d.lines.at(-1).source;
 }
 if(i===4){d.bill={title:'新建项目',tax:'',total:'',words:'',note:''};return d}
 if(i===2){
   d.bill={title:'户外音乐会 · 两场',tax:'181.60',total:'18341.60',words:'壹万捌仟叁佰肆拾壹元陆角整',note:'天津茱莉亚学院公开支付明细，核算优惠前合计。另列优惠价 12,000 元。'};
   [['T 形桁架','组',4,450,3600],['光束灯','台',8,240,3840],['染色筒灯','台',24,80,3840],['观众灯','台',4,450,3600],['搭建人工','人',2,300,1200],['运输','车次',2,520,2080]].forEach(([item,u,q,p,a],j)=>add(j<4?'舞台':'后勤',item,u,q,p,a,'音乐会支付明细 · 第 7 页','','','m','未税',1,2));
   return d;
 }
 const a='西南财大 · 限价改编',b='广外 · 含税限价改编';
 add('主舞台','高清喷绘','㎡',1,24.5,'439.04',a,6.4,2.8);
 add('签到区','写真 KT 板','㎡',2,48,'276.48',b,120,240,'cm','含税');
 add('入口','易拉宝','套',2,70,140,a);
 add('主舞台','横幅','米',1,12.6,'100.80',a,8000,'','mm');
 add('导视区','X 展架','套',4,56,224,a);
 add('入口','旗帜布','面',2,89,178,b,'','','m','含税',13);
 add('服务台','工作吊牌','张',30,3.5,105,a);
 add('展廊','PP 背胶','㎡',4,35,280,b,1,2,'m','含税');
 if(i===0){
   d.lines[0].price='245';d.lines[6].qty='3';d.lines[5].rate='3';d.lines.splice(4,1);
   d.bill.words='壹仟捌佰零叁元伍角捌分';
 }
 if(i===3){
   d.lines[0].amount='539.04';d.lines[1].amount='176.48';
   d.lines[2].site='后门';d.lines[4].qty='2';d.lines.push({...d.lines[4]});
   d.lines[4].amount='112';d.lines[8].amount='112';
   d.lines[5].unit='套';
 }
 return d;
}
