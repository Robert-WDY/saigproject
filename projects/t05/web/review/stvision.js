'use strict';
// Appearance checks for frontal reference shots. No object model, no file-name or point-specific answers.
const imageHash=url=>{let h=0;for(let i=0;i<url.length;i++)h=(Math.imul(h,31)+url.charCodeAt(i))|0;return h};
const cameraLabels=['主物','主色调','数量','关键配件'];
function runsAB(flags,minWidth){
 const out=[];let start=-1;
 for(let i=0;i<=flags.length;i++){
  if(flags[i]){if(start<0)start=i}
  else if(start>=0){
   if(i-start>=minWidth)out.push([start,i-1]);start=-1
  }
 }
 return out
}
async function features(url){
 const W=224,H=126,p=canvasAB(W,H);p.drawImage(await bitmap(url),0,0,W,H);
 const data=p.getImageData(0,0,W,H).data,N=W*H;
 const mask=new Uint8Array(N),hist=new Array(64).fill(0),luma=new Uint8Array(N);
 const tones={'蓝':0,'红':0,'金橙':0,'绿':0,'紫':0},side=[];
 let color=0,texture=0;
 for(let i=0;i<N;i++){
  const x=i%W,y=Math.floor(i/W),r=data[i*4],g=data[i*4+1],b=data[i*4+2];
  const max=Math.max(r,g,b),min=Math.min(r,g,b),sat=max-min;
  luma[i]=Math.round((r+g*2+b)/4);
  hist[(r>>6)*16+(g>>6)*4+(b>>6)]++;
  if((x<6||x>=W-6)&&y>20&&y<85)side.push(luma[i]);
  if(x&&y)texture+=Math.abs(luma[i]-luma[i-1])+Math.abs(luma[i]-luma[i-W]);
  if(sat>=31&&sat>=max*.31&&max>38){
   let hue=max===r?(g-b)/sat:max===g?2+(b-r)/sat:4+(r-g)/sat;
   hue=(hue*60+360)%360;
   const tone=hue<23||hue>335?'红':hue<70?'金橙':hue<166?'绿':hue<260?'蓝':'紫';
   tones[tone]++;mask[i]=1;color++
  }
 }
 side.sort((a,b)=>a-b);const wall=side[Math.floor(side.length/2)];
 function bands(white){
  const cols=new Uint16Array(W);
  const obj=i=>mask[i]||(white&&luma[i]>=228&&luma[i]-wall>=14);
  for(let y=6;y<H-13;y++)for(let x=1;x<W-1;x++)if(obj(y*W+x))cols[x]++;
  const flags=Array.from(cols,c=>c>=H*.23);
  for(let x=1;x<W-1;x++)if(flags[x-1]&&flags[x+1])flags[x]=true;
  return runsAB(flags,6).map(([l,r])=>{
   const width=r-l+1,lines=[];
   for(let y=1;y<H;y++){
    let n=0;for(let x=l;x<=r;x++)if(obj(y*W+x))n++;
    if(n>=width*.48)lines.push(y)
   }
   const bottom=lines.at(-1)||0,top=lines[0]||0;
   let feet=false;
   for(let y=bottom+1;y<Math.min(H-1,bottom+14);y++){
    let dark=0;
    for(let x=l;x<=r;x++){
     const i=y*W+x;if(luma[i]<127&&!mask[i]&&luma[i+W]-luma[i]>20)dark++
    }
    if(dark>width*.42)feet=true
   }
   return {l,r,width,top,bottom,feet,coverage:lines.length}
  }).filter(v=>v.coverage>=H*.18)
 }
 const families=Object.keys(tones).sort((a,b)=>tones[b]-tones[a]),primary=color>N*.011?families[0]:'中性';
 const major=Object.fromEntries(families.map(c=>[c,tones[c]/Math.max(1,color)]));
 const toneName=primary==='中性'?'中性/低彩度':(major['红']>.28&&major['金橙']>.035?'红金':primary+'色');
 return {W,H,data,hist,color:color/N,texture:texture/N,primary,major,toneName,solid:bands(false),withWhite:bands(true)}
}
function compareAB(r,a,b){
 let diff=0;
 if(!a.compact)for(let i=0;i<a.data.length;i++)diff+=Math.abs(a.data[i]-b.data[i]);
 diff=a.compact?1:diff/(a.W*a.H*3*255);
 const hue=a.compact?1:a.hist.reduce((s,x,i)=>s+Math.abs(x-b.hist[i]),0)/(a.W*a.H*2);
 const parts=[],add=(kind,text)=>parts.push({title:cameraLabels[parts.length],kind,text});
 const panel=/展板|易拉宝|门型展架/.test(r.name);
 const refBands=a.withWhite.length===r.q?a.withWhite:a.solid;
 const mixed=refBands===a.withWhite&&a.solid.length<r.q;
 let bands=mixed?b.withWhite:b.solid;
 if(mixed&&bands.length<b.solid.length)bands=b.solid;
 const count=bands.length,base=bands.filter(t=>t.feet).length;
 const absent=(b.texture<1.1&&b.color<.02)||(b.color<.012&&a.color>.05&&!count);
 const strong=b.color>.07&&b.texture>1.6;
 const wrongTone=!absent&&a.color>.03&&b.color>.02&&a.primary!==b.primary&&b.major[a.primary]<.25;
 const known=refBands.length===r.q&&r.q<=12;
 const shapeClose=diff<=.048&&hue<=.15;
 if(absent)add('fail','未见预期主体，检查空墙或遮挡');
 else if((count&&strong)||shapeClose)add('pass','可见主体轮廓，内容待核');
 else add('review','主体边界不清，建议正拍');
 if(absent)add('review','没有可比较的主体');
 else if(wrongTone)add('fail','参考为'+a.toneName+'，现场以'+b.toneName+'为主');
 else if((a.primary===b.primary&&b.color>.03)||shapeClose)add('pass','接近参考的'+a.toneName);
 else add('review','光照或背景干扰，请核对实物');
 if(absent)add('fail','未能看到，要求 '+r.q+' 件');
 else if(known&&count>0&&count!==r.q&&panel)add('fail',(count<r.q?'仅见 ':'检出多余区域 ')+count+'/'+r.q+' 个独立区域，请复拍全景');
 else if((known&&count===r.q&&strong)||(shapeClose&&r.q===1))add('pass','约 '+r.q+'/'+r.q+' 个主体区域');
 else add('review','目标 '+r.q+' 件，无法可靠分离');
 if(panel){
  if(!absent&&count&&base===count)add('pass','可见 '+base+' 处底托轮廓，稳定性需实查');
  else if(!absent&&count&&known&&refBands.every(t=>t.feet)&&base<count&&shapeClose)add('fail','底托轮廓仅见 '+base+'/'+count+'，疑似缺件');
  else add('review','底托与固定件未能确认，请补看底部')
 }else if(/桁架/.test(r.material))add('review','背面桁架和配重未见，请现场核实');
 else if(/地毯/.test(r.name))add('review','压边与胶带需要现场检查');
 else if(/台卡/.test(r.name))add('review','折脚与支撑需近拍确认');
 else add('review','固定件需看背面或侧面');
 const rejected=parts.some(x=>x.kind==='fail');
 const ok=shapeClose&&!rejected&&parts.slice(0,3).every(x=>x.kind==='pass');
 let reason=absent?'与效果图不符 · 未见预期主体':wrongTone?'与效果图不符 · '+parts[1].text:
    parts[2].kind==='fail'?'数量/内容不符或未完全到位 · '+parts[2].text:
    parts[3].kind==='fail'?'疑似缺件 · 请拍底部近照':ok?'正面初筛通过 · 仍需现场核实':'与效果图构图差异较大 · 需复核';
 if(!ok&&!rejected&&shapeClose)reason='需复核 · '+(parts.find(x=>x.kind==='review')?.text||'请人工比对');
 return {ok,reason,parts}
}
async function analyse(r,url,sim=false){
 const ref=await renderRef(r),a=await features(ref),b=await features(url);
 if(fieldRef(r)){
  const key=refKey(r),status=$('#inboxStatus');
  if(status)status.textContent='正在本机比对全景和局部结构…';
  const result=await inspectScene(ref,url,a,b,r);
  return {...result,ref,url,sim,stamp:new Date().toLocaleString('zh-CN',{hour12:false}),key}
 }
 const result=compareAB(r,a,b);
 if(!uploadRefs[r.id]&&catalog().filter(m=>m.p===r.id).some(m=>!checkArt(m).ok)){
  result.ok=false;result.reason='关联印件尚未通过检查，请复核定稿。'
 }
 return {...result,ref,url,sim,stamp:new Date().toLocaleString('zh-CN',{hour12:false}),key:refKey(r)}
}
function verdictRows(x){
 if(!x)return '';
 if(!x.parts)return '<small>旧版记录，请重拍以获得四项比对。</small>';
 return '<div class="verdict">'+x.parts.map((v,i)=>'<div class="'+(v.kind==='fail'?'fail':v.kind==='pass'?'pass':'review')+'"><b>'+cameraLabels[i]+'</b><span>'+({pass:'相近',fail:'异常',review:'待核'})[v.kind]+'</span><span>'+E(v.text)+'</span></div>').join('')+'</div>'
}

