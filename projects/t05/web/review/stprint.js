'use strict';
function catalog(base=false){
 const [w,h]=dims(),a=isA();
 const specs=[
 ['M01','P01',a?'主舞台背景板':'拍照打卡墙',Math.round(w*1000),Math.round(h*1000),30,a?'桁架哑面宝丽布':'哑面喷绘布',a?'四周留白边':'木纹主视觉包边',72,1],
 ['M02','P02','签到背景墙',Math.round(rows()[1].w*1000),Math.round(rows()[1].h*1000),30,'桁架阻燃喷绘布','包边',72,1],
 ['M03','P03','主题展板 A',1200,2000,5,'5mm高密度KT板','覆哑膜',100,Math.ceil(cfg.boards/2)],
 ['M04','P03','主题展板 B',1200,2000,5,'5mm高密度KT板','覆哑膜',100,Math.floor(cfg.boards/2)],
 ['M05','P04',a?'迎宾易拉宝':'入口门型展架',800,a?2000:1800,5,a?'PP背胶':'写真纸',a?'铝合金底座 底部留安全区100mm':'金属门架',100,cfg.stands],
 ['M06','P05',a?'导师席台卡':'桌面台卡',200,100,3,'300g白卡纸','覆哑膜 双面',300,cfg.cards],
 ['M07','加测','嘉宾胸牌',90,130,3,'300g铜版纸','打孔挂绳',300,1],
 ['M08','加测','活动折页单页',210,297,3,'157g铜版纸','四色双面',300,1],
 ['M09','P07','入口地贴',1000,600,5,'磨砂防滑地板贴','覆地膜',100,2],
 ['M10','加测','指示手举牌',400,300,3,'5mm雪弗板','UV直印',150,1]
 ];
 return specs.filter(r=>r[9]&&(a||['M01','M05','M06'].includes(r[0]))).map(([id,p,name,w,h,b,material,finish,dpi,q])=>({id,p,name,w,h,b,material,finish,dpi,q,sides:['M06','M08'].includes(id)?2:1,...(!base&&step===29?files.order?.[id]:null)}))
}
function filename(m){return m.id+'_'+m.name.replaceAll(' ','')+'_'+m.w+'x'+m.h+'mm_出血'+m.b+'mm_'+m.material+'_'+m.finish.replaceAll(' ','')+'_'+m.q+'件'}
function checkArt(m){
 const pic=artFiles[m.id];
 if(!m.q)return {ok:false,status:'数量为零'};
 if(!pic&&m.resized)return {ok:false,status:'净尺寸已调整，请换入对应图稿'};
 if(!pic&&cfg.title!==templates[site].title)return {ok:false,status:'项目名称已改，请换入定稿'};
 if(!pic)return {ok:true,status:'矢量原稿'};
 const dpi=Math.min(pic.width*25.4/m.w,pic.height*25.4/m.h),ratio=Math.abs(pic.width*m.h/(pic.height*m.w)-1);
 return {ok:dpi>=m.dpi&&ratio<.005&&(!(m.id==='M05'&&isA())||pic.safe),status:dpi.toFixed(1)+' DPI'+(dpi<m.dpi?' · 低清':'')+(ratio>=.005?' · 比例不符':'')+((m.id==='M05'&&isA()&&!pic.safe)?' · 确认底部安全区':''),dpi}
}
function artOps(m,back=false){
 const {w,h,id,b}=m,a=isA(),vert=w<h,s=Math.min(w,h),scale=s/1000;
 const light=['M03','M06','M08','M09'].includes(id)!==back;
 const ink=a?'#062450':'#612c22',bright=a?'#75d8fe':'#f1b674',accent=a?'#1654a0':'#b55a37',paper=a?'#f1f7ff':'#fff1d8';
 const bg=light?paper:ink,fg=light?ink:paper,sub=light?accent:bright,ops=[];
 const box=(x,y,w,h,c)=>ops.push(['rect',x,y,w,h,c]),text=(t,x,y,size,c=fg)=>ops.push(['text',x,y,t,size,c]),path=(d,c,t)=>ops.push(['path',0,0,d,t,c]);
 const title=({'M01':cfg.title,'M02':'签到处','M03':'数字江岸','M04':'城市新生','M05':a?'欢迎入场':'欢迎光临','M06':a?'导师席':'手作体验','M07':'嘉宾','M08':back?'活动议程':'江岸科技沙龙','M09':'会场入口','M10':'请往右走'})[id];
 const X=w*.085;
 box(-b,-b,w+2*b,h+2*b,id==='M01'?'#ffffff':bg);box(0,0,w,h,bg);
 const lineY=vert?.62:.65;
 for(let i=0;i<26;i++){
  const yy=h*lineY+i*s*.006,shift=i*s*.013;
  const d='M0 '+yy+' C '+(w*.3)+' '+(yy-h*.13+shift)+' '+(w*.52)+' '+(yy+h*.21-shift)+' '+w+' '+(yy-s*.07+shift*.46);
  path(d,i%5===0?sub:light?(a?'#9abde0':'#e4b981'):(a?'#2278c2':'#b75b36'),(i%5===0?2.9:1.2)*scale)
 }
 box(X,h*.105,s*.043,s*.043,sub);box(X+.055*s,h*.105,s*.012,s*.043,sub);
 text(a?'JIANG AN    /    TECH SALON':'JIANG AN    /    CRAFT MARKET',X+s*.09,h*.105+s*.036,Math.min(s*.028,w*.022),sub);
 const size=Math.min(w*.8/title.length,s*(id==='M06'?.23:.155));
 text(title,X,h*(vert?.34:.445),size);
 const slogan=({M01:'连接灵感   共创未来',M02:'欢迎来到江岸',M03:'技术与生活的交汇',M04:'从灵感到应用',M05:cfg.title,M06:'特邀嘉宾',M07:'活动通行证',M08:back?'主题分享   圆桌交流   自由体验':'技术分享与圆桌对话',M09:'请沿指引前行',M10:'会场入口'})[id];
 text(a?slogan:'手作与生活',X,h*(vert?.42:.56),Math.min(w*.047,s*.057,w*.8/(a?slogan.length:5)),sub);
 if(['M09','M10'].includes(id)){
  const xx=w*.79,yy=h*.49;
  path('M'+(xx-s*.12)+' '+yy+' H'+(xx+s*.06)+' M'+(xx-s*.01)+' '+(yy-s*.07)+' L'+(xx+s*.06)+' '+yy+' L'+(xx-s*.01)+' '+(yy+s*.07),sub,s*.018)
 }
 text((id==='M08'&&back?'02   /   PROGRAM':a?'WUHAN   /   JIANG AN':'CITY   /   MAKERS'),X,h*.897,Math.min(s*.031,w*.027),sub);
 return ops
}
function svgArt(m,back=false,original=false){
 const pic=original?null:artFiles[m.id];
 const body=pic?`<image width="${m.w}" height="${m.h}" href="${pic.url}" preserveAspectRatio="none"/>`:artOps(m,back).map(([kind,x,y,u,v,c])=>{
  if(kind==='rect')return `<rect x="${x}" y="${y}" width="${u}" height="${v}" fill="${c}"/>`;
  if(kind==='text')return `<text x="${x}" y="${y}" fill="${c}" font-family="Microsoft YaHei, sans-serif" font-size="${v}" font-weight="700">${E(u)}</text>`;
  return `<path d="${u}" fill="none" stroke="${c}" stroke-width="${v}"/>`
 }).join('');
 return `<svg xmlns="http://www.w3.org/2000/svg" width="${m.w}mm" height="${m.h}mm" viewBox="0 0 ${m.w} ${m.h}">${body}</svg>`
}
function artTable(){
 return csv([['物料编号','点位','物料名','净宽mm','净高mm','单边出血mm','含出血宽mm','含出血高mm','外页宽mm','外页高mm','材料','工艺','最低DPI','数量','页数','预检'],...catalog().map(m=>[m.id,m.p,m.name,m.w,m.h,m.b,m.w+2*m.b,m.h+2*m.b,m.w+2*m.b+24,m.h+2*m.b+24,m.material,m.finish,m.dpi,m.q,m.sides,checkArt(m).status])])
}
function printPage(){
 warn('');$('#toast').hidden=true;
 const list=catalog();currentArt=Math.min(currentArt,list.length-1);
 const m=list[currentArt],ch=checkArt(m),pic=artFiles[m.id],bad=list.filter(x=>!checkArt(x).ok);
 $('#content').innerHTML=`<div class="stack">${jobBar()}
 <div class="card" id="printOps"><div class="pair"><div><h2>本机 Python 印前工作台　${pill(bad.length?bad.length+' 项拦截':list.length+' 款通过尺寸预检',bad.length?'danger':'')}</h2>
 <p>Python 在浏览器本地执行，批量包内附源码和任务文件。矢量字形转路径。自带位图按成品尺寸验算 DPI，外扩边缘补出血，M01 留白。每侧另留 12 mm 放裁切标记。</p></div>
 <div class="ops">${location.protocol==='file:'?'':'<a class="btn" href="bleed.html">印刷 PDF 加出血</a>'}${btn('下载尺寸表','artCsv')+btn('批量导出设计与 PDF','artZip','main')}</div></div></div>
 <div class="split"><section class="card">${table(['选择物料','点位','净尺寸 mm','出血','最低 DPI','状态'],list.map((r,i)=>[btn(r.id+' '+r.name,'chooseArt','sm'+(i===currentArt?' active':''),'data-i="'+i+'"'),r.p,r.w+' × '+r.h,r.b+' mm',r.dpi,pill(checkArt(r).status,checkArt(r).ok?'':'danger')]),'printTable')}
 <div class="note op">${isA()?'M03 / M04 按款分配展板，M05 按展架数量出稿。M07、M08、M10 是额外工艺测试，M09 对应追加需求。额外印件不计入基准报价。':'B 场地只列打卡墙、门型展架与桌卡。十款工艺自测请切换 A 场地。'}</div>
 ${isA()?'<div class="note amber op">P05 对应 M06 双面台卡，项目基准 200 × 100 mm。纸张、表面工艺及版面须签样。M08 四色工艺需印厂按其 ICC 转换打样。</div>':''}
 </section><section class="card stack"><div class="pair"><h2>${m.id} · ${m.name}</h2>${pill(m.q+' 件 / '+m.sides+' 面')}</div>
 <div class="preview">${svgArt(m)}</div>
 <div><b>${m.material} · ${m.finish}</b><p>含出血 ${m.w+2*m.b} × ${m.h+2*m.b} mm　·　外页 ${m.w+2*m.b+24} × ${m.h+2*m.b+24} mm</p></div>
 <div id="artVerdict" role="status" class="note ${ch.ok?'':'rejected'}">${pic?pic.width+' × '+pic.height+' px　':''}${ch.status} · ${m.dpi} DPI 门槛。${pic&&!ch.ok?'拦截导出，成品至少需要 '+Math.ceil(m.dpi*m.w/25.4)+' × '+Math.ceil(m.dpi*m.h/25.4)+' px，请核对比例与安全区。':''}${pic&&m.sides===2?'替换图用于正反两面，出厂前核对。':''}</div>
 ${m.id==='M05'&&pic&&isA()?'<label><input type="checkbox" id="artSafe" '+(pic.safe?'checked':'')+'> 核实底部 100 mm 内没有关键信息</label>':''}
 <div class="ops"><label class="btn">换稿 JPG / PNG<input id="artPick" type="file" accept="image/png,image/jpeg" hidden></label>${btn('恢复矢量稿','clearArt')+btn('下载 PDF','artOne','main')}</div>
 ${isA()?'<div class="ops">'+btn('M10 低清测试','demoLow','sm')+btn('换高清复检','demoHigh','sm')+btn('下载低清原图','downloadTrap','sm')+'</div>':'<div class="ops">'+btn('M06 低清测试','cardTrial','sm','data-k="1"')+btn('换高清复检','cardTrial','sm','data-k="12"')+'</div>'}
 <small>设计稿不联网，仅在本页内存使用。屏幕颜色不作为印厂色样，批量文件须经工艺确认。</small></section></div></div>`;
 bindJobs();
 $('#artPick').onchange=async e=>{try{const url=await imageURL(e.target.files[0]);const img=await bitmap(url);artFiles[m.id]={url,width:img.naturalWidth,height:img.naturalHeight};printPage()}catch(err){toast(err.message)}};
 if($('#artSafe'))$('#artSafe').onchange=e=>{pic.safe=e.target.checked;printPage()}
}
async function testPicture(k){
 const m=catalog().find(x=>x.id==='M10')||catalog()[0],prior=artFiles.M10;delete artFiles.M10;
 const svg=svgArt(m);if(prior)artFiles.M10=prior;
 const img=await bitmap('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg));
 const c=document.createElement('canvas');c.width=400*k;c.height=300*k;c.getContext('2d').drawImage(img,0,0,c.width,c.height);
 return {url:c.toDataURL('image/png'),width:c.width,height:c.height}
}
async function sample(k){currentArt=catalog().findIndex(m=>m.id==='M10');artFiles.M10=await testPicture(k);printPage()}
async function artPackage(){
 const list=catalog(),jobs=[],checks=[],out={'尺寸与工艺.csv':artTable()};
 for(const m of list)if(!checkArt(m).ok)throw Error('停止整批导出：'+m.id+' '+checkArt(m).status);
 for(const m of list){
  const name=filename(m);
  const pdf=await makePDF(m,jobs,out);
  checks.push(readPressBoxes(pdf,m,name+'.pdf'));
  out['成品PDF/'+name+'.pdf']=pdf;
  out['设计稿/'+name+'.svg']=svgArt(m);
  if(m.sides===2)out['设计稿/'+name+'-背.svg']=svgArt(m,true)
 }
 if(isA()){
  out['低清与高清/M10_lowres_trap.png']=bytes((await testPicture(1)).url);
  out['低清与高清/M10_highres.png']=bytes((await testPicture(6)).url)
 }
 pythonFiles(out,jobs);
 out['印件复核.csv']=csv([pressHeaders,...checks]);
 out['交接说明.txt']='\ufeff样稿供工艺验收，正式下单须签样。成品框 TrimBox，出血框 BleedBox，外页每侧另留 12mm；超长页使用 PDF UserUnit，请按实际尺寸打印，禁用缩放适配。原生矢量不适用位图 DPI。彩色稿按 RGB 描述，须结合印厂 ICC 打样。位图边缘延展请逐张确认。'+(isA()?'M06 双面台卡尺寸以本包尺寸与工艺表为准；M07/08/09/10 不含在基准价内。':'');
 const data=zip(out);if(step===29)showPressProof(checks);return data
}
Object.assign(handlers,{
 chooseArt:d=>{currentArt=+d.i;printPage()},clearArt:()=>{delete artFiles[catalog()[currentArt].id];printPage()},
 downloadTrap:async()=>save('M10_lowres_trap.png',bytes((await testPicture(1)).url),'image/png'),
 demoLow:()=>sample(1),demoHigh:()=>sample(6),artCsv:()=>save('尺寸与工艺.csv',artTable()),
 artOne:()=>runPrintAction(async()=>{const m=catalog()[currentArt];save(filename(m)+'.pdf',await makePDF(m),'application/pdf')}),
 artZip:()=>runPrintAction(async()=>{warn('');toast('正在本地生成印件…');save(site+'-设计与出稿.zip',await artPackage());toast('已生成本地交接包')})
});

// Only for our local writer's uncompressed, single-line page dictionaries.
const pressHeaders=['编号','PDF 文件名','成品 mm','含出血 mm','外页 mm','页数','分辨率','复核'];
function readPressBoxes(pdf,m,name){
 const doc=new TextDecoder('latin1').decode(pdf),pages=doc.match(/^<< \/Type \/Page\s[^\r\n]+/gm)||[];
 const fail=msg=>{throw Error(m.id+' '+msg+'，停止出稿')};
 if(pages.length!==m.sides)fail('页数不符');
 let summary;
 for(const line of pages){
  const u=Number(/\/UserUnit\s+([\d.]+)/.exec(line)?.[1]||1);
  const sizes=[];
  for(const [box,pad] of [['TrimBox',0],['BleedBox',m.b],['MediaBox',m.b+12]]){
   const match=line.split('/'+box)[1]?.match(/^\s*\[([\d.\s]+)\]/);
   const a=match?.[1].trim().split(/\s+/).map(v=>Number(v)*u*25.4/72);
   const edge=m.b+12-pad;
   if(!a||a.length!==4||![edge,edge,edge+m.w+2*pad,edge+m.h+2*pad].every((v,i)=>Math.abs(v-a[i])<.02))fail(box+' 坐标不符');
   sizes.push(Math.round(a[2]-a[0])+' × '+Math.round(a[3]-a[1]))
  }
  summary=sizes
 }
 return [m.id,name,...summary,String(pages.length),checkArt(m).status,'通过']
}
function showPressProof(checks){
 document.getElementById('pressReport')?.remove();
 const view=document.querySelector('.batch');
 if(!view)return;
 view.insertAdjacentHTML('afterend',`<section class="card proof" id="pressReport" tabindex="-1"><h2>已核对 ${checks.length} 份 PDF　·　${checks.reduce((s,x)=>s+Number(x[5]),0)} 页</h2><p>已读取成品框、出血框、外页和页数，结果在交接包「印件复核.csv」。矢量原稿无需按位图 DPI 换算。</p>
 ${table(pressHeaders.filter((_,i)=>i!==1),checks.map(r=>r.filter((_,i)=>i!==1).map(E)))}
 <details><summary>查看完整文件名</summary>${checks.map(r=>'<div class="fileName">'+E(r[1])+'</div>').join('')}</details></section>`);
 document.getElementById('pressReport').scrollIntoView({block:'start'})
}
