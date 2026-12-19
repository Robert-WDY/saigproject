const el=s=>document.querySelector(s)
const items=[['明信片','PC',148,100,3,'白卡双面'],['帆布袋','BG',240,260,5,'帆布热转印花区'],['冰箱贴','MG',65,65,3,'方形覆膜软磁'],['图案','ART',148,100,0,'插画题签']]
const pics=[],messages=['','','']
let job,reverse=false,selected=0,product=0,exporting=false,timer,last='',pollTimer
const node=(type,t,cls)=>{const e=document.createElement(type);e.textContent=t||'';if(cls)e.className=cls;return e}
function notice(msg){el('#feedback').textContent=msg;clearTimeout(timer);if(msg)timer=setTimeout(()=>notice(''),5200)}
function fitting(im,j){
 const width=items[j][2],box=j===0||j===3?[120,80]:j===1?[174,116]:[.88*width,.59*width]
 const ppi=Math.max(302,25.4*im.naturalWidth/box[0],25.4*im.naturalHeight/box[1])
 return {ppi:Math.floor(ppi),w:25.4*im.naturalWidth/ppi,h:25.4*im.naturalHeight/ppi}
}
function draw(i,j,print=false,back=false){
 const [,,w,h,b]=items[j],bleed=print?b:0,W=w+2*bleed,H=h+2*bleed
 const canvas=document.createElement('canvas'),m=print?12.8:1000/w,im=pics[i],card=job.cards[i]
 canvas.width=Math.ceil(W*m);canvas.height=Math.ceil(H*m)
 const c=canvas.getContext('2d',{alpha:false})
 const ink=['#173f38','#88381e','#143958'][i],red='#aa3d24',cream='#fff7e5'
 c.scale(canvas.width/W,canvas.height/H);c.fillStyle=back?'#fffdf6':cream;c.fillRect(0,0,W,H)
 c.translate(bleed,bleed)
 function label(s,x,y,size,max,color=ink,align='left',f=0){
  c.save();c.scale(.1,.1);c.textAlign=align;c.fillStyle=color
  c.font=(f===2?'':'bold ')+size*10+'px '+['"Noto Serif SC",SimSun,serif','Arial,"Microsoft YaHei",sans-serif','KaiTi,serif'][f]
  c.fillText(s,10*x,10*y,10*max);c.restore()
 }
 function line(x,y,u,z,col='#bcb39d'){
  c.strokeStyle=col;c.lineWidth=.2;c.beginPath();c.moveTo(x,y);c.lineTo(u,z);c.stroke()
 }
 const seq='0'+(i+1)
 if(back){
  label(job.place,7,13,5.1,60)
  label(card.title+'　/　'+seq,7,20,3,60,red)
  label(card.caption,7,27,3,61,ink,'left',2)
  line(74,8,74,92)
  for(let l=0;l<5;l++)line(7,40+l*10,67,40+l*10,'#dbd5c5')
  wrap(messages[i]).slice(0,5).forEach((s,n)=>label(s,7,38+n*10,3.9,59,'#173a52','left',2))
  c.strokeStyle=red
  for(let x=0;x<6;x++)c.strokeRect(81+x*6.3,9,5.1,6.8)
  c.strokeStyle='#ad9e88';c.setLineDash([1,.8]);c.strokeRect(122,7,19,25);c.setLineDash([])
  label('贴邮票处',131.5,20.5,2.6,16,'#736d60','center')
  label('收件地址',81,39,2.8,35);label('收件人',81,67,2.8,35)
  for(const y of [49,60,77])line(81,y,141,y)
  label('沿街散步　 /　AI 生成插画',7,92,2.54,64,ink,'left',1)
  label('明 信 片　 /　 P O S T C A R D',141,92,2.6,60,ink,'right',1)
  return canvas
 }
 function fit(x,y,width,height){
  const scale=Math.min(width/im.naturalWidth,height/im.naturalHeight,fitting(im,j).w/im.naturalWidth*(j===2?100/w:1))
  const u=im.naturalWidth*scale,v=im.naturalHeight*scale
  c.imageSmoothingQuality='high';c.drawImage(im,x+(width-u)/2,y+(height-v)/2,u,v)
 }
 if(j===0||j===3){
  fit(6,6,120,80)
  label(seq,137,12,4.2,12,red,'center',1)
  line(133,15,141,15,red)
  const chars=Array.from(job.place),step=Math.min(10,57/chars.length)
  chars.forEach((v,n)=>label(v,137,20+step*(n+.8),Math.min(7.1,step*.85),12,ink,'center'))
  label('AI 生成',137,85.2,2.55,14,ink,'center',1)
  label(card.title,6,94,4.3,34)
  label(card.caption,44,94,3.2,81,ink,'left',2)
  label('WALK',142,94,2.65,15,red,'right',1)
 }else if(j===1){
  const dim=fitting(im,j),x=(w-dim.w)/2,y=126-dim.h/2
  c.strokeStyle=ink;c.lineWidth=.68;c.strokeRect(15,15,210,230);c.lineWidth=.24;c.strokeRect(18,18,204,224)
  label('S T R E E T     W A L K     /     '+seq,120,33,4.2,158,red,'center',1)
  label(job.place,120,55,14,176,ink,'center')
  fit(x,y,dim.w,dim.h)
  c.strokeStyle=ink;c.lineWidth=.42;c.strokeRect(x-3,y-3,dim.w+6,dim.h+6)
  label(card.title,120,202,9,163,ink,'center')
  label(card.caption,120,216,6.6,153,ink,'center',2)
  label('AI 生成',120,234,4,50,ink,'center',1)
  line(38,232,101,232,ink);line(139,232,202,232,ink)
 }else{
  c.scale(w/100,w/100)
  const y=h*100/w
  label(job.place,6,12.7,6.6,70);label(seq,94,12.7,5.3,12,red,'right',1)
  fit(6,(y-59)/2,88,59)
  label(card.title,6,y-8,5.2,65);label('AI 生成',94,y-8,3.6,21,ink,'right',1)
 }
 return canvas
}
function wrap(v){return v.split('\n').flatMap(t=>t.match(/.{1,15}/gu)||[''])}
let pending=false, restoring=false, generation=0
function active(){return pending||restoring||job&&['search','drawing'].includes(job.stage)}
function refresh(){
 el('form button').disabled=active()||exporting
 el('#pack').disabled=exporting||job?.stage!=='done'
 el('#pdf').disabled=exporting
 el('#words').disabled=exporting
 el('input').disabled=!!active()||exporting;el('select').disabled=!!active()||exporting
 document.querySelectorAll('.actions button,#retry').forEach(x=>x.disabled=exporting)
}
function preview(j=0,b=false){
 product=j;reverse=b
 el('#art').className=['','bag','magnet'][j]
 el('#art').replaceChildren(draw(selected,j,false,b))
 el('#selected').textContent=job.cards[selected].title+' · '+job.place
 if(el('#words').value!==messages[selected])el('#words').value=messages[selected]
 const [name,,w,h,d,mat]=items[j]
 el('#measure').textContent=name+'　'+w+' × '+h+' mm　单边出血 '+d+' mm · '+mat
 const im=pics[selected],eff=fitting(im,j).ppi
 el('#measure').textContent+=' · 原图在当前版面约 '+eff+' ppi'+(eff<300?'，放大印花请先看布样。':'。')
 el('#pdf').textContent='下载'+(j===0?'双面':'')+name+' PDF'
 document.querySelectorAll('#types button').forEach((s,n)=>s.classList.toggle('active',n===(j?j+1:b?1:0)))
}
function link(card){const a=node('a',card.source+' ↗');a.href=card.url;a.target='_blank';a.rel='noopener noreferrer';return a}
function show(){
 document.body.classList.add('started')
 if(!el('input').value&&job.input)el('input').value=job.input
 el('#progress').hidden=false
 el('form button').textContent=job.stage==='done'?'重新检索并绘制　→':'联网查找并绘制　→'
 const n=job.cards.filter(t=>t.status==='done').length
 const steps=[job.searched?'done':job.stage==='error'?'failed':'drawing',...[0,1,2].map(i=>job.cards[i]?.status||'queued')]
 const value=steps.filter(s=>s==='done').length*25
 el('#percent').textContent=value+'%'
 el('#meter').setAttribute('aria-valuenow',value)
 el('#meter').classList.toggle('working',active())
 el('#fill').style.width=value+'%'
 el('#steps').replaceChildren(...steps.map((s,i)=>node('span',(i?'插画 '+i:'联网取材')+' · '+({done:'完成',drawing:i?'绘制中':'查询中',queued:'等待',failed:'失败'})[s],s)))
 el('#status').textContent=({search:'正在查询「'+job.input+'」的公开资料…',drawing:'正在按本次取材绘制插画　'+n+' / 3',error:'本次没有生成作品',done:'三幅新图已生成',partial:'已生成 '+n+' 张，剩余图片可单独重试'})[job.stage]
 el('#detail').textContent=job.error||(job.hits?'检索返回 '+job.hits+' 个不同网址。点击下方来源可核对取材，点明信片可写寄语。':'未取得可追溯的搜索结果前，不会开始绘制。')
 el('#detail').textContent+='　提交时间 '+new Date(job.start).toLocaleString()+'　·　任务 '+job.id.slice(0,8)
 el('#retry').hidden=job.stage!=='partial'
 el('#results').hidden=!job.cards.length
 refresh()
 if(!job.cards.length)return
 el('#heading').textContent=job.place+' · 本次取材'
 const grid=el('#grid'),sources=el('#sources')
 grid.replaceChildren();sources.replaceChildren(node('p','检索完成时间　'+job.searched+'　/　'+job.queries.filter(Boolean).join(' · ')))
 job.cards.forEach((card,i)=>{
  const panel=node('article','','card'),media=node('button','','media'),body=node('div','','body')
  const open=()=>{selected=i;el('#edit').hidden=false;preview();el('#edit').scrollIntoView({behavior:'smooth'})}
  if(card.status==='done'){
   media.append(draw(i,0));media.onclick=open;media.setAttribute('aria-label','打开'+card.title)
  }else{
   media.disabled=true;media.textContent=card.status==='failed'?card.error:card.status==='queued'?'准备绘制':'正在生成新图…'
  }
  body.append(node('small','0'+(i+1)+'　/　'+(card.status==='done'?'AI 生成':'图案构思')),node('h3',card.title),node('p',card.feature),link(card))
  if(card.status==='done'){
   const row=node('div','','actions'),edit=node('button','写寄语与套用'),get=node('button','下载明信片')
   edit.onclick=open;get.onclick=()=>exportFiles(i,0);row.append(edit,get);body.append(row)
  }
  panel.append(media,body);grid.append(panel)
  sources.append(node('h3',card.title),link(card),node('p',card.scene),node('p',card.sha256?'新图 SHA-256　'+card.sha256:'尚未取得图片'))
 })
 refresh()
}
function clock(){
 if(!job)return
 const time=Math.max(0,Math.floor(((active()?Date.now():Date.parse(job.end||job.start))-Date.parse(job.start))/1000))
 el('#elapsed').textContent=Math.floor(time/60)+' 分 '+time%60+' 秒'
}
setInterval(clock,1000)
async function poll(token,run=generation){
 clearTimeout(pollTimer)
 try{
  const r=await fetch('/runs/'+token+'/data.json')
  if(r.status===404){location.hash='';location.reload();return}
  if(!r.ok)throw Error()
  const next=await r.json()
  if(next.id!==token||run!==generation)return
  const signature=JSON.stringify(next)
  if(last!==signature){
   await Promise.all(next.cards.map(async(card,i)=>{
    if(card.image&&pics[i]?.dataset?.key!==card.sha256){
     const im=new Image;im.src=card.image;await im.decode();if(run!==generation)return;im.dataset.key=card.sha256;pics[i]=im
    }
   }))
   if(run!==generation)return
   restoring=false
   if(!job)el('select').selectedIndex=Math.max(0,['Layered','Elegant','Luminous'].findIndex(t=>next.style.startsWith(t)));job=next;show();clock();last=signature
  }
  if(active())pollTimer=setTimeout(()=>poll(token,run),2200)
 }catch(e){if(run!==generation)return;console.warn(e);notice('暂时无法读取本地任务，正在重连');pollTimer=setTimeout(()=>poll(token),4500)}
}
function clearPrevious(){
 generation++;clearTimeout(pollTimer)
 job=null;last='';pics.length=0;messages.fill('')
 el('#words').value=''
 for(const selector of ['#art','#grid','#sources'])el(selector).replaceChildren()
 for(const selector of ['#edit','#results','#progress'])el(selector).hidden=true
 history.replaceState(null,'',location.pathname)
 el('form button').textContent='联网查找并绘制　→'
}
for(const selector of ['input','select'])el(selector).addEventListener('input',()=>{
 if(!active()&&!exporting&&job)clearPrevious()
})
async function submit(retry){
 if(exporting||active())return
 const payload=retry?{retry:job.id}:{place:el('input').value,style:el('select').selectedIndex}
 if(!retry)clearPrevious()
 pending=true;refresh()
 try{
  const res=await fetch('/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})
  const result=await res.json()
  if(!res.ok)throw Error(result.error)
  pending=false
  job=retry?{...job,stage:'drawing'}:{id:result.id,input:payload.place,stage:'search',start:new Date().toISOString(),cards:[]};last=''
  history.replaceState(null,'','#'+result.id);show();await poll(result.id)
 }catch(e){pending=false;notice(e.message);refresh()}
}
el('form').onsubmit=e=>{e.preventDefault();submit(false)}
el('#retry').onclick=()=>submit(true)
el('#words').oninput=()=>{messages[selected]=el('#words').value;preview(0,true);if(wrap(messages[selected]).length>5)notice('寄语超出 5 行，请删减后下载')}
el('#close').onclick=()=>el('#edit').hidden=true
el('#pdf').onclick=()=>exportFiles(selected,product)
el('#pack').onclick=()=>exportFiles()
document.querySelectorAll('#types button').forEach((b,n)=>b.onclick=()=>preview(Math.max(n-1,0),n===1))
if(/^#[a-f0-9]{32}$/.test(location.hash)){restoring=true;refresh();poll(location.hash.slice(1))}

function sheet(){
 const rows=[['文件','用户输入','检索地名','作品','取材特征','资料来源','网址','查找时间','构图','画风','图像来源','生成时间','图片SHA256','画内标识','裁切mm','单边出血mm','材质建议','原图像素','原图按版面有效ppi']]
 job.cards.forEach((card,i)=>items.forEach(([name,code,w,h,b,mat],j)=>{
  const im=pics[i],ppi=fitting(im,j).ppi
  rows.push([filename(i,j),job.input,job.place,card.title,card.feature,card.source,card.url,job.searched,card.scene,job.style,'Codex 内置图像生成工具 · 仅使用公开文字概述 · 本机字体排字',card.generated,card.sha256,'AI 生成',w+' × '+h,b,mat,im.naturalWidth+' × '+im.naturalHeight,Math.floor(ppi)])
 }))
 const cell=x=>'"'+String(x).replace(/^(\s*[=+\-@])/,"'$1").replaceAll('"','""')+'"'
 return new Blob(['\ufeff'+rows.map(row=>row.map(cell).join(',')).join('\r\n')],{type:'text/csv'})
}
async function exportFiles(index,j){
 if(exporting)return
 const all=index===undefined,targets=all?[0,1,2]:[index]
 if((all||j===0)&&targets.some(k=>wrap(messages[k]).length>5))return notice('有寄语超过 5 行，请先缩短')
 exporting=true;refresh()
 try{
  const files=[]
  for(const i of targets)for(const type of all?[3,0,1,2]:[j]){
   notice('生成 PDF　'+(files.length+1)+' / '+(all?12:1));await new Promise(r=>setTimeout(r,25))
   files.push([filename(i,type),type===0?await getPDF(i,messages[i]):await makePDF(job.place,i,type)])
  }
  const prefix=job.input+'-'+job.id.slice(0,6)
  if(all){
   files.push(['素材来源.csv',sheet()],['取材记录.json',new Blob([JSON.stringify(job,null,2)])])
   save(await zip(files),prefix+'.zip')
  }else save(files[0][1],prefix+'-'+files[0][0].split('/')[1])
  notice('已生成，请查看下载记录。')
 }catch(e){console.error(e);notice('导出失败，请用新版 Chrome 或 Edge 重试')}
 finally{exporting=false;refresh()}
}

