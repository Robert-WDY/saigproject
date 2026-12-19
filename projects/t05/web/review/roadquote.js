'use strict';
function lineValue(r){
 if(r.fixed)return precise(r.amount);
 const q=precise(r.q,6,'数量'),price=precise(r.price,2,'单价');
 if(!q)throw Error('数量不能为零');
 const value=round(q*price,1000000n);
 if(value>maxFen)throw Error('超出金额范围');
 return value
}
function specArea(s){
 const a=String(s||'').normalize('NFKC').replace(/总尺寸[^\n]*/,'').replace(/(\d)m?\s+(\d+)\s*(个|块|件|张)/g,'$1*$2$3').replace(/m(?!m)/gi,'').replace(/\s/g,'');
 if(/mm|cm|厚|直径|半径/.test(s))return null;
 const found=[...a.matchAll(/(\d+(?:\.\d+)?)[xX×*](\d+(?:\.\d+)?)(?:[xX×*]?(\d+)(?:个|块|件|张))?/g)];
 if(!found.length||found.some(x=>x[3]==='0'))return null;
 return found.reduce((t,x)=>t+precise(x[1],3)*precise(x[2],3)*BigInt(x[3]||1),0n)
}
const valueOf=(s,k)=>String(s[k]?.v??'').trim();
function auditWorkbook(bytes,file){
 if(bytes.length>36e6)throw Error('请选择 36 MB 内的工作簿');
 let sz=0;fflate.unzipSync(bytes,{filter(e){if((sz+=e.originalSize)>90e6)throw Error('解压后内容过大');return false}});
 const b=XLSX.read(bytes,{type:'array',cellFormula:true,cellHTML:false,cellText:false,sheetRows:1200});
 const sheet=b.SheetNames[0],s=b.Sheets[sheet],rows=[],alerts=[],checks=[];
 const col=XLSX.utils.encode_col;
 let start,cols;
 for(let i=1;i<32;i++){
  const names=Array.from({length:32},(_,j)=>valueOf(s,col(j)+i).replace(/\s/g,''));
  const c=['项目|名称|项目名称|物料名称','规格|规格尺寸','单位','数量|工程量','单价|单价（元）','金额|总价|小计|金额（元）','材质','备注'].map(p=>names.findIndex(t=>new RegExp('^('+p+')$').test(t)));
  if([0,3,4,5].every(j=>c[j]>=0)){cols=c;start=i+1;break}
 }
 if(!cols)throw Error('首表需含项目或名称、数量、单价、金额或总价');
 let end,name='',last='',sum=0n;
 const ac=col(cols[5]);
 for(let i=start;i<=1200;i++){
  const vals=cols.map(j=>j<0?'':valueOf(s,col(j)+i)),[label,spec,unit,q,price,amount,material,note]=vals;
  if([valueOf(s,'A'+i),label].some(t=>/^(?:未税|不含税|含税)?(?:总?合计|合计金额|总计)[：:]?$/.test(t.replace(/\s/g,'')))){end=i;break}
  if(!vals.some(Boolean))continue;
  if(label)name=label;
  const fixed=!q&&!price&&amount!=='',loc=ac+i;
  if(!amount&&!(q&&price)){alerts.push('第 '+i+' 行缺少金额或数量单价，请核对原表');continue}
  if(!name)throw Error('第 '+i+' 行缺少项目名称');
  const r={id:'R'+i,row:i,name,spec,material,unit,q,price,amount,fixed,loc,point:'ALL',scope:'计入',note:/DISPIMG/.test(note)?'':note,press:false};
  let v;try{v=lineValue(r)}catch(e){throw Error('第 '+i+' 行 · '+e.message)}
  if(v!==scaled(amount))alerts.push(loc+' 原金额 '+amount+'，按数量和单价应为 '+cash(v));
  if(!unit&&!fixed)checks.push('第 '+i+' 行未填单位，请确认 '+name+' 的计价口径');
  if(fixed)checks.push(loc+' 为直接填入的整项金额，须核对约定范围');
  if(!s[loc]?.f&&!fixed)checks.push(loc+' 是手填金额，改单价后请联动复核');
  if(/^(平方|平方米|㎡|m²)$/.test(unit)){
   try{const expected=specArea(spec);if(expected!==null){r.area=decimalText(expected,6);if(expected!==scaled(q,6))checks.push('第 '+i+' 行规格拆算 '+r.area+' ㎡，原数量 '+q+'，请核实分片及件数')}}catch{}
  }
  if(label&&valueOf(s,'A'+i)&&last===valueOf(s,'A'+i))checks.push('第 '+i+' 行序号重复，已按行号分别保留');
  if(valueOf(s,'A'+i))last=valueOf(s,'A'+i);
  rows.push(r);sum+=v
 }
 if(!rows.length||!end)throw Error('请确认首表有明细和独立的合计行');
 const cell=ac+end,formula=s[cell]?.f||'',total=valueOf(s,cell),expected='SUM('+ac+start+':'+ac+(end-1)+')',before=scaled(total),delta=before===null?null:sum-before;
 const fixable=!alerts.length&&delta!==null&&delta!==0n&&rows.length===end-start&&new RegExp('^SUM\\('+ac+'[0-9]+:'+ac+'[0-9]+\\)$','i').test(formula);
 if(delta!==0n)alerts.unshift(cell+' 原表 '+total+' 元，明细复算 '+cash(sum)+' 元'+(delta===null?'':'，差额 '+cash(delta)+' 元'));
 if(formula&&formula.replace(/\$/g,'').toUpperCase()!==expected)checks.unshift(cell+' 原公式 '+formula+'，全明细范围 '+expected+'。先核实哪些项目应计入。');
 if(new Set(rows.map(r=>r.unit).filter(Boolean)).size>1&&s[col(cols[3])+end]?.f)checks.push('数量列混合多个单位，不能按总件数下单');
 const summary=b.Sheets['汇总表'],targets=[];
 if(summary){
  const qty=new Map();
  for(let i=2;i<=1000;i++){
   const key=valueOf(summary,'B'+i),v=valueOf(summary,'E'+i).match(/^\d+/);
   if(key&&v)qty.set(key,(qty.get(key)||0)+Number(v[0]))
  }
  for(const [key,v] of qty){
   const group=rows.filter(r=>r.name===key);if(!group.length){checks.push('汇总表「'+key+'」在首表未按原名找到');continue}
   const count=group.reduce((t,r)=>t+Number(r.q),0);
   targets.push({key,qty:String(v)});
   if(count!==v)checks.push(key+' 汇总数量 '+v+'，报价数量 '+count+'，相差 '+Math.abs(v-count)+'。请查明细和备用量')
  }
 }
 return {sheet,file,rows,alerts,checks,total,cell,formula,expected,fixable,calc:dec(sum),cols,targets}
}
function fixedSumFile(raw,a){
 const zip=fflate.unzipSync(raw),path='xl/worksheets/sheet1.xml';
 const xml=fflate.strFromU8(zip[path]),target='<f>'+a.formula+'</f><v>'+a.total+'</v>';
 const pos=xml.indexOf('<c r="'+a.cell+'"'),stop=xml.indexOf('</c>',pos);
 if(!a.fixable||pos<0||stop<pos||!xml.slice(pos,stop).includes(target))throw Error('无法无损定位原单元格，请在原表复核');
 zip[path]=fflate.strToU8(xml.slice(0,pos)+xml.slice(pos,stop).replace(target,'<f>'+a.expected+'</f><v>'+a.calc+'</v>')+xml.slice(stop));
 return fflate.zipSync(zip,{level:3})
}
function fromQuote(a){
 const {rows,...audit}=a;
 return {version:'route-1',title:a.file.replace(/\.xlsx$/i,''),subtitle:'独立报价复核',source:a.file,credit:'原表录入',maps:[{name:'待补场地图',page:'—',img:''}],nodes:[fresh(1,0)],rows,rate:'',audit,raw:true,memo:'导入的费用默认归在全场，可逐行绑定到点位。'}
}
function auditPanel(){
 const a=data.audit;if(!a)return '';
 return `<article><b>原表快照 · ${E(a.sheet)}　${E(a.cell)}　${E(a.total)} 元</b>　明细复算 ${E(a.calc)} 元
 ${a.alerts.map(x=>'<div class="fail">'+E(x)+'</div>').join('')||'<p class="pass">首表明细复算与合计一致，范围及工艺仍需核对。</p>'}
 ${a.fixable?'确认应计入全部明细后，选择同一份原表。仅修合计，保留图片及格式，页面改价另存。 <label class="button">另存合计修正版<input type="file" id="fix" accept=".xlsx" hidden></label>':''}
 <details open><summary>人工确认 · ${a.checks.length} 项</summary>${a.checks.map(x=>'<p>· '+E(x)+'</p>').join('')}</details></article>`
}

