'use strict';
const $=s=>document.querySelector(s),E=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const zipText=(z,path)=>fflate.strFromU8(z[path]),xmlRead=s=>{const tree=new DOMParser().parseFromString(s,'application/xml');if(tree.querySelector('parsererror'))throw Error('文档结构错误');return tree};
const els=(e,tag)=>Array.from(e.getElementsByTagNameNS('*',tag));
function unzip(bytes){
 let size=0;
 return fflate.unzipSync(bytes,{filter:e=>{if((size+=e.originalSize)>95e6)throw Error('文件展开后过大，请拆分');return true}})
}
function readWord(bytes){
 const doc=xmlRead(zipText(unzip(bytes),'word/document.xml'));
 const table=els(doc,'tbl')[0];if(!table)throw Error('没有可读取的 Word 表格');
 const rows=els(table,'tr').map(tr=>els(tr,'tc').map(tc=>els(tc,'t').map(t=>t.textContent).join('').trim()));
 const h=rows[0].map(c=>c.replace(/[（(].*/,'').trim());
 if(!/序号\|(印品名称|名称|项目)\|数量\|单位\|单价\|金额/.test(h.join('|'))||!rows.at(-1)[0].includes('合计'))throw Error('需含序号、名称、数量、单位、单价、金额及合计的 Word 报价表');
 let name='',num=0;
 return {total:rows.at(-1).at(-1),rows:rows.slice(1,-1).map(([no,n,q,unit,price,amount,s],j)=>{
  if(n)name=n;if(no)num++;
  return {id:'W'+(j+2),row:j+2,loc:'表格第 '+(j+2)+' 行',name,q,unit,price,amount,spec:s||'',no,next:no?String(num):''}
 })}
}
function readExcel(bytes,file){
 const a=auditWorkbook(bytes,file);
 const b=XLSX.read(bytes,{type:'array',cellFormula:true,cellHTML:false,sheetRows:1200}),sheet=b.Sheets[a.sheet];
 const end=+a.cell.match(/\d+/)[0],col=a.cell.replace(/\d+/,'');
 const rate=valueOf(sheet,'B'+(end+1)).match(/^税额\s*([\d.]+)%$/);
 const included=a.cols[7]>=0&&valueOf(sheet,XLSX.utils.encode_col(a.cols[7])+end).match(/^含税 ([\d.]+)%｜数量混合单位/);
 if(included)a.included=included[1];
 if(rate&&valueOf(sheet,'B'+(end+2))==='含税合计'&&sheet[col+(end+2)]?.f===a.cell+'+'+col+(end+1)){
  a.taxFromFile=rate[1];a.oldGross=valueOf(sheet,col+(end+2))
 }
 let num=0;
 for(const r of a.rows){
  r.hasImage=a.cols[7]>=0&&/DISPIMG/.test(sheet[XLSX.utils.encode_col(a.cols[7])+r.row]?.f||'');
  if(r.hasImage)r.picKey=sheet[XLSX.utils.encode_col(a.cols[7])+r.row].f.match(/"([^"]+)"/)?.[1];
  const merge=sheet['!merges']?.find(m=>m.s.c===0&&m.s.r<r.row-1&&m.e.r>=r.row-1);
  r.no=merge?'':valueOf(sheet,'A'+r.row);r.next=r.no&&/^\d+$/.test(r.no)?String(++num):r.no;
 }
 const conflicts=[];
 const standards=b.Sheets['企宣标准类'];
 if(standards){
  const high=/4\s*[-~—至]\s*4\.5/;
  for(const r of a.rows.filter(r=>/横幅|布/.test(r.material)&&/安装高度/.test(r.note))){
   const color=r.material.match(/.底.字/)?.[0];if(!color)continue;
   const refs=[];
   for(let i=2;i<=500;i++)if(valueOf(standards,'G'+i).includes(color))refs.push([i,valueOf(standards,'K'+i)]);
   if(refs.length)r.high=refs.some(x=>high.test(x[1]));
   if(refs.length&&high.test(r.note)!==r.high)conflicts.push(r.loc+' '+color+'安装高度与企宣标准类第 '+refs.map(x=>x[0]).join('、')+' 行不符')
  }
 }
 a.conflicts=conflicts;a.full=!!b.Sheets['汇总表'];return a
}
function lines(values,min){
 const res=[];let a=-1;
 for(let i=0;i<=values.length;i++){
  if(values[i]>=min){if(a<0)a=i}
  else if(a>=0){res.push((a+i-1)/2);a=-1}
 }
 return res
}
// Read real drawn table boundaries. Keep prices and technical rows in separate lists.
async function contractTables(bytes,asPlan=false){
 const lib=await import('./vendor/pdf.min.mjs');lib.GlobalWorkerOptions.workerSrc=new URL('vendor/pdf.worker.min.mjs',location.href).href;
 const doc=await lib.getDocument({data:bytes.slice(),isEvalSupported:false,useSystemFonts:true}).promise;
 let text='',rows=[],specs=[],issues=[],template=[];
 try{
 if(doc.numPages>60)throw Error('请按附件拆分至 60 页内');
 const title=(await (await doc.getPage(1)).getTextContent()).items.map(t=>t.str).join('').replace(/\s/g,'');
 if(asPlan||/布置方案|布置效果|活动方案|点位示意|布置点位/.test(title)){
  const pages=[];
  for(let n=1;n<=doc.numPages;n++){
   status('读取方案第 '+n+' / '+doc.numPages+' 页');
   const p=await doc.getPage(n),a=p.getViewport({scale:1}),v=p.getViewport({scale:1600/Math.max(a.width,a.height)});
   const b=board(Math.ceil(v.width),Math.ceil(v.height));
   await p.render({viewport:v,canvasContext:b.g}).promise;
   pages.push(b.c.toDataURL('image/jpeg',.89));p.cleanup();b.c.width=0
  }
  return {plan:{pages,source:encode64(bytes),map:0,groups:[]}}
 }
 for(let n=1;n<=doc.numPages;n++){
  const page=await doc.getPage(n),v=page.getViewport({scale:2});
  if(v.width*v.height>16000000)throw Error('PDF 页面过大');
  const canvas=Object.assign(document.createElement('canvas'),{width:v.width,height:v.height});
  const ctx=canvas.getContext('2d',{willReadFrequently:true}),w=canvas.width,h=canvas.height;
  const words=(await page.getTextContent()).items.filter(x=>x.str?.trim()).map(x=>{
   const [a,b]=v.convertToViewportPoint(x.transform[4],x.transform[5]);return {x:a+x.width,y:b-x.height*.7,s:x.str.trim()}
  });text+=words.map(x=>x.s).join('').replace(/\s/g,'');
  await page.render({canvasContext:ctx,viewport:v}).promise;
  const pixels=ctx.getImageData(0,0,w,h).data,ys=new Uint32Array(h);
  for(let i=0;i<w*h;i++)if(pixels[i*4]<212)ys[Math.floor(i/w)]++;
  const cuts=lines(ys,w*.62);
  for(let i=1;i<cuts.length;i++){
   const y=cuts[i-1],z=cuts[i];if(z-y<17)continue;
   const xs=new Uint32Array(w);
   for(let j=Math.ceil(y)+2;j<z-2;j++)for(let k=0;k<w;k++)if(pixels[(j*w+k)*4]<214)xs[k]++;
   let bars=lines(xs,(z-y-4)*.85);
   if(bars.length>8&&template.length===8&&template.every(x=>bars.some(b=>Math.abs(x-b)<3)))bars=template;
   if(bars.length!==8)continue;
   template=bars;
   const cells=bars.slice(1).map((b,k)=>words.filter(t=>t.x>bars[k]&&t.x<b&&t.y>y&&t.y<z).map(t=>t.s).join('').replace(/\s/g,''));
   const [no,name,unit,q,u,a,note]=cells;if(!/^\d+$/.test(no))continue;
   if(scaled(u)!==null&&scaled(a)!==null)rows.push({id:'P'+no,row:+no,no,next:no,name,unit,q,price:u,amount:a,note,loc:'P'+n+' · '+no,spec:''});
   else specs.push({no,name,unit,q,spec:u,more:a,ref:n})
  }
  page.cleanup()
 }
 }finally{await doc.destroy()}
 const total=text.match(/(?:合计总价|总计金额|合计金额)[：:]?([0-9,.]+)元/)?.[1];
 if(!total||!rows.length||rows.some((r,i)=>+r.no!==i+1)||specs.length!==rows.length)throw Error('未读全采购明细和技术参数，停止出价。布置图 PDF 请用「点位与图稿」。已读 '+rows.length+' 项、'+specs.length+' 条参数');
 for(const r of rows){
  const s=specs.find(x=>x.no===r.no);
  if(!s||s.q!==r.q||s.unit!==r.unit||s.name.replace(/[，、,]/g,'')!==r.name.replace(/[，、,]/g,''))issues.push(r.loc+' 与参数表序号、名称、单位或数量不一致');
  r.spec=s?[s.spec,s.more].filter(Boolean).join(' · '):'';r.paramPage=s?.ref
 }
 return {rows,total,conflicts:issues}
}
function reviewArea(r){
 const text=(r.spec||'').normalize('NFKC').replace(/\s+/g,' ').replace(/米/g,'m');
 const metric=/^平方|^㎡|^m²|^m2/i.test(r.unit),parts=[];
 const num=(n,u)=>precise(n,3)*(u==='mm'?1n:u==='cm'?10n:1000n);
 const pair=/(\d+(?:\.\d+)?)\s*(cm|mm|m)?\s*[x×X*]\s*(\d+(?:\.\d+)?)\s*(cm|mm|m)?(?:\s*[*×x]\s*\d+(?:\.\d+)?\s*(?:mm|cm|m)(?![个件块张]))?(?:\s*[*×x]?\s*(\d+)\s*(?:个|块|件|张))?/g;
 let overall=null;
 for(const x of text.matchAll(pair)){
  let u=x[2]||x[4]||(/^\d{3,}$/.test(x[1])?'mm':'m');
  const v=num(x[1],u)*num(x[3],x[4]||u)*BigInt(x[5]||1);
  if(/总尺寸[:：]?\s*$/.test(text.slice(0,x.index)))overall=v;
  else parts.push(v)
 }
 const banner=text.match(/宽(?:度)?(\d+(?:\.\d+)?)cm[，,]长(\d+(?:\.\d+)?)m/);
 if(banner)parts.push(num(banner[1],'cm')*num(banner[2],'m'));
 if(!parts.length&&overall===null)return '';
 const show=x=>decimalText(x,12)+' ㎡';
 const base=parts.reduce((a,b)=>a+b,0n),count=metric?r.mult||'1':r.unit==='P'||r.unit==='项'?'1':r.q;
 const repeated=scaled(metric&&r.mult==='1'&&r.spec?.match(/共\s*(\d+)\s*套/)?.[1]||count,0);
 const list=[];
 if(overall!==null)list.push('整体 '+show(overall));
 if(parts.length)list.push((parts.length>1?'分项 '+parts.map(show).join(' + '):'单项 '+show(base)));
 if(parts.length&&repeated!==null&&r.unit!=='项'){
  const all=base*repeated;
  if(parts.length>1||repeated>1n)list.push((repeated>1n?'× '+repeated+' ':'')+'合计 '+show(all));
  if(metric&&scaled(r.q,6)!==null&&all!==scaled(r.q,6)*1000000n)list.push('与计价量不同，核损耗或计费方式')
 }
 return list.join(' · ')
}
function cleanSpec(s){return (s||'').replace(/克纸纸/g,'克纸')}
const installation=r=>/安装|桁架|造型|门头|招牌|舞台|灯箱|横幅|搭建|上墙|布线|发光字|围挡|背景板|高空/.test([r.name,r.spec,r.material,r.note].join(' '));
function safety(r){
 const s=[r.name,r.spec,r.material,r.note].join(' '),tips=[];
 if(/招牌|门头|灯箱|发光字/.test(s))tips.push('核防水与固定');
 if(/灯箱|发光|用电|电源|音响|布线/.test(s))tips.push('核线路、接头及辅材');
 if(/高空|安装高度|吊装|舞台|桁架|搭建/.test(s))tips.push('核施工图、进场难度及设备');
 if(/舞台/.test(s)&&/地毯/.test(s))tips.push('舞台、地毯、喷绘、桁架与音响按技术要求逐项交接，防重复收费');
 return tips.join('，')
}
function rollup(d){
 const sums=d.rows.map(lineValue);const base=sums.reduce((a,b)=>a+b,0n);
 const rate=d.tax==='未定'?0n:precise(d.rate,2,'税率');if(rate>10000n)throw Error('税率不能大于 100%');
 const vat=d.tax==='另加'?round(base*rate,10000n):d.tax==='已含'?base-round(base*10000n,10000n+rate):0n;
 const gross=d.tax==='另加'?base+vat:base;if(gross>maxFen)throw Error('金额超出范围');
 return {sums,base,vat,gross,net:gross-vat}
}
async function readSource(file){
 const raw=new Uint8Array(await file.arrayBuffer()),ext=file.name.split('.').pop().toLowerCase();
 if(!['xlsx','docx','pdf'].includes(ext))throw Error('请选 XLSX、DOCX 或有文字层的合同 PDF');
 const a=ext==='xlsx'?readExcel(raw,file.name):ext==='docx'?readWord(raw):await contractTables(raw);
 if(a.plan)return {...brief(),title:file.name.replace(/\.pdf$/i,''),file:file.name,plan:{...a.plan,file:file.name}};
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)),x=>x.toString(16).padStart(2,'0')).join('');
 for(const r of a.rows){
  r.initial={q:r.q,unit:r.unit,spec:r.spec,price:r.price,amount:r.amount,note:r.note};
  r.spec=cleanSpec(r.spec);r.mult='1';r.action='';r.install=/包安装|含安装/.test(r.note)?'已含':'';
 }
 const d={...a,hash,raw,ext,file:file.name,title:file.name.replace(/\.[^.]+$/,''),brief:'',basis:'',tax:'未定',rate:'',delivery:'',manual:false,install:'逐项确认',route:null};
 if(a.taxFromFile){d.tax='另加';d.rate=a.taxFromFile}
 if(a.included){d.tax='已含';d.rate=a.included}
 d.before=dec(rollup(d).base);
 return d
}
function bindPlan(d){
 const p=d.plan,groups=p.groups=[],pictures=new Map();
 if(d.ext==='xlsx'&&d.rows.some(r=>r.picKey)){
  const z=unzip(d.raw);
  if(z['xl/cellimages.xml']&&z['xl/_rels/cellimages.xml.rels']){
   const refs=els(xmlRead(zipText(z,'xl/_rels/cellimages.xml.rels')),'Relationship');
   for(const pic of els(xmlRead(zipText(z,'xl/cellimages.xml')),'pic')){
    const key=els(pic,'cNvPr')[0]?.getAttribute('name'),id=els(pic,'blip')[0]?.getAttribute('r:embed');
    const path=refs.find(r=>r.getAttribute('Id')===id)?.getAttribute('Target')||'';
    const data=z[path.startsWith('/')?path.slice(1):'xl/'+path];
    if(data&&/\.(png|jpe?g)$/i.test(path))pictures.set(key,'data:image/'+(/png$/i.test(path)?'png':'jpeg')+';base64,'+encode64(data))
   }
  }
 }
 for(const r of d.rows){
  if(r.fixed||r.no&&!r.hasImage&&pictures.size){r.point='ALL';continue}
  if(!groups.length||r.no||r.hasImage)groups.push({id:'P'+String(groups.length+1).padStart(2,'0'),img:pictures.get(r.picKey),items:[],page:0});
  const g=groups.at(-1);g.items.push(r.loc+' '+r.name);r.point=g.id
 }
 syncPlan(d)
}
function syncPlan(d){
 const p=d.plan;
 d.route={version:'route-1',credit:p.file,rows:[],maps:p.map?[{img:p.pages[p.map-1],page:p.map,name:'布置点位图'}]:[],
  nodes:p.groups.map(g=>({id:g.id,name:g.items[0].split(' ').slice(1).join(' '),summary:g.items.join('、'),check:'按原稿第 '+g.page+' 页核对尺寸、数量、版本和安装条件',page:g.page,art:p.pages[g.page-1],zone:g.pin?0:-1,x:g.pin?.x,y:g.pin?.y,site:g.img,siteLabel:'报价表配图'}))}
}
function liveIssues(d){
 const result=[];
 for(const {key,qty} of d.targets||[]){
  const group=d.rows.filter(r=>r.name===key),num=group.reduce((s,r)=>s+precise(r.q,6),0n),diff=precise(qty,6)-num;
  if(diff)result.push(key+' '+group[0]?.loc+'–'+group.at(-1)?.loc+' 汇总 '+qty+'，现报 '+decimalText(num,6)+'，'+(diff>0n?'还差 ':'多报 ')+decimalText(diff>0n?diff:-diff,6))
 }
 for(const [i,r] of d.rows.entries()){
  if(r.high!=null&&(!/安装/.test(r.note)||/4\s*[-~—至]\s*4\.5/.test(r.note)!==r.high))result.push(r.loc+' '+r.material+' 核实安装高度，标准表'+(r.high?'有':'无')+' 4–4.5 m 高位');
  const prev=d.rows[i-1];
  if(/封底/.test(r.name)&&/封面/.test(prev?.name)){
   const size=x=>x.spec?.match(/(\d+(?:\.\d+)?)\s*[xX×*]\s*(\d+(?:\.\d+)?)\s*mm/i)?.slice(1).join('×');
   if(size(prev)&&size(r)&&size(prev)!==size(r))result.push(r.loc+' 封底 '+size(r)+' mm 与前行封面 '+size(prev)+' mm 不同，核折边及配套关系')
  }
 }
 return result
}
