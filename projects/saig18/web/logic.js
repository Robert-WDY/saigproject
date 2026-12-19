'use strict';
const menu={'鱼籽炸酱面':18,'热干面':6,'牛肉面':20,'卤蛋':2,'豆浆':3,'凉面':8,'酸梅汤':4,'矿泉水':2};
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
if(typeof module!=='undefined')module.exports={parseSpeech,number,demo,totals,shift,weekday}


// A spoken order may contain several line items. Only the review step persists them.
const spokenNumber='[0-9零〇一二两三四五六七八九十百千万点半.]+';
const amountPattern=spokenNumber+'(?:元|块钱?)(?:[零一二三四五六七八九0-9]{1,2}(?:角|毛)?)?';
const itemUnit='(?:千克|公斤|斤|克|盒|包|袋|盘|碗|份|杯|个|瓶|件|桶|箱|根|把|升|毫升|颗)';
function amountInCents(s){
 const [whole,fraction]=s.split(/块钱?|元/);
 const part=(fraction||'').replace(/[角毛]/g,'');
 return Math.round(number(whole)*100)+(part?number(part)*(part.length===1?10:1):0)
}
// A sale verb followed only by money can close the previous item.
// Run before inserting order boundaries so the amount never becomes a second sale.
function saleReceipts(text){
 const n=spokenNumber,u=itemUnit;
 const price='(?:'+amountPattern+'|'+n+'(?=[,。;\\n]|$))';
 const hasGoods=new RegExp(n+u);
 const cash=s=>/元|块/.test(s)?s:s+'元';
 const channel='(?:微信|支付宝|扫码|现金)';
 const paid=channel+'(?:收款|到账|收了|支付|付了|收到)?';
 const verb='(?:卖出(?:了)?|卖掉了|卖了|卖|销售收款|销售额|营业额|收入|收款|收到|收了|'+paid+')';
 const receipt=new RegExp('((?:一共|总共|合计|总计|共计|共)?)('+verb+')(?:是|为|了)?[,]?('+price+')','g');
 const per=new RegExp('(?<![0-9一二三四五六七八九十百])(?:每一?|一|1)('+u+')卖(?:出)?了?(?='+price+')','g');
 const unitPrice=new RegExp('卖(?:出)?了?('+n+'(?:元|块钱?))(?:一|1)('+u+')(?=[,。;\\n]|$)','g');
 const repeated=new RegExp('('+amountPattern+')[,。]*$');
 const splitPay=new RegExp('('+paid+')('+amountPattern+')[,。]?('+paid+')('+amountPattern+')','g');
 function followsGoods(left){
   const segment=left.split(/[;\n]|第[一二三四五六七八九十0-9]+单|下一单/).pop();
   const action=segment.match(/进货|买了|进了|采购|购入|支出|卖了|卖出|销售|售出/g)?.at(-1);
   return hasGoods.test(segment)&&(!action||/卖了|卖出|销售|售出/.test(action))
 }
 return text.replace(per,(m,unit,i,src)=>hasGoods.test(src.slice(0,i))?'每'+unit:m)
   .replace(unitPrice,(m,amt,unit,i,src)=>followsGoods(src.slice(0,i))?'每'+unit+amt:m)
   .replace(splitPay,(m,a,x,b,y,i,src)=>followsGoods(src.slice(0,i))?'收了'+((amountInCents(x)+amountInCents(y))/100).toFixed(2)+'元':m)
   .replace(receipt,(m,total,verb,value,i,src)=>{
     const left=src.slice(0,i);
     if(/(?:外|另|另外|再|又|还|每|少|实|最终|实际|优惠后|合计已)$/.test(left)||/^(?:的)/.test(src.slice(i+m.length)))return m;
     if(!followsGoods(left)){
       if(/^(?:一共|总共|合计|共计|总计)?卖(?:出)?了?$/.test(total+verb)&&/^(?:今天|今日|早上|上午|中午|下午|晚上|[,。])*$/.test(left))return '收款'+cash(value);
       return m
     }
     const last=left.match(repeated);
     if(last&&!/(?:每|单价)[^,。]*$/.test(left)){
       if(amountInCents(last[1])===amountInCents(cash(value)))return '';
       if(!total)return '金额待核对'
     }
     const combined=total||/^(销售额|营业额)$/.test(verb);
     return (combined?'一共':'收了')+cash(value)
   })
}
// Normalize customer, channel, time and settlement cues before parsing line items.
// Repeated goods alone aren't evidence of distinct customers.
function naturalSpeech(input){
 const n=spokenNumber,u=itemUnit,amount=amountPattern;
 const product='(?:鱼[子籽]炸酱面|炸酱面|牛肉面|热干面|凉面|豆浆|卤蛋|酸梅汤|矿泉水|鲜面条|面条|猪肉|牛肉|面粉|黄瓜|鸡蛋|芝麻酱|鱼籽)';
 let s=saleReceipts(input.normalize('NFKC').replace(/[ \t]/g,'').replace(/[，、]/g,','))
  .replace(/^(?:嗯|呃|啊|那个|我(?:们)?|咱们|,)+(?=今天|刚才|早上|下午|上午|晚上|中午|卖|进|买|采购)/,'')
  // Recover pauses within known names without joining unrelated words.
  .replace(/(牛肉|热干|凉|炸酱),面(?!条)/g,'$1面')
  .replace(/鱼子(?!酱)/g,'鱼籽')
  .replace(/豆,浆|卤,蛋|面,条|猪,肉|黄,瓜|鸡,蛋|矿泉,水|酸梅,汤/g,m=>m.replace(',',''))
  .replace(new RegExp('(?<!外)(卖|进|买)(?='+n+u+')','g'),'$1了')
  .replace(new RegExp('(?:又|再)来(?='+n+u+')','g'),'\n卖了')
  .replace(new RegExp('(收了|实收|共收|一共|合计|总共|花了|付了)('+n+')(?=[,。;\\n]|$)','g'),'$1$2元')
  .replace(/(?:刚才|前面|后面|接着|又来|后来|接下来|然后|还有|再来|另外|另|下|有)?(?:那|这)?(?:一|1)?(?:位|个)?(?:客人|顾客|客户|人)(?:又|还)?(?:买了|买走了|点了|点|要了|要|来|拿了|带走了|付了)/g,'\n卖了')
  .replace(/(?:接着|紧接着|随后|后面|后来|还有|另外|然后|再|又|还)+(?=卖|买|进|采购|售出|收款|付了|堂食|外卖|点了)/g,',')
  .replace(/(?:今天|今日|早上|上午|中午|下午|晚上|早饭|午饭|晚饭|早餐|午餐|晚餐|早市|午市|晚市|店里|刚才)+[,:]*/g,',')
  .replace(/(?:堂食|外卖|打包|到店|店里)(?!(?:收款|到账|到帐|入账|收入))(?:卖出了|卖出|卖了|出了|出餐|卖|是)?/g,'\n卖了')
  .replace(/(?:微信|现金|支付宝|扫码|平台|堂食|外卖)(?:收款|到账|到帐|收入|收了)/g,m=>'\n'+m.replace(/收了$/,'收款'))
  .replace(/(?:送来|进来|购进|补了|进的是|购入了|新进了|进回来|进回来了)(?=[0-9一二三四五六七八九十两半])/g,'进了')
  .replace(/(?:卖掉了|卖出去|卖出了|卖得|卖出去了|出售了|售出了|出了)(?:了)?/g,'卖了')
  .replace(/(?:后面|接着|然后|另外|同时|再|又|还)+[,，]*/g,(m,idx,src)=>/^(?:进|卖|采购|买|售出|收款|支出|进货)/.test(src.slice(idx+m.length))?',':m)
  .replace(/(?:后面|接着|然后|另外|同时|再|又|还)+(?=,)/g,',')
  .replace(/,+/g,',').replace(/(^|[\n;。]),+/g,'$1')
  .replace(/(?:另一个|下一位|下一桌|换了一桌|接下来一个)(?:点了|要了|买了)/g,'\n卖了')
  .replace(new RegExp('(^|[,。;\\n])('+product+')[,]?(?:又|还)?(卖了|卖出|售出|销售了|进了|买了)(?='+n+u+')','g'),'$1$3$2')
  .replace(new RegExp('(?:收了|收款)('+amount+'),?(?=('+n+u+product+'))','g'),(m,price,goods,idx,src)=>{
    const prior=src.slice(0,idx).split(/[\n;。]/).pop();
    return new RegExp(n+u).test(prior)?m:'收款'+price+'¦'
  })
  .replace(new RegExp('收款('+amount+')¦('+n+u+product+')','g'),'卖了$2收了$1')
  .replace(new RegExp('((?:收了|实收|实付|收款|共收|一共|共计|合计)'+amount+')[,。]?(?=(?:'+n+u+'|'+product+n+u+'))','g'),'$1\n')
  .replace(/([元块钱角毛])[,。]?(?=(?:收款|收入|营业额|支出|付了|收了))/g,'$1\n')
  .replace(new RegExp('(^|[,。;\\n])('+n+u+product+')(?:一共)?(?:花了|用了|付了)('+amount+')','g'),'$1进了$2花了$3')
  .replace(new RegExp('(^|[,。;\\n])(?:再|还|又)?(?:点了|要了|来了|来)(?='+n+u+')','g'),'$1卖了')
  .replace(new RegExp('(?:^|\\n)进货[,，]?(?='+n+u+'|'+product+')','g'),m=>m.replace(',',''))
  .replace(/[,，]+(?=,|。|$)/g,'')
  .replace(/,+(?=\n)/g,'');
 return s
}
function splitOrders(input){
 const trim=s=>s.replace(/^[,，。;；、:：!！\s]+|[,，。;；、:：!！\s]+$/g,'');
 const text=naturalSpeech(input)
  .replace(/(?:第[零〇一二两三四五六七八九十百0-9]+(?:位|个)(?:顾客|客人|客户)|(?:再来|还有|接着|另外|又来)?[一1]单(?!价))(?=点了|买了|是|要了|卖|来|[,，]|[0-9一二两三四五六七八九十])/g,m=>m.startsWith('一单')||m.startsWith('1单')?m:'\n')
  .replace(/(^|[，,;。])(?:[一1]单|新订单|下一位)(?=点了|买了|是|要了|卖|来|[,，]|[0-9一二两三四五六七八九十])/g,'\n')
  .replace(/(?:今天|刚才|接下来|然后)?(?:第[零〇一二两三四五六七八九十百0-9]+(?:个)?(?:订单|单|笔|桌)|下(?:一|1)?(?:笔|单|桌)|另(?:外)?(?:一|1)(?:单|笔)|再来(?:一|1)单|[0-9一二三四五六七八九十]+号桌)(?:是|为|点了|要了|要|来)?/g,'\n')
  .replace(/[,;。]?然后(?=卖|买|进|采购|售出)/g,'，')
  .replace(/(?:又|还|再|另外)(?=卖|买|进|采购|售出|收款)/g,'，')
  .replace(/(?<!外)(?=卖出|卖了|售出|进了|进货|采购|购入|买了|支出)/g,'§')
  .replace(/(?:卖了§卖了|进了§进了)/g,m=>m.slice(0,2))
  .replace(/进货§买了/g,'进货').replace(/采购§买了/g,'采购');
 const result=[];
 for(const raw of text.split(/[\n;；]+/)){
   let s=trim(raw);
   if(!s)continue;
   // Keep subject-first phrases (e.g. 牛肉面卖了十五碗) with their verb.
   const parts=s.split('§');
   if(parts.length>1 && !new RegExp(spokenNumber+itemUnit+'|元|块').test(parts[0]))parts.splice(0,2,parts[0]+parts[1]);
   for(let p of parts){
     p=trim(p.replace(/(?:然后|以及|还有|接着|另外|再|和|又|还)$/,''));
     if(p&&!/^(今天|今日|另外|然后|还|又|再|接着|还有)$/.test(p))result.push(p)
   }
 }
 return result
}
function adjustOrder(lines,target){
 const before=lines.reduce((a,l)=>a+l.cents,0);
 if(!Number.isSafeInteger(target)||target<=0)return false;
 if(lines.length===1){lines[0].cents=target;return true}
 const missing=lines.filter(l=>!l.cents);
 if(missing.length===1&&target>before){missing[0].cents=target-before;return true}
 if(missing.length||before<=0)return false;
 const parts=lines.map((l,i)=>({i,raw:l.cents/before*target}));
 const cents=parts.map(x=>Math.floor(x.raw));
 const diff=target-cents.reduce((a,b)=>a+b,0);
 parts.sort((a,b)=>(b.raw-cents[b.i])-(a.raw-cents[a.i])).slice(0,diff).forEach(p=>cents[p.i]++);
 if(cents.some(c=>c<=0))return false;
 lines.forEach((l,i)=>l.cents=cents[i]);return true
}
function interpretOrder(source){
 let text=source.replace(/^(?:是|来一单|这一单|点了|要了|来|有|来了)/,'').replace(/[，。；、]/g,',');
 const action=/(?:卖|进货|进了|进一|买|购|售出|销售|收款|到账|到帐|收入|营业额|营收|收了|收到|付了|支付|付款|支出|花费|花了)/;
 const hasQuantity=new RegExp(spokenNumber+itemUnit).test(text);
 const money=new RegExp('(?:实际收了|实收(?:了)?|实付(?:了)?|最终收(?:到|了)?|总价|一共|总共|合计|共计|收了|共)(?:是|为|花了|收了?|支付了|付了?)?('+amountPattern+')','g');
 const cut=new RegExp('(?:整单|满减|一共|总共)?(?:优惠|少收|减免|立减|减了|减去|便宜|抹零|满减)(?:了)?('+amountPattern+')','g');
 let total,discount=0,rate,ambiguous=false;
 if(hasQuantity){
   text=text.replace(cut,(match,value)=>{discount+=amountInCents(value);return ''})
    .replace(/打([零一二三四五六七八九点0-9.]+)折/g,(match,v)=>{rate=number(v);rate/=rate>10?100:10;return ''})
    .replace(money,(match,value)=>{total=amountInCents(value);return ''})
 }
 if(/优惠|减免|满减|打折|退|取消|不要|不是|不对|错了|说错|应该是|改成|更正|少算|抹零|实收|实付|便宜|折扣|[+-]/.test(text))ambiguous=true;
 text=text.replace(/,+$/,'').replace(/^(?:今天|今日)?(?:又|再|还|另外)/,'')
   .replace(new RegExp('(?:再加|加上|加|搭配|外加)(?='+spokenNumber+itemUnit+')','g'),'和')
   .replace(new RegExp('('+spokenNumber+itemUnit+')(?=(?:鱼子炸酱面|鱼籽炸酱面|炸酱面|牛肉面|热干面|豆浆|凉面|卤蛋|酸梅汤|矿泉水)'+spokenNumber+itemUnit+')','g'),(m,qty,pos,src)=>/(?:面|豆浆|卤蛋|汤|水)$/.test(src.slice(0,pos))&&!new RegExp(spokenNumber+itemUnit+'[^,]+$').test(src.slice(0,pos))?qty+'，':qty)
   .replace(/(?:鱼子|鱼籽)?炸酱面/g,'鱼籽炸酱面')
   .replace(new RegExp('(?:鱼籽炸酱面|牛肉面|热干面|豆浆|凉面|卤蛋|酸梅汤|矿泉水|面条|黄瓜|鸡蛋|猪肉)(?='+spokenNumber+itemUnit+'(?!'+spokenNumber+'(?:元|块)))','g'),(m,idx,src)=>{
     const left=src.slice(0,idx);
     return new RegExp(spokenNumber+itemUnit+'$').test(left)?m+'，':m
   });
 const implicit=!action.test(text)&&hasQuantity;
 if(implicit)text=(/进货|实付|采购|成本/.test(source)?'进了':'卖了')+text;
 let rows=ambiguous?[]:parseSpeech(text);
 // Price immediately after quantity, as in “面条20斤60元，鸡蛋30个24元”.
 if(!ambiguous&&text.includes(',')&&!/每|单价/.test(text)){
   const clauses=text.split(new RegExp(',(?=(?:[^,0-9一二三四五六七八九十两]{1,8})?'+spokenNumber+itemUnit+')')).filter(Boolean);
   if(clauses.length>1&&clauses.every(x=>new RegExp(spokenNumber+itemUnit).test(x))){
     const prefix=/买|进|采购|购入/.test(text)?'进了':'卖了';
     const pieces=clauses.map((s,i)=>parseSpeech(i?prefix+s:s));
     if(pieces.every(part=>part.length))rows=pieces.flat()
   }
 }
 const notes=[];
 if(rows.length===1&&rows[0].kind==='sale'&&rows[0].unit==='笔')notes.push('只记收款金额，不增加商品销量');
 if(rows.some(r=>r.name==='鸡蛋'&&r.unit==='克'&&r.qty<30)){notes.push('鸡蛋的单位听起来不对，请核对是个还是克');rows.filter(r=>r.name==='鸡蛋'&&r.unit==='克'&&r.qty<30).forEach(r=>r.unit='')}
 if(rows.length&&rows.some(r=>r.kind!==rows[0].kind||!Number.isFinite(r.qty)||r.qty<=0||!Number.isSafeInteger(r.cents)))rows=[];
 if(rows.length&&(total!==undefined||discount||rate!==undefined)){
   const gross=rows.reduce((a,l)=>a+l.cents,0);
   const discounted=Math.round(gross*(rate??1))-discount;
   const target=total??discounted;
   if((total===undefined&&rows.some(l=>!l.cents))||!adjustOrder(rows,target)){
     rows.forEach(l=>l.cents=0);
     notes.push('无法分摊，请逐项填写实际金额');
   }else{
     if((discount||rate!==undefined)&&total!==undefined&&discounted!==total)notes.push('折算与报数不符，已按实报总额，请核对');
     if(discount)notes.push('优惠 ¥'+(discount/100).toFixed(2));
     if(rate!==undefined)notes.push('折后按 '+Number((rate*100).toFixed(2))+'% 计算');
     if(total!==undefined)notes.push('总额 ¥'+(total/100).toFixed(2));
     if(rows.length>1&&target!==gross)notes.push('已分摊至明细');
   }
 }
 if(!rows.length){
   notes.push('这单没听清，请修改原文或补全明细');
   rows=[{kind:/进货|进了|支出|采购|买/.test(source)?'buy':'sale',name:'',qty:'',unit:'',cents:0}]
 }
 return {source,rows,note:notes.join(' · ')}
}
function orderDrafts(input){
 const parts=splitOrders(input);
 if(parts.some(s=>s.includes('金额待核对')))return [{source:input,rows:[{kind:'sale',name:'',qty:'',unit:'',cents:0}],note:'连续报出的收款金额不同，请核对实际收款后再识别。'}];
 if(/没(?:有)?(?:卖|买|进)|没成交|作废|退货|退款|不要|不是|不对|说错|错了|退了|取消|更正|改成|应该是|算错/.test(input)){
   return [{source:input,rows:[{kind:'sale',name:'',qty:'',unit:'',cents:0}],note:'含否定、退单或更正，请改成实际成交内容再识别。'}]
 }
 const groups=parts.map(interpretOrder);
 return groups.flatMap((g,i)=>{
   if(i&&g.rows[0].kind===groups[i-1].rows[0].kind)return [];
   let end=i+1;
   while(end<groups.length&&groups[end].rows[0].kind===g.rows[0].kind)end++;
   return reconcileTotal(groups.slice(i,end))
 })
}
function reconcileTotal(groups){
 if(groups.length<2)return groups;
 // A trailing combined receipt is a check against the orders, never a new payment.
 const last=groups.at(-1);
 const endTotal=new RegExp('(?:所有订单|全部订单|[两二三四五六七八九十0-9]+单|这几单|以上)?(?:一共|合计|总共|共计|共收)(?:收了?|付了?|花了|是|为)?('+amountPattern+')$');
 const match=last.source.match(endTotal);
 if(!match)return groups;
 const tail=last.source.slice(0,match.index).replace(/[,。]+$/,'');
 const separate=groups.slice(0,-1);
 if(tail)separate.push(interpretOrder(tail));
 const lines=separate.flatMap(g=>g.rows);
 if(!lines.length||!lines.every(l=>l.kind===lines[0].kind))return groups;
 const target=amountInCents(match[1]);
 const reviewed=lines.every(l=>l.name&&l.cents>0);
 const sum=lines.reduce((n,l)=>n+l.cents,0);
 if(reviewed&&target===sum){
   separate.at(-1).note='多单合计 ¥'+(target/100).toFixed(2)+'，已核对';
   return separate
 }
 const lastSum=separate.at(-1).rows.reduce((n,l)=>n+l.cents,0);
 if((/所有订单|全部订单|单|以上/.test(match[0])||(!tail||target!==lastSum&&target>lastSum&&reviewed&&!groups.slice(0,-1).some(g=>/元|块/.test(g.source))))){
   separate.at(-1).note='报出的合计与明细不符，请核对后填写本单金额';
   for(const r of separate.at(-1).rows)r.cents=0;
   return separate
 }
 return groups
}
if(typeof module!=='undefined')Object.assign(module.exports,{orderDrafts,splitOrders})



