'use strict';
const menu={'鱼籽炸酱面':18,'热干面':6,'牛肉面':20,'卤蛋':2,'豆浆':3,'凉面':8,'酸梅汤':4,'矿泉水':2};
const weather={'晴天':[1.05,'Sun'],'多云':[1,'CloudSun'],'阴天':[.98,'Cloudy'],'小雨':[.90,'CloudRain'],'大雨':[.78,'CloudRain'],'下雪':[.8,'CloudSnow']};
function dateString(t=new Date()){return [t.getFullYear(),String(t.getMonth()+1).padStart(2,'0'),String(t.getDate()).padStart(2,'0')].join('-')}
function shift(d,n){let t=new Date(d+'T12:00'); t.setDate(t.getDate()+n);return dateString(t)}
const weekday=d=>new Date(d+'T12:00').getDay();
function number(s){
  s=s.replace(/两|俩/g,'二').replace(/〇/g,'零');
  if(s==='半')return .5;
  if(s.includes('点')){let [a,b]=s.split('点');return number(a)+Number('0.'+[...b].map(x=>number(x)).join(''))}
  s=s.replace(/[零一二三四五六七八九]/g,x=>'零一二三四五六七八九'.indexOf(x));
  if(!/[十百千万]/.test(s))return Number(s);
  let total=0,part=0,buf='';
  for(let c of s){
    if(c==='万'){total+=(part+Number(buf))*10000;part=0}
    else if('十百千'.includes(c))part+=(buf===''?1:Number(buf))*({十:10,百:100,千:1000}[c]);
    else {buf+=c;continue}
    buf=''
  }
  return total+part+Number(buf)
}
function parseSpeech(input){
 const N='[0-9零〇一二两三四五六七八九十百千万点半.]+',U='公斤|千克|毫升|斤|克|两|升|碗|份|包|袋|瓶|桶|个|杯|箱|盘|件|盒|根|把|颗|块';
 const another=new RegExp('(?:还有|以及|加上|和|又|另外|然后|再|还|[,，、;；。])(?=(?:[@#]|(?!每|单价|一(?:斤|碗|份|个|杯)\\d|共|总|花|付|收)(?:[\\u4e00-\\u9fff]{0,9}?)'+N+'(?:'+U+')(?!钱|[\\d一二三四五六七八九十]+元)))','g');
 let s=input.normalize('NFKC').replace(/\s/g,'').replace(/(?<!\d)\.|\.(?!\d)/g,'')
 .replace(/(?:鱼[子仔籽紫]|于子|雨子)?[炸杂扎渣查乍]酱面/g,'鱼籽炸酱面').replace(/热[甘肝感]面/g,'热干面').replace(/[鲁芦卤乳滷]蛋/g,'卤蛋')
 .replace(/块钱/g,'元').replace(/块(?=[零一二三四五六七八九\d]|$|[，,。；;]|和|又|还|再)/g,'元').replace(/元钱/g,'元')
 .replace(/^(?:天|今儿个?|今|咱们|我|嗯|呃|那个|然后|啊)(?=卖|进|买|采购|售出)/,'').replace(/今天|今日|早餐|午餐|晚餐|早饭|午饭|晚饭|早市|午市|晚市|早上|上午|下午|晚上|中午|总计|一共|总共|合计|共计|我们|店里|刚才|刚刚/g,'')
 .replace(/(?:外卖|堂食|现金|扫码|微信|平台)(?=收款|到账|到帐|入账|收入)/g,t=>t==='外卖'?'平台外送':t)
 .replace(/^((?:平台外送|堂食|现金|扫码|微信|平台)?)(?:收款|到账|到帐|入账|收入|营业额|销售额|营收|收了|收到)(?:了|是|为)?/,'@$1收款')
 .replace(/^(?:支出|付了|付款|支付|花费|花了)(?:了)?/,'#采购款')
 .replace(/(?:卖出|卖掉|销售|售出|卖|出了)(?:了)?/g,'@')
 .replace(/(?:进货|进了货|采购|买入|买进|购进|购入|买|进)(?:了)?/g,'#')
 .replace(/([0-9零一二两三四五六七八九十百.点]+)元一(斤|碗|份|个|杯)/g,'每$2$1元')
 .replace(/([,，、;；。])(?=一(?:斤|碗|份|个|杯)(?:[0-9零一二两三四五六七八九十百]+元))/g,'')
 .replace(new RegExp('(?:[,，、;；。])?一('+U+')(?='+N+'元)','g'),(m,u,offset,src)=>new RegExp(N+'(?:'+U+')').test(src.slice(0,offset).split(/[@#]/).pop())?'每'+u:m)
 .replace(/#+/g,'#').replace(/@+/g,'@').replace(another,'|').replace(/[，,。！？、；;!？?：:「」“”]/g,'');
 if(/\d+\.\d+[角毛]|没|不|取消|退|昨天|明天|负|减|少算|^\s*$|[-+]/.test(s))return [];
 let out=[],kind='';
 for(let part of s.split('|')){
   if(!part)continue;
   const chunks=part.split(/(?=[@#])/);
   if(chunks[0]&&!/^[@#]/.test(chunks[0])&&chunks.length>1) chunks.splice(0,2,chunks[0]+chunks[1]);
   for(let p of chunks){
    if(p.includes('@'))kind='sale';else if(p.includes('#'))kind='buy';
    if(!kind) return [];
    p=p.replace(/[@#]/g,'');
    let q=p.match(new RegExp('('+N+')('+U+')(半)?'));
    // 没说实物数量的收支按一笔总额入账，不虚构销量。
    if(!q){
      const lump=p.match(new RegExp('^([^0-9零〇一二两三四五六七八九十百千万点半.]*?)('+N+')元([零一二三四五六七八九0-9]{1,2})?(?:角|毛)?$'));
      if(!lump || /单价|每/.test(p))return [];
      const name=lump[1].replace(/(?:用掉|用了|合共|花费|花|付|支付|共|总价|收)(?:了)?$/,'').replace(/^平台外送/,'外卖')||(kind==='sale'?'销售收款':'进货');
      let cents=Math.round(100*number(lump[2]))+(lump[3]?number(lump[3])*(lump[3].length===1?10:1):0);
      if(!Number.isSafeInteger(cents)||cents<=0)return [];
      out.push({kind,name,qty:1,unit:'笔',cents});continue
    }
    let qty=number(q[1])+(q[3] ? .5 : 0),unit=q[2];
    let rest=p.replace(q[0],'').replace(/(\d+|[零一二两三四五六七八九十百]+)元一(斤|碗|份|个|杯)$/,'每$2$1元');
    const price=rest.match(new RegExp('(?:每(?:一)?(?:'+U+')|单价(?:是|为)?|一(?:'+U+'))?('+N+')(?:元(?:([零一二三四五六七八九\\d]{1,2})(?:毛|角)?)?|毛|角|$)'));
    let name=rest.split(/每|单价|合共|花|收|付|用掉|共|价格|总价|计|价钱|卖了|一斤|一碗|一个|一份|一杯/)[0];
    if(price)name=name.replace(price[0],'');
    name=name.replace(/^(的|了|共)+|的$|钱$/g,'');
    if(!name||name.length>18||/[\d十百千万元]/.test(name))return [];
    let cents=0;
    if(price){
      let v=number(price[1]);
      if(price[2])v+=number(price[2])/(price[2].length===1?10:100);
      else if(/[毛角]$/.test(price[0]))v/=10;
      cents=Math.round(v*100*(/每|单价|^一(?:斤|碗|份|个|杯)|元一(?:斤|碗|份|个|杯)/.test(price[0]+' '+rest)?qty:1))
    }else if(kind==='sale'&&Object.hasOwn(menu,name))cents=Math.round(menu[name]*100*qty);
    out.push({kind,name,qty,unit,cents})
   }
 }
 return out
}
function demo(today){
 let rows=[],r=381;
 const rnd=n=>{r=r*16807%2147483647;return r%n};
 for(let i=29;i>=0;i--){
   const date=shift(today,-i),plus=[0,6].includes(weekday(date))?12:0;
   function row(time,kind,name,qty,unit,price){rows.unshift({date,time,kind,name,qty,unit,cents:Math.round(qty*price*100),id:'d'+rows.length})}
   row('06:20','buy','鲜面条',42+rnd(9),'斤',3);
   row('06:38','buy','猪肉',9+rnd(5),'斤',15);
   row('07:05','buy','鱼籽',3+rnd(3),'斤',36);
   row('12:15','sale','豆浆',17+rnd(16),'杯',3);
   row('14:30','sale','卤蛋',22+rnd(17),'个',2);
   row('18:26','sale','牛肉面',12+rnd(8)+Math.floor(plus/3),'碗',20);
   row('19:10','sale','热干面',24+rnd(14)+Math.floor(plus/2),'碗',6);
   row('19:42','sale','鱼籽炸酱面',52+rnd(23)+plus,'碗',18)
 }
 return rows
}
function totals(rows){
 const t={sale:0,buy:0,bowls:0};
 for(let r of rows){t[r.kind]+=r.cents;if(r.kind==='sale'&&isBowl(r))t.bowls+=r.qty}
 t.net=t.sale-t.buy;return t
}
function isBowl(r){return r.unit==='碗'||(r.unit==='份'&&r.name.endsWith('面'))}
function prep(rows,date,w){
 let history=rows.filter(r=>r.date>=shift(date,-6)&&r.date<=date&&r.kind==='sale'&&isBowl(r));
 let days=new Set(history.map(r=>r.date)).size;
 let factor=weather[w][0],sum=totals(history).bowls,base=sum/(days||1);
 const count=Math.max(0,Math.ceil(base*factor-1e-9));
 const shares=Object.create(null);for(let r of history)shares[r.name]=(shares[r.name]||0)+r.qty;
 const plan=Object.entries(shares).map(([name,n])=>({name,n,raw:n*count/sum,qty:Math.floor(n*count/sum)}));
 let left=count-plan.reduce((n,r)=>n+r.qty,0);
 plan.sort((a,b)=>(b.raw-b.qty)-(a.raw-a.qty)).slice(0,left).forEach(r=>r.qty++);
 plan.sort((a,b)=>b.qty-a.qty);
 const bowls=name=>plan.find(r=>r.name===name)?.qty||0;
 const kg=g=>Math.ceil(g/100)/10;
 let materials=[['鲜面条',kg(count*150),'每碗 150 克','Wheat'],['鱼籽',kg(bowls('鱼籽炸酱面')*15),'每碗炸酱面 15 克','Droplets'],['猪肉',kg(bowls('鱼籽炸酱面')*45),'每碗炸酱面 45 克','Beef'],['牛肉',kg(bowls('牛肉面')*60),'每碗牛肉面 60 克','Beef'],['芝麻酱',kg(bowls('热干面')*25),'每碗热干面 25 克','Sprout']].filter(a=>a[1]);
 return {days,sum,base,count,plan,materials,factor}
}
if(typeof module!=='undefined')module.exports={parseSpeech,number,prep,demo,totals,shift,weekday}

