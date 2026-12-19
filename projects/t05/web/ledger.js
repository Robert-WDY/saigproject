// From the local saig27 calculator. Read-only comparison for non-template Excel files.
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
// Excel audit works in a local worker. No VBA, external links, or formula evaluation.
const xlTitle={remark:'备注',id:'序号',site:'点位',item:'物料',spec:'规格',unit:'单位',qty:'数量',price:'单价',amount:'金额',times:'场次',rate:'税率',tax:'税额',w:'宽',h:'高'};
const xnorm=v=>String(v??'').normalize('NFKC').replace(/[\s:：]/g,'').toLowerCase();
const xnum=s=>{
 const v=xnorm(s).replace(/^[¥￥]/,'').replace(/元$/,'');
 if(!/^[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/.test(v))return null;
 const n=Number(v.replaceAll(',',''));
 return Number.isFinite(n)&&Math.abs(n)<1e12?n:null;
};
function xfield(value){
 const s=xnorm(value).replace(/\([^)]*\)/g,'').replace(/[\/￥¥]/g,'');
 if(!s||s.length>22)return '';
 if(/^(序号|编号|项号|序|编码|no\.?)$/.test(s))return 'id';
 if(/^(备注|特殊说明|计费说明|说明)$/.test(s))return 'remark';
 if(/^(点位|位置|区域|地点|安装地点|使用地点|部署地点|布置区域|类别|批次|所属区域|分区|分类)$/.test(s))return 'site';
 if(/(税率|税点)/.test(s))return 'rate';
 if(/^(税金|税额|增值税额)$/.test(s))return 'tax';
 if(/(单价|每件价格|报价单价)/.test(s))return 'price';
 if(/(总金额|金额|总价|合价|小计|合计|总费用|总报价|费用小计|总计)/.test(s))return 'amount';
 if(/^(场次|天数|次数|场数|租赁天数)$/.test(s))return 'times';
 if(/(数量|工程量|用量|采购量|需求量|件数|个数|数目|预估量)|^(数|面积)$/.test(s))return 'qty';
 if(/^(单位|计量单位|计价单位|量词|单元|数量单位)$/.test(s))return 'unit';
 if(/(名称|品名)|^(项目|内容|物品|产品|材料|商品|设备|服务内容|服务项目|采购项目|收费项目|货物|物料|项目内容|品目|项目明细|项目类别)$/.test(s))return 'item';
 if(/规格|型号|尺寸|参数|明细及说明|项目描述|服务明细/.test(s))return 'spec';
 if(/^(长|宽|宽度|长度)$/.test(s))return 'w';
 if(/^(高|高度)$/.test(s))return 'h';
 return '';
}
function excelRows(sheet){
 const map=new Map(), merges=sheet['!merges']||[];
 for(const [addr,c] of Object.entries(sheet)){
   if(addr[0]==='!'||!c||c.v==null&&!c.f)continue;
   const {r,c:col}=XLSX.utils.decode_cell(addr);
   if(r>30000||col>250||map.size>6000)throw Error('工作表超出范围，请只保留报价区域');
   let row=map.get(r);if(!row){row=[];map.set(r,row)}
   row[col]={v:c.t==='e'?'公式错误':c.v??'',f:c.f||'',w:c.w||''};
 }
 for(const {s,e} of merges){
   if(s.c!==e.c||e.r-s.r>500)continue;
   const v=map.get(s.r)?.[s.c];
   if(v)for(let i=s.r+1;i<=e.r;i++){const r=map.get(i);if(r&&!r[s.c])r[s.c]={...v,merged:true}}
 }
 return [...map].sort((a,b)=>a[0]-b[0]).map(([i,row])=>({n:i+1,row}));
}
function xheader(grid){
 let best=null;
 for(let i=0;i<Math.min(100,grid.length);i++){
   let cols={},labels={};
   for(let k=i;k<=Math.min(i+1,grid.length-1);k++){
     let hits=0;
     grid[k].row.forEach((c,j)=>{
       const f=xfield(c.v);
       if(f){hits++;if(cols[f]==null){cols[f]=j;labels[f]=String(c.v)}}
     });
     if(!hits||k>i&&(hits<2||grid[k].row.some(c=>xnum(c.v)!=null)))break;
     const score=(cols.qty!=null?5:0)+(cols.price!=null?5:0)+(cols.amount!=null?4:0)+(cols.item!=null?3:0)+Object.keys(cols).length;
     if(cols.qty!=null&&(cols.item!=null||cols.price!=null)&&score>(best?.score||0))
       best={score,k,cols:{...cols},labels:{...labels}};
   }
 }
 return best;
}
function xproduct(values){
 let x=100n,d=1n;
 for(const v of values){
   if(v==null||v<0||!/^\d+(\.\d{1,8})?$/.test(String(v)))return null;
   const [a,b='']=String(v).split('.');
   x*=BigInt(a+b);d*=10n**BigInt(b.length);
 }
 const cents=(x+d/2n)/d;
 return cents<=99999999999999n?Number(cents):null;
}
function xaudit(name,sheet,reuse=true){
 const grid=excelRows(sheet),head=xheader(grid);
 const out={name,rows:[],issues:[],notes:[],ignored:[],totals:[],header:{},sum:null,amountSum:null,discount:null,reported:null};
 const issue=(n,f,msg,cell,kind='math')=>out.issues.push({n,f,msg,cell,kind});
 if(!head){out.notes.push('没有识别出数量及物料或单价表头，未核算');return out}
 const {cols,labels}=head,body=grid.slice(head.k+1);
 const get=(r,f)=>r[cols[f]]?.v??'';
 if(cols.unit!=null){
   const sample=body.slice(0,25).filter(({row:r})=>get(r,'unit')!==''&&get(r,'qty')!=='');
   if(sample.length>=2&&sample.filter(({row:r})=>xnum(get(r,'unit'))!=null&&xnum(get(r,'qty'))==null).length>sample.length*.7){
     [cols.qty,cols.unit]=[cols.unit,cols.qty];out.notes.push('数量与单位表头疑似对调，已按内容换列，请复核');
   }
 }
 const address=(f,n)=>cols[f]==null?'':XLSX.utils.encode_col(cols[f])+n;
 for(const f in cols)out.header[f]=address(f,grid[head.k].n);
 if(cols.price==null)out.notes.push(cols.amount==null?'缺单价列，只能检查数量或对照版本':'未列单价，仅加总原行额，无法复算数量乘单价');
 if(cols.amount==null)out.notes.push('缺行金额列，无法对照原行额');
 if(cols.rate!=null)out.notes.push('保留原表税率供比对，未推断含税口径');
 let sum=0,complete=true,part=0,partOK=true,formulaCount=0,missingCache=0,sectionStart=0;
 let amountSum=0,amountOK=true;
 for(const {n,row:r} of body){
   const vals=r.map(c=>String(c.v).trim()),joined=vals.join('');
   if(!joined&&!r.some(c=>c.f))continue;
   const first=vals.filter(Boolean).slice(0,4).map(xnorm);
   if(first.some(v=>/^(优惠价|优惠后|折后价|折扣价|最终优惠)/.test(v))&&xnum(get(r,'qty'))==null){
     out.discount=xproduct([xnum(get(r,'amount'))]);continue;
   }
   const subtotal=first.some(v=>/小计$|^(本页合计|分类合计|分项合计|本项合计)/.test(v));
   if(xnum(get(r,'qty'))==null&&(subtotal||first.some(v=>/合计$|总计$|^(价格合计|合计|总计|报价合计|价税合计|总金额|总报价|总价|总费用|共计|总合计|大写|人民币大写|金额大写)/.test(v)))){
     const raw=get(r,'amount'),fallback=vals.filter(v=>xnum(v)!=null).at(-1);
     const amount=xproduct([xnum(raw)??xnum(fallback)]);
     const expected=cols.price==null&&amountOK?amountSum-(subtotal?sectionStart:0):subtotal?(partOK?part:null):(complete?sum:null);
     if(amount!=null&&out.rows.length){
       out.totals.push({n,amount,expected,subtotal});
       if(!subtotal)out.reported=amount;
       if(expected!=null&&expected!==amount)issue(n,'amount',(subtotal?'分段小计':'汇总金额')+'与重算不符，原值 '+amount/100+'，重算 '+expected/100,address('amount',n));
     }
     const words=joined.match(/[零壹贰叁肆伍陆柒捌玖拾佰仟万亿]+[元圆][零壹贰叁肆伍陆柒捌玖角分整正]*/);
     const ref=amount??out.reported??expected;
     if(words&&ref!=null&&canon(words[0])!==canon(upper(BigInt(ref))))issue(n,'words','大写不符，应为 '+upper(BigInt(ref)),String(n)+' 行');
     if(subtotal){part=0;partOK=true;sectionStart=amountSum}
     continue;
   }
   if(xfield(get(r,'qty'))==='qty'&&xfield(get(r,'price'))==='price')continue;
   const values={},formulas={};
   for(const f in cols){values[f]=String(get(r,f)).trim();const c=r[cols[f]];
     if(c?.f){formulas[f]=c.f;formulaCount++;if(c.v==='')missingCache++}
   }
   const {qty,price,amount,times}=values;
   if(!qty&&!price&&!amount&&!formulas.amount&&!formulas.qty&&!formulas.price){
     if(values.item&&!r[cols.item]?.merged||values.id||values.spec)out.ignored.push(n);
     continue;
   }
   const factors=[xnum(qty),xnum(price)];
   const note=xnorm(values.remark);
   const reusable=xnum(times)>1&&/(重复使用|循环使用|一次性计费|仅收一次|只计一次|仅计一次)/.test(note)
     &&!/(不.{0,3}(重复使用|循环使用)|每场|每次|按次|按场|另收|另计)/.test(note);
   if(cols.times!=null)factors.push(reusable&&reuse?1:xnum(times));
   if(cols.w!=null&&cols.h!=null&&/^(㎡|m2|平米|平方|平方米)$/.test(xnorm(values.unit))){
     for(const f of ['w','h']){
       const x=xnum(values[f]),s=xnorm(labels[f]);
       factors.push(x==null?null:x/(/mm|毫米/.test(s)?1000:/cm|厘米/.test(s)?100:1));
     }
   }
   const expected=xproduct(factors),orig=xproduct([xnum(amount)]);
   const record={n,values,formulas,expected,orig,reusable};
   if(reusable)out.notes.push('第 '+n+' 行备注“'+values.remark.slice(0,45)+'”，使用 '+times+' 次，暂按 '+(reuse?'一次':'每次')+' 计费，请确认');
   out.rows.push(record);
   if(orig==null)amountOK=false;else amountSum+=orig;
   if(expected==null){complete=partOK=false}
   else{sum+=expected;part+=expected}
   for(const f of ['qty','price','times']){
     if(cols[f]!=null&&(xnum(values[f])==null||xnum(values[f])<=0))
       issue(n,f,xlTitle[f]+'缺失、非正或格式不明',address(f,n));
   }
   if(cols.price!=null&&expected==null&&factors.every(x=>x!=null&&x>=0))issue(n,'amount','精度或金额超出范围，请复核',address('amount',n));
   if(cols.item!=null&&!values.item)issue(n,'item','缺少物料名称',address('item',n));
   if(cols.amount!=null){
     if(orig==null)issue(n,'amount',formulas.amount?'公式没有可用缓存，请在 Excel 重算后保存':'缺行额或行额非数字',address('amount',n));
     else if(expected!=null&&expected!==orig)issue(n,'amount','行额 '+orig/100+'，重算 '+expected/100,address('amount',n));
   }
 }
 // A gap is a clue only: a separator line is not evidence of an omitted item.
 const occupied=new Set(grid.filter(({row})=>row.some(c=>!c.merged&&xnorm(c.v))).map(r=>r.n));
 for(let i=1;i<out.rows.length;i++){
   const a=out.rows[i-1],b=out.rows[i];
   const prev=xnum(a.values.id),next=xnum(b.values.id);
   if(b.n===a.n+2&&!occupied.has(a.n+1))
     issue(a.n+1,'gap','明细中间有空行，请确认是分隔还是漏项','第 '+(a.n+1)+' 行','gap');
   else if(prev!=null&&next!=null&&next>prev+1&&b.n===a.n+1)
     issue(b.n,'gap','序号从 '+prev+' 跳至 '+next+'，请查漏项',address('id',b.n),'gap');
 }
 if(formulaCount)out.notes.push('明细公式 '+formulaCount+' 个，仅读保存值，未执行公式'+(missingCache?'，缺缓存 '+missingCache+' 个':''));
 if(out.ignored.length)out.notes.push('未计入的标题、备注或空值行 '+out.ignored.slice(0,20).join('、')+'，请核对');
 if(out.rows.length&&complete&&Number.isSafeInteger(sum))out.sum=sum;
 if(out.rows.length&&amountOK&&Number.isSafeInteger(amountSum))out.amountSum=amountSum;
 if(out.discount!=null)out.notes.push('另列优惠价 '+out.discount/100+' 元，未计入明细');
 if(out.totals.some(t=>t.subtotal))out.notes.push('分段小计 '+out.totals.filter(t=>t.subtotal).map(t=>'第 '+t.n+' 行 '+t.amount/100).join('、'));
 if(!out.rows.length)out.notes.push('未提取到有效明细');
 if(out.reported==null)out.notes.push('未取得原表总计');
 return out;
}
function xcompare(now,base){
 const delta=[];
 for(const ref of base){
   const cur=now.find(t=>t.name===ref.name);
   if(!cur){delta.push({sheet:ref.name,n:0,msg:'缺少基准工作表',kind:'missing'});continue}
   const remaining=new Set(cur.rows);
   const idKey=r=>[r.values.site,r.values.item,r.values.spec].map(xnorm).join('|');
   const byKey=new Map(),byID=new Map();
   for(const r of cur.rows){
     const key=idKey(r);
     if(!byKey.has(key))byKey.set(key,[]);
     byKey.get(key).push(r);
     if(r.values.id)byID.set(r.values.id,r);
   }
   function different(a,b,f){
     const x=a.values[f]??'',y=b.values[f]??'';
     if(['qty','times','price','amount','w','h','tax','rate'].includes(f)&&xnum(x)!=null&&xnum(y)!=null)return xnum(x)!==xnum(y);
     return xnorm(x)!==xnorm(y);
   }
   const pairs=[],orphan=[];
   for(const a of ref.rows){
     const list=byKey.get(idKey(a))||[];
     const b=list.find(x=>remaining.has(x)&&a.values.id&&x.values.id===a.values.id)||list.find(x=>remaining.has(x)&&x.n===a.n)||list.find(x=>remaining.has(x));
     if(!b){orphan.push(a);continue}
     pairs.push([a,b]);remaining.delete(b);
   }
   for(const a of orphan){
     const b=byID.get(a.values.id)||cur.rows.find(r=>r.n===a.n);
     if(b&&remaining.has(b)&&['qty','price','amount','unit'].filter(f=>a.values[f]&&!different(a,b,f)).length>=2){
       pairs.push([a,b]);remaining.delete(b);
     }else delta.push({sheet:cur.name,n:a.n,cell:'基准第 '+a.n+' 行',kind:'missing',msg:'缺项 · '+([a.values.site,a.values.item,a.values.spec?.slice(0,42)].filter(Boolean).join(' / ')||a.values.id||'未命名明细')});
   }
   for(const [a,b] of pairs){
     for(const f of new Set([...Object.keys(a.values),...Object.keys(b.values)])){
       if(f==='id')continue;
       const changed=different(a,b,f);
       const formulaChange=(a.formulas[f]||'')!==(b.formulas[f]||'')&&a.n===b.n;
       if(changed||formulaChange){
         const derived=changed&&b.formulas[f]&&!formulaChange;
         delta.push({sheet:cur.name,n:b.n,cell:(cur.header[f]||'').replace(/\d+$/,'')+b.n,f,kind:derived?'linked':'change',
           msg:xlTitle[f]+(derived?'联动':'变更')+' · '+(a.values[f]||'空')+' → '+(b.values[f]||'空')+(formulaChange?'（公式有变）':'')});
       }
     }
   }
   for(const r of remaining)delta.push({sheet:cur.name,n:r.n,kind:'extra',msg:'新增或重复 · '+(r.values.item||r.values.id)});
 }
 for(const s of now)if(!base.some(t=>t.name===s.name))delta.push({sheet:s.name,n:0,msg:'基准外工作表',kind:'extra'});
 return delta;
}
function xread(buffer,reuse=true){
 const b=new Uint8Array(buffer);
 if(!((b[0]===80&&b[1]===75)||(b[0]===208&&b[1]===207)))throw Error('未识别 Excel 文件头，请用原生 .xlsx 或 .xls 文件');
 const book=XLSX.read(b,{type:'array',cellFormula:true,cellHTML:false,cellText:false,sheetStubs:true});
 if(book.SheetNames.length>40)throw Error('请将工作簿拆分为不超过 40 张表');
 return book.SheetNames.map(n=>xaudit(n,book.Sheets[n],reuse));
}