// Monetary unit: cents. Stock unit: kg, recipe unit: g/bowl. Persist only in the selected book.
function stockDefaults(demo=false){
 const prices=Object.entries(menu).map(([name,price])=>({name,price}));
 const inventory=[
 ['鲜面条','*',150,6,6],['鱼籽','鱼籽炸酱面',15,.35,72],
 ['猪肉','鱼籽炸酱面',45,1.2,30],['牛肉','牛肉面',60,.5,68],['芝麻酱','热干面',25,1,24]
 ].map(([name,dish,grams,kg,cost])=>({name,dish,grams,kg:demo?kg:0,cost:demo?cost:0,reserve:0,since:0}));
 return {period:7,extra:0,inventory,prices}
}
function stockName(name){return name==='面条'?'鲜面条':name==='鱼子'?'鱼籽':name}
function itemCount(item,r){
 if(r.kind==='buy'){
   if(stockName(r.name)!==stockName(item.name))return 0;
   const unit={斤:500,公斤:1000,千克:1000,克:1,两:50}[r.unit];
   return unit?r.qty*unit:null
 }
 return isBowl(r)&&(item.dish==='*'||item.dish===r.name)?-item.grams*r.qty:0
}
function stockAnalysis(data,date,config){
 const start=shift(date,1-config.period),prior=shift(start,-config.period);
 const current=[],previous=[];
 for(const r of data){
   if(r.date<prior||r.date>date||r.kind!=='sale'||!isBowl(r))continue;
   (r.date>=start?current:previous).push(r)
 }
 const daysFor=arr=>new Set(arr.map(r=>r.date)).size;
 const days=daysFor(current),sum=totals(current).bowls,base=sum/(days||1);
 const oldDays=daysFor(previous),oldBase=totals(previous).bowls/(oldDays||1);
 const soldToday=data.filter(r=>r.date===date&&r.kind==='sale');
 const orders=new Set(soldToday.map(r=>r.orderId||r.id)).size;
 const sold=+totals(soldToday).bowls.toFixed(2);
 const count=days?Math.ceil(Math.max(base,sold)-1e-9)+config.extra:0;
 const shares=new Map(),byDish=new Map();
 for(const r of current){
   shares.set(r.name,(shares.get(r.name)||0)+r.qty);
   if(r.date===date)byDish.set(r.name,(byDish.get(r.name)||0)+r.qty)
 }
 const plan=Array.from(shares,([name,n])=>{
   const todayQty=byDish.get(name)||0,raw=todayQty+n*(count-sold)/sum;
   return {name,n,todayQty,raw,qty:Math.floor(raw)}
 });
 const extra=count-plan.reduce((s,r)=>s+r.qty,0);
 plan.sort((a,b)=>(b.raw-b.qty)-(a.raw-a.qty)).slice(0,extra).forEach(r=>r.qty++);
 plan.sort((a,b)=>b.qty-a.qty);
 const materials=config.inventory.map(item=>{
    const bowls=item.dish==='*'?count:(plan.find(x=>x.name===item.dish)?.qty||0);
    let incoming=0,used=0,unmatched=0;
    for(const r of data){
      if(!r.recordedAt||r.recordedAt<=item.since||r.date>date||(item.countDate&&r.date<item.countDate))continue;
      const delta=itemCount(item,r);
      if(delta===null){unmatched++;continue}
      if(delta>0)incoming+=delta;else used-=delta
    }
    const stock=Math.round(item.kg*1000+incoming-used),onHand=Math.max(stock,0);
    const gross=Math.round(bowls*item.grams),gap=days?Math.max(0,gross+Math.round(item.reserve*1000)-onHand):0;
    const buy=Math.ceil(gap/100)/10;
    return {...item,bowls,incoming,used,stock,onHand,gross,buy,budget:Math.round(buy*Math.round(item.cost*100)),unmatched}
 });
 const budget=materials.reduce((a,x)=>a+x.budget,0);
 const missing=materials.filter(x=>x.buy>0&&!x.cost).length;
 const need=materials.filter(x=>x.buy>0).length;
 return {days,sum,base,oldDays,oldBase,sold,orders,count,start,plan,materials,budget,need,missing}
}
if(typeof module!=='undefined')Object.assign(module.exports,{stockAnalysis,stockDefaults,itemCount})

