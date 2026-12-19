// Monetary values are integer fen. Dimensions are integer micrometres.
const maxFen=99999999999999n;
function fixed(s,n=2){
 const v=String(s??'').normalize('NFKC').trim();
 if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(v)||v.length>24)return null;
 const [a,b='']=v.replaceAll(',','').split('.');
 if(b.length>n)return null;
 const x=BigInt(a+b.padEnd(n,'0'));
 return x<=maxFen?x:null;
}
const round=(x,y)=>(x+y/2n)/y;
const dec=x=>x==null?'—':(x<0n?'-':'')+(x<0n?-x:x).toString().padStart(3,'0').replace(/(..)$/,'.$1');
const money=x=>dec(x).replace(/\B(?=(\d{3})+\.)/g,',');
function upper(x){
 if(x==null||x<0n||x>maxFen)return '';
 const digits='零壹贰叁肆伍陆柒捌玖',units='仟佰拾';
 const s=String(x/100n).padStart(12,'0');
 let out='',zero=false;
 for(let i=0;i<12;i++){
   if(s[i]==='0'){zero=!!out;continue}
   if(zero)out+='零';
   zero=false;
   out+=digits[s[i]]+(units[i%4]||'');
   if(!Number(s.slice(i+1,4*(1+Math.floor(i/4)))))out+=['亿','万',''][Math.floor(i/4)];
 }
 const j=Number(x/10n%10n),f=Number(x%10n);
 return (out||'零')+'元'+(j?digits[j]+'角':f&&out?'零':'')+(f?digits[f]+'分':'整');
}
const canon=s=>s.normalize('NFKC').replace(/\s/g,'').replace(/^人民币/,'').replace(/圆/g,'元').replace(/正$/,'整').replace(/角整$/,'角');
const key=s=>s.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
const pair=r=>JSON.stringify([key(r.site),key(r.item)]);
const unit=s=>({'㎡':'㎡','m2':'㎡','m²':'㎡','平方米':'㎡','平米':'㎡','m':'米'})[key(s)]||key(s);
const modeOK=v=>['未税','含税'].includes(v);
function dimensions(r,u){
 const k=new Map([['mm',1000n],['cm',10000n],['m',1000000n]]).get(r.scale);
 const dim=v=>k&&fixed(v,3)?k*fixed(v,3)/1000n:null;
 const w=dim(r.w),h=dim(r.h);
 if(u==='㎡')return w&&h?[w*h,10n**12n,w+'×'+h]:null;
 if(u==='米')return w&&!r.h?[w,1000000n,String(w)]:null;
 return r.w||r.h?null:[1n,1n,''];
}
function compute(r){
 const q=fixed(r.qty,0),t=fixed(r.times,0),p=fixed(r.price),rate=fixed(r.rate);
 const spec=dimensions(r,unit(r.unit));
 if(!q||!t||!p||rate===null||rate>10000n||!spec||!modeOK(r.mode)||!r.unit.trim())return null;
 const a=q*t*spec[0],b=spec[1],amount=round(a*p,b),inc=r.mode==='含税';
 const tax=round(amount*rate,10000n+(inc?rate:0n)),total=amount+(inc?0n:tax);
 if(total>maxFen||!amount)return null;
 const rem=String(a%b+b).slice(1).replace(/0+$/,'');
 return {amount,tax,total,net:total-tax,count:String(a/b)+(rem?'.'+rem:'')};
}
function audit(d){
 const issues=[],prices=new Map(),needs=new Map(),groups=new Map();
 function add(tab,i,code,msg,detail,fix=null){issues.push({tab,i,code,msg,detail,fix})}
 function validate(tab,r,i){
   const bad=(c,m)=>add(tab,i,c,m,'请修改第 '+(i+1)+' 行');
   if(!key(r.item))bad('item','缺物料名称');
   if(tab!=='needs'){
     if(!r.unit.trim())bad('unit','缺计价单位');
     if(!fixed(r.price))bad('price','单价须大于零且最多两位小数');
     if(!modeOK(r.mode))bad('mode','请选择含税或未税');
     if(fixed(r.rate)===null||fixed(r.rate)>10000n)bad('rate','税点须在 0–100 之间，最多两位小数');
   }
   if(tab!=='prices'){
     if(!key(r.site))bad('site','缺点位');
     for(const f of ['qty','times'])if(!fixed(r[f],0))bad(f,labels[f]+'须为正整数');
     const u=tab==='lines'?r.unit:prices.get(key(r.item))?.unit;
     if(u&&!dimensions(r,unit(u)))bad('size','尺寸与计价单位不匹配，检查宽高与单位');
   }
 }
 d.prices.forEach((p,i)=>{
   validate('prices',p,i);
   const k=key(p.item);
   if(prices.has(k))add('prices',i,'repeat','价格表物料重名','请在名称中区分规格');
   prices.set(k,p);
 });
 d.needs.forEach((r,i)=>{
   validate('needs',r,i);
   if(!prices.has(key(r.item)))add('needs',i,'noPrice','未建价格','价格表缺少 '+r.item);
   if(needs.has(pair(r)))add('needs',i,'repeat','点位清单重复','同点位同物料请合并，或细分名称');
   needs.set(pair(r),r);
 });
 let net=0n,tax=0n,complete=d.lines.length>0;
 const rows=d.lines.map((r,i)=>{
   const bad=(c,m,b='',fix=null)=>add('lines',i,c,m,b,fix);
   validate('lines',r,i);
   const p=prices.get(key(r.item)),n=needs.get(pair(r));
   if(!p)bad('noPrice','缺少价格依据','请检查物料名称或补充价格表');
   else for(const f of ['price','rate','mode','unit']){
     const norm=f==='unit'?unit:['price','rate'].includes(f)?fixed:String;
     if(norm(r[f])!==norm(p[f]))bad(f,(f==='rate'?'税率':labels[f])+'不符',(r[f]||'空')+' → '+p[f]+(f==='rate'?' %':''),{[f]:p[f]});
   }
   if(!n)bad('extra','点位清单外项目','请核对点位或物料名称');
   else {
     const arr=groups.get(pair(r))||[];
     arr.push(i);groups.set(pair(r),arr);
     if(fixed(r.times,0)!==fixed(n.times,0))bad('times','场次不符',r.times+' → '+n.times,{times:n.times});
     if(p&&dimensions(r,unit(p.unit))?.[2]!==dimensions(n,unit(p.unit))?.[2])bad('size','尺寸不符','应为 '+size(n),{w:n.w,h:n.h,scale:n.scale});
   }
   const v=compute(r);
   if(!v){
     complete=false;
     if(!issues.some(e=>e.tab==='lines'&&e.i===i))bad('range','行额不足一分或超出范围');
   }else{
     net+=v.net;tax+=v.tax;
     if(fixed(r.amount)!==v.amount)bad('amount','原行金额不符',(r.amount||'空')+' → '+dec(v.amount),{amount:dec(v.amount)});
   }
   return v;
 });
 let missing=0;
 d.needs.forEach((n,i)=>{
   const ids=groups.get(pair(n)),p=prices.get(key(n.item));
   if(!ids){
     missing++;
     const v=p&&compute(fromNeed(d,n));
     const measured=p&&['㎡','米'].includes(unit(p.unit));
     const detail=measured?'规格 '+size(n)+'，数量 '+n.qty+' × '+n.times+' 场'+(v?'，共 '+v.count+' '+p.unit:''):'需 '+n.qty+(p?.unit||'')+' × '+n.times+' 场';
     add('needs',i,'missing','漏项',detail,p?{insert:true}:null);
   }else{
     const sum=ids.reduce((s,id)=>s+(fixed(d.lines[id].qty,0)||0n),0n);
     if(sum!==fixed(n.qty,0))add('lines',ids[0],'qty','数量不符',sum+' → '+n.qty+(ids.length>1?'（合并计数）':''),ids.length===1?{qty:n.qty}:null);
     const seen=new Set();
     for(const id of ids){
       const r=d.lines[id],k=JSON.stringify([fixed(r.qty,0)?.toString(),r.times,dimensions(r,unit(r.unit))?.[2]]);
       if(seen.has(k))add('lines',id,'duplicate','疑似重复报价','同点位、物料、尺寸、数量和场次，请合并或细分点位');
       seen.add(k);
     }
   }
 });
 for(const tab of ['lines','needs','prices'])if(!d[tab].length)add(tab,-1,'empty',names[tab]+'为空','请添加记录');
 if(net+tax>maxFen){complete=false;add('bill',0,'range','合计超出范围','最多 12 位整数')}
 const bill=d.bill,total=complete?net+tax:null,original=fixed(bill.total);
 if(!bill.title.trim())add('bill',0,'title','缺项目名称','请填写名称');
 for(const [f,v] of [['tax',complete?tax:null],['total',total]]){
   if(fixed(bill[f])===null||v!==null&&fixed(bill[f])!==v)add('bill',0,f,labels[f]+'待核对',(bill[f]||'空')+' → '+dec(v),v===null?null:{[f]:dec(v)});
 }
 const target=original??total;
 if(!bill.words||target===null||canon(bill.words)!==canon(upper(target)))add('bill',0,'words','原单大小写待核对',target===null?'先填写小写合计':'按原单小写应为 '+upper(target),target===null?null:{words:upper(target)});
 return {issues,rows,net:complete?net:null,tax:complete?tax:null,total,original,missing};
}
function size(r){return r.w?r.w+(r.h?' × '+r.h:'')+' '+r.scale:'—'}
function fromNeed(d,n){
 const p=d.prices.find(v=>key(v.item)===key(n.item));
 const r={...n,unit:p?.unit||'',price:p?.price||'',mode:p?.mode||'未税',rate:p?.rate||'',amount:''};
 const v=compute(r);if(v)r.amount=dec(v.amount);
 return r;
}
