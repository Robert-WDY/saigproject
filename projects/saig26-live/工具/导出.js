function save(name,s,mime){
 if(dirty||loading)return warn('请先生成方案或应用价格。')
 const a=document.createElement('a');a.download=name;a.href=URL.createObjectURL(new Blob([s],{type:mime}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
function saveGraphic(iso,empty=false){
 save(job.title+(iso?'-效果示意':empty?'-净区底图':'-点位图')+'.svg',draw(iso,empty),'image/svg+xml;charset=utf-8')
}
function csv(bom=false){
 const data=bom?['起始编号,截止编号,名称,材质,宽(m),深(m),高(m),数量',...items().map(r=>[r.id,r.last,r.title,r.material,r.a,r.b,r.h,r.qty].join(','))]:
 ['编号,项目,数量,单价,小计',...items().map(r=>[r.k,r.title,r.qty,(prices[r.k]/100).toFixed(2),(r.cost/100).toFixed(2)].join(',')),'合计,,,,'+(total()/100).toFixed(2)]
 save(job.title+(bom?'-物料':'-报价')+'.csv','\ufeff'+data.join('\r\n'),'text/csv')
}
function basePng(){
 const c=document.createElement('canvas')
 c.width=Math.round(job.w*60);c.height=Math.round(job.d*60)
 const g=c.getContext('2d')
 g.fillStyle='white';g.fillRect(0,0,c.width,c.height)
 g.scale(60,60);g.strokeStyle='#142c58';g.lineWidth=.10;g.strokeRect(0,0,job.w,job.d)
 g.fillStyle='white';g.fillRect(job.w/2-1,job.d-.1,2,.1)
 for(const r of job.zones){g.fillStyle='#6b758b';g.fillRect(r.x,r.y,r.a,r.b)}
 c.toBlob(blob=>save(job.title+'-净区底图.png',blob,'image/png'))
}
function proposal(){
 const sheets=[]
 const theme=original()?job.idea:'按主色 '+job.color+' 制作背板，入口使用木色接待台。请按现场采光核对色样。'
 const notes='<h3>设计意向</h3><p>'+theme+'</p>'+(job.memo?'<h3>需求备忘</h3><p>'+esc(job.memo)+'</p>':'')
 sheets.push(title(true)+(original()?concept():draw(true))+'<h2>动线与分区</h2><p>'+route()+'</p>'+notes+'<div class="stat">'+(job.key?'样例采用自拟净尺寸和禁摆区，原场地照片仅供设计参考。':'依据录入的净尺寸与手标禁摆区绘制。')+'请在搭建前复尺，以确认后的平面图为准。</div>')
 sheets.push('<h1>布置与点位</h1>'+draw(false)+'<p>网格间距 1 m。蓝色浅带为预留中轴，红色为禁摆区。左上角为原点，向右为 X，向下为 Y。</p><div class="legend">'+items().map(r=>'<span>'+r.k+'　'+r.title+' × '+r.qty+'</span>').join('')+'</div>'+zonesPanel(false)+'<h3>执行顺序</h3><p>先复核门位、通道、柱距、净高和承重，再按坐标放线。安装背板'+(job.mode==='发布会'?'与台面':'')+'后依次摆放家具、导视。按编号核验并检查通行条件，撤场反向执行。</p>')
 if(original())sheets.push('<h1>空间轴测 · 示意</h1>'+draw(true)+'<h3>从入口看向主视觉</h3><p>'+route()+'</p><p>轴测图与坐标表使用同一组点位。墙面、采光、道具和材质仅供参考。</p>')
 sheets.push(list(false)+quote(false))
 for(let i=0;i<points.length;i+=26)sheets.push(coords(points.slice(i,i+26)))
 return '<!doctype html><html lang="zh-CN"><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>'+esc(job.title)+'</title><style>'+document.querySelector('style').textContent+'</style><body class="proposal"><main>'+sheets.map((s,i)=>'<section><div class="running"><span>场记　/　'+esc(job.title)+'</span><span>'+String(i+1).padStart(2,'0')+'　/　'+sheets.length+'</span></div>'+s+'</section>').join('')+'</main></body></html>'
}
$('download').onclick=()=>save(job.title+'-提案.html',proposal(),'text/html;charset=utf-8')
sample(0)