let visionWorker,visionSeq=0;
const visionJobs=new Map();
async function sceneMatch(ref,url){
 async function input(src){
  const ctx=canvasAB(224,224);ctx.imageSmoothingQuality='high';
  ctx.drawImage(await bitmap(src),0,0,224,224);
  return ctx.getImageData(0,0,224,224).data
 }
 const left=await input(ref),right=url?await input(url):null;
 if(!visionWorker){
  visionWorker=new Worker('field-match.js');
  visionWorker.onerror=()=>{for(const job of visionJobs.values())job({error:'视觉模块未载入'});visionWorker=null};
  visionWorker.onmessage=({data})=>visionJobs.get(data.id)?.(data)
 }
 return new Promise((resolve,reject)=>{
  const id=++visionSeq,timer=setTimeout(()=>visionJobs.get(id)?.({error:'比对超时'}),90000);
  visionJobs.set(id,({result,error})=>{clearTimeout(timer);visionJobs.delete(id);if(error)reject(Error(error));else resolve(result)});
  visionWorker.postMessage({id,ref:left,shot:right})
 })
}

// Require edges across the frame. A sharply focused foreground alone is insufficient.
async function sceneDetail(url){
 const ctx=canvasAB(480,320);ctx.imageSmoothingQuality='high';
 ctx.drawImage(await bitmap(url),0,0,480,320);
 const d=ctx.getImageData(0,0,480,320).data,g=new Float32Array(480*320),cells=new Uint16Array(16);
 for(let i=0;i<g.length;i++)g[i]=.299*d[i*4]+.587*d[i*4+1]+.114*d[i*4+2];
 let total=0;
 for(let y=1;y<319;y++)for(let x=1;x<479;x++){
  const i=y*480+x,edge=Math.abs(g[i]*4-g[i-1]-g[i+1]-g[i-480]-g[i+480]);
  if(edge>25){total++;cells[Math.floor(y/80)*4+Math.floor(x/120)]++}
 }
 return total/g.length>.05&&cells.filter(x=>x>288).length>=8
}
async function inspectScene(ref,url,a,b,r){
 const detail=await sceneDetail(url);
 let m;
 try{m=await sceneMatch(ref,url)}catch(err){console.warn(err.message)}
 const near=detail&&m&&m.global>.54&&m.a>.55&&m.b>.49&&m.top>.76&&m.strong>=30&&m.low/m.strong>.3&&m.rms<3.8;
 const mismatch=detail&&m&&m.global<.41&&m.a<.48&&m.b<.49&&(m.top<.705||(m.top<.73&&m.strong<18&&m.global<.38));
 const evidence=near?'近':mismatch?'异':'核';
 const reason=near?'主体相近 · 请核对清单后签收':mismatch?'差异明显 · 请核实点位或搭建进度':!m?'比对未就绪 · 请人工对照或联网重试':!detail?'细节不足 · 请对焦展位主体，补拍清晰全景':'证据不足 · 请核对点位，退后补拍正面全景和底部';
 const details=m?'整体余弦 '+m.global.toFixed(2)+' · 局部匹配 '+m.strong+' 处':'模型未加载，未作自动判断';
 const same=detail&&a.primary===b.primary&&a.primary!=='中性'&&a.color>.12&&b.color>.12;
 const parts=[
  {kind:near?'pass':mismatch?'fail':'review',text:details},
  {kind:same&&!mismatch?'pass':'review',text:(same?'主要色系均为'+a.primary:'参考偏'+a.primary+'，现场偏'+b.primary)+' · 灯光与背景会影响取色'},
  {kind:'review',text:(r.special?'按清单逐件核对':'应有 '+r.q+' 件，请逐件复点')+'，全景无法可靠计数'},
  {kind:'review',text:'补拍底座、背面与连接处，现场核实固定件'}
 ];
 return {ok:false,evidence,reason,parts,metrics:m}
}
