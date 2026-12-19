function references(){
 const img=(file,alt)=>'<img src="'+file+'" alt="'+alt+'">'
 return '<div class="photos '+(job.extra?'pair':'')+'">'+(job.photo?img(job.photo,'场地参考'):'<div class="empty">可上传现场照片，也可以直接按净尺寸排布</div>')+(job.extra?img(job.extra,'场地侧面'):'')+'</div><small>'+job.credit+'</small>'+
 (job.inspo?'<div class="inspo">'+img(job.inspo,'布置参考')+'<div><b>'+job.ref+'</b><small>网上参考 · '+job.source+'</small></div></div>':'')
}
function form(){
 const field=(l,k,extra='')=>'<label>'+l+'<input required id="'+k+'" value="'+esc(job[k])+'" '+extra+'></label>'
 return '<div class="choose"><h1>活动布置方案</h1><div class="row"><button onclick="sample(0)" aria-pressed="'+(job.key==='a')+'">A　SAIG 发布会</button><button onclick="sample(1)" aria-pressed="'+(job.key==='b')+'">B　展厅市集</button><button onclick="sample(2)">＋ 新场地</button></div></div>'+
 '<div class="grid">'+card('客户需求','<form id="brief">'+
 '<div class="row parse"><input aria-label="一句话需求" id="prompt" maxlength="180" placeholder="如 16×12米，发布会60人，预算6500元"><button type="button" id="parse">识别填表</button></div>'+
 field('活动名称','title','maxlength="24"')+'<div class="grid"><label>布置类型<select id="mode">'+['发布会','市集'].map(m=>'<option '+(job.mode===m?'selected':'')+'>'+m+'</option>').join('')+'</select></label>'+field('<span id="unit">'+(job.mode==='市集'?'摊位数':'座位数')+'</span>','n','type="number" min="1" max="300"')+'</div><div class="grid">'+field('净宽（米）','w','type="number" min="10" max="40" step=".1"')+field('净深（米）','d','type="number" min="9" max="30" step=".1"')+'</div><div class="grid">'+field('物料预算（元，0 不限）','budget','type="number" min="0" max="999999999" step=".01"')+field('主题色','color','type="color"')+'</div><label>设计备注 · 仅供人工复核<textarea id="memo" maxlength="180" rows="2">'+esc(job.memo)+'</textarea></label><button class="primary">生成四项交付物 →</button></form>')+
 card('现场与参考','<div id="refs">'+references()+'</div><div class="grid files"><label>更换场地照片<input type="file" accept="image/png,image/jpeg" id="photo"></label><label>叠加平面底图<input type="file" accept="image/png,image/jpeg" id="base"></label></div><small>PNG / JPEG，单张 ≤ 8 MB。底图裁至净区，入口朝下。无图时按尺寸绘制，柱位需手标。</small><div class="basis"><div id="baseInfo">'+(job.base?'已载入底图。':job.key?'样例净尺寸及柱位为自拟数据，请现场复尺。':'按填写尺寸绘制底图。')+'</div><button id="removeBase" '+(job.base?'':'hidden')+'>移除底图</button><span id="zoneInfo">已标 '+job.zones.length+' 处禁摆区</span> <button id="clear" '+(job.zones.length?'':'hidden')+'>清除旧柱位</button></div>')+'</div>'
}
function parse(){
 const s=$('prompt').value.normalize('NFKC').trim()
 const dims=s.match(/(\d+(?:\.\d+)?)\s*(?:米|m)?\s*[×*xX乘]\s*(\d+(?:\.\d+)?)/)
 const w=s.match(/宽\s*(\d+(?:\.\d+)?)/),d=s.match(/(?:深|长)\s*(\d+(?:\.\d+)?)/)
 const booths=s.match(/(\d+)\s*个?\s*(?:摊|展位)/),seats=s.match(/(\d+)\s*(?:位|人|座|席|张椅)/)
 const budget=s.match(/预算[约为是上限不超控制在到\s:￥¥]*(\d+(?:\.\d+)?)\s*(万)?/)
 const mode=booths||/市集|摆摊/.test(s)?'市集':seats||/发布会|开幕式|分享会|路演/.test(s)?'发布会':null
 const patch={mode,w:dims?.[1]||w?.[1],d:dims?.[2]||d?.[1],n:mode==='市集'?booths?.[1]:seats?.[1],budget:budget?Math.round(+budget[1]*(budget[2]?10000:1)*100)/100:null,color:s.match(/#[a-fA-F0-9]{6}/)?.[0]}
 const names={w:'宽',d:'深',n:'数量',mode:'类型',budget:'预算',color:'颜色'},found=[]
 for(const [k,v] of Object.entries(patch))if(v!=null){$(k).value=v;found.push(names[k]+v)}
 if(!found.length)return warn('未识别。请使用阿拉伯数字，例如「16×12米，发布会48人，预算6000元」。')
 $('prompt').dataset.pending='no';$('mode').onchange();dirty=true
 warn('已填入'+found.join('、')+'。请核对其余字段和原有禁摆区，其他要求请写入备注。')
}
function zonesPanel(edit){
 const zones=job.zones
 const rows=zones.map((r,i)=>'<div class="zone">Z'+(i+1)+'　('+r.x+', '+r.y+')　'+r.a+' × '+r.b+' m'+(edit?'<button onclick="setZones('+i+')">移除</button>':'')+'</div>').join('')
 if(!edit)return rows?'<h3>禁摆区 · 坐标与宽深</h3>'+rows:''
 return '<div class="zones"><h3>柱位与禁摆区</h3>'+rows+'<small>从左上角量起，向右为 X，向下为 Y。单位为米，含预留空间。</small><form id="zonesForm"><div class="coords">'+['X','Y','宽','深'].map((t,i)=>'<label>'+t+'<input required type="number" id="zone'+i+'" step=".01" min="'+(i<2?0:0.01)+'" max="40" placeholder="'+(i<2?'0':'1')+'"></label>').join('')+'</div><button>添加禁摆区并重排</button></form></div>'
}
function setZones(remove){
 const zones=[...job.zones]
 if(remove===undefined){
  const [x,y,a,b]=[0,1,2,3].map(i=>+$('zone'+i).value)
  zones.push({x,y,a,b})
 }else zones.splice(remove,1)
 const next={...job,zones}
 try{points=layout(next);job=next;render(1);warn('已更新点位，数量和总价不变。')}catch(e){warn(e.message)}
}
function route(){
 const market=job.mode==='市集'
 const rows=new Set(points.filter(p=>p.k===(market?'D':'C')).map(p=>p.y)).size
 return '左侧接待台签到，右侧导视引流。'+(market?'沿中轴布置 '+rows+' 排，共 '+job.n+' 个摊位。远端背板前留出合影空间。':'沿中轴进入 '+rows+' 排座区，共 '+job.n+' 席。舞台居中，背板设在台后。')+' 入口至前区预留 2 m 中轴。'
}
function plan(){
 return '<div class="grid panes">'+card('点位平面图　/　每格 1 m',draw(false)+'<div class="row"><button onclick="saveGraphic(false)">下载点位图 SVG ↓</button><button onclick="saveGraphic(false,true)">下载净区底图 ↓</button><button onclick="basePng()">导出净区 PNG ↓</button></div><small>淡蓝色为中轴，红色为禁摆区。'+(job.key?'样例几何为自拟，须现场复尺。':'按录入数据绘制。')+'</small>')+
 card('入场与布置','<p>'+route()+'</p><div class="legend">'+items().map(r=>'<span>'+r.k+'　'+r.title+' × '+r.qty+'</span>').join('')+'</div><small>已检查边界、物件重叠、禁摆区与中轴。实际门位、通行及安装条件须现场复核。</small>'+zonesPanel(true))+'</div>'+coords(points)
}
function coords(rows){return card('放样坐标 · 左上角为原点，向右 X，向下 Y（米）',table(['点位','名称','X','Y','宽','深','高'],rows.map(p=>[p.id,p.title,p.x,p.y,p.a,p.b,p.h])),'coordsTable')}
function concept(){
 return original()?'<img class="hero" src="'+assets[job.key]+'" alt="效果示意"><small>AI 效果示意，非实景。仅供确认氛围和配色，件数与位置以点位图为准。展品及装饰不计价。</small>'+(job.key==='b'?'<small style="display:block">展厅参考与 AI 改绘 · '+job.credit+' · 机位与布置已重构</small>':''):''
}
function effect(){
 return '<div class="grid panes">'+card('空间效果图 · 示意',concept()||draw(true))+card('设计说明','<div class="swatch" style="background:'+job.color+'"></div><h3>'+job.color+'　/　暖木色</h3><p>'+(original()?job.idea:route())+'</p><p>'+esc(job.memo)+'</p><small>'+(original()?'下方轴测图按本次点位绘制。修改需求后将只展示更新的轴测示意。':'本次按点位绘制轴测示意。原场地的墙面、门窗与采光未测绘。')+'</small><div class="row"><button onclick="saveGraphic(true)">下载效果示意 SVG ↓</button></div>')+'</div>'+(original()?card('点位轴测 · 示意',draw(true),'axon'):'')
}
function list(edit=true){return card('物料清单',table(['图上编号','品名','规格 · 宽 × 深 × 高（米）','材质','数量'],items().map(r=>[r.id+(r.qty>1?' – '+r.last:''),r.title,[r.a,r.b,r.h].join(' × '),r.material,r.qty]))+'<p class="stat">共 '+items().length+' 类，'+points.length+' 件。每个点位对应一件成品，搭建时按编号核对。</p>'+(edit?'<button onclick="csv(true)">导出物料 CSV</button>':''))}
function quote(edit=true){
 return card('单场物料报价 · 人民币',table(['编号','项目','数量','单价（元）','小计'],items().map(r=>[r.k,r.title,r.qty,edit?'<input type="number" min="0" step=".01" max="999999.99" aria-label="'+r.title+'单价" id="rate'+r.k+'" value="'+(prices[r.k]/100).toFixed(2)+'">':money(prices[r.k]),money(r.cost)]))+
 '<div class="stat row"><span class="sum">合计　'+money(total())+'</span>'+(edit?'<button class="primary" onclick="reprice()">应用单价并重算</button><button onclick="csv()">导出报价 CSV</button>':'')+'</div>示例价格表，按件数 × 单场单价计算，以分为单位求和。未含税费、场租、运输和安装。'+(edit?'修改单价后本次会话内通用。':''))}
function reprice(){
 const patch={}
 for(const r of items()){
  const raw=$('rate'+r.k).value
  if(!/^\d{1,6}(\.\d{1,2})?$/.test(raw))return warn('请输入 0 到 999999.99 之间的单价，最多两位小数。')
  patch[r.k]=Math.round(Number(raw)*100)
 }
 Object.assign(prices,patch);dirty=false;render(4)
}
function warn(msg){$('msg').textContent=msg;$('msg').scrollIntoView({block:'nearest'})}
function sample(i){
 if(loading)return
 job=i===2?{key:'',title:'',mode:'发布会',n:30,w:14,d:12,budget:0,memo:'',color:'#2346bd',credit:'新场地 · 请核实尺寸与数量',zones:[]}:{...samples[i]}
 points=layout(job);dirty=i===2;current=0;render(0,true)
}
function upload(el){
 const f=el.files[0];if(!f)return
 if(!['image/jpeg','image/png'].includes(f.type)||f.size>8388608){el.value='';return warn('请提供 8 MB 以内 PNG 或 JPEG。')}
 loading++;el.disabled=true;el.removeAttribute('data-ready')
 const read=new FileReader(),img=new Image()
 read.onerror=img.onerror=()=>{loading--;el.disabled=false;el.value='';warn('图片无法读取，请重新选择。')}
 read.onload=()=>img.src=read.result
 img.onload=()=>{
  loading--;el.disabled=false;el.dataset.ready='yes'
  if(el.id==='base'){job.baseRatio=img.naturalWidth/img.naturalHeight;$('baseInfo').textContent='已载入 '+img.naturalWidth+' × '+img.naturalHeight+' px。';$('removeBase').hidden=false}
  job[el.id]=read.result
  if(el.id==='photo'){job.key='';job.extra=job.inspo=null;job.credit='用户导入的场地参考图';$('refs').innerHTML=references()}
  warn('已载入图片。原有禁摆区保留，换场请先清除旧柱位，按新底图手标。');dirty=true
 }
 read.readAsDataURL(f)
}
function render(i,force=false){
 if(loading)return warn('图片读取中。')
 if(dirty&&!force)return warn(current===0?'请先生成方案。':'请先应用单价。')
 current=i;$('msg').textContent=''
 $('nav').innerHTML=labels.map((l,j)=>'<button data-view="'+(j+1)+'" aria-current="'+(i===j)+'" onclick="render('+j+')"><em>0'+(j+1)+'</em>'+l+'</button>').join('')
 $('panel').innerHTML=(i?title():'')+[form,plan,effect,list,quote][i]()
 $('panel').oninput=e=>{if(i!==1&&e.target.type!=='file')dirty=true}
 if(i===1)$('zonesForm').onsubmit=e=>{e.preventDefault();setZones()}
 if(i===0){
  $('parse').onclick=parse
  $('prompt').oninput=()=>{$('prompt').dataset.pending=$('prompt').value.trim()?'yes':'no'}
  $('prompt').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();parse()}}
  $('clear').onclick=()=>{job.zones=[];$('zoneInfo').textContent='已清除禁摆区';$('clear').hidden=true;dirty=true}
  $('removeBase').onclick=()=>{if(loading)return;delete job.base;delete job.baseRatio;$('base').value='';$('baseInfo').textContent='';$('removeBase').hidden=true;dirty=true;warn('已移除底图，请重新生成。')}
  $('mode').onchange=()=>$('unit').textContent=$('mode').value==='市集'?'摊位数':'座位数'
  for(const id of ['base','photo'])$(id).onchange=()=>upload($(id))
  $('brief').onsubmit=e=>{
   e.preventDefault()
   if(loading)return warn('图片读取中，请稍候。')
   if($('prompt').dataset.pending==='yes')return warn('请先点击识别填表并核对结果，或清空一句话需求。')
   const j={...job}
   for(const k of ['title','memo','mode','color','w','d','n','budget'])j[k]=['w','d','n','budget'].includes(k)?+$(k).value:$(k).value.trim()
   if(!j.title)return warn('请填写活动名称。')
   try{points=layout(j);job=j;dirty=false;render(1);window.scrollTo(0,0)}catch(ex){warn(ex.message)}
  }
 }
}

