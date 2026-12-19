// Independent artboards. A saved element is a frozen full-resolution alpha bitmap.
;(()=>{
const ui=el('#free'),pad=el('#surface'),assets=new Map(),sources=new Map()
let view='edit',viewToken=0
let mode=1,die=2,boards={0:[],1:[],2:[]},focus={0:-1,1:-1,2:-1},loaded=false,busy=false,drag=null
const current=()=>boards[mode],chosen=()=>current()[focus[mode]],dims=()=>mode===0?[148,100,3]:mode===1?[240,160,5]:[...dies[die].slice(1,3),3]
const info=t=>el('#freeInfo').textContent=t
let filters={0:'all',1:'all',2:'all'},sorting=null
const stacks={0:{past:[],future:[]},1:{past:[],future:[]},2:{past:[],future:[]}}
const visibleLayer=l=>filters[mode]==='all'||filters[mode]===(l.id?'image':'text')
const printable=l=>visibleLayer(l)&&l.opacity>0&&(l.id||l.text.trim())
const visibleIndices=()=>current().map((l,i)=>visibleLayer(l)?i:-1).filter(i=>i>=0)
function buttons(){
 const s=stacks[mode]
 el('#undoFree').disabled=!s.past.length
 el('#redoFree').disabled=!s.future.length
 el('#emptyBoard').disabled=!current().length
 el('#delLayer').hidden=!chosen();el('#moreLayers').hidden=!current().length
 for(const id of ['exportPDF','exportPhoto','exportScene','sceneView','freeZip','keep','toBag'])el('#'+id).disabled=!current().some(printable)
}
function snapshot(){
 return JSON.stringify({list:current(),filter:filters[mode],index:focus[mode],shape:mode===2?die:null})
}
function checkpoint(){
 const s=stacks[mode]
 s.past.push(snapshot());if(s.past.length>50)s.past.shift()
 s.future=[];buttons()
}
function restore(redo){
 if(busy||drag||sorting)return
 const {past,future}=stacks[mode],from=redo?future:past
 if(!from.length)return
 ;(redo?past:future).push(snapshot())
 const state=JSON.parse(from.pop())
 boards[mode]=state.list;filters[mode]=state.filter;focus[mode]=state.index
 if(mode===2)die=state.shape
 refreshFree();info(redo?'已重做':'已撤销')
}
function track(field,fn){
 let marked=false
 field.oninput=()=>{if(!marked){checkpoint();marked=true}fn()}
 field.onchange=field.onblur=()=>marked=false
}
const btn=(txt,fn,active)=>{const b=node('button',txt);if(active!==undefined)b.setAttribute('aria-pressed',String(active));b.onclick=()=>{if(!busy)fn()};return b}
const db=()=>new Promise((resolve,reject)=>{
 const r=indexedDB.open('walk-designs',1)
 r.onupgradeneeded=()=>r.result.createObjectStore('images',{keyPath:'id'})
 r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)
})
async function storage(v){
 const conn=await db()
 return new Promise((resolve,reject)=>{
  const t=conn.transaction('images',v?'readwrite':'readonly'),s=t.objectStore('images'),q=v?s.put(v):s.getAll()
  t.oncomplete=()=>{conn.close();resolve(q.result)};t.onabort=()=>reject(t.error)
 })
}
function persist(){
 try{localStorage.setItem('walk-free-v1',JSON.stringify({boards,focus,die,mode,filters}))}catch{info('当前浏览器无法保存排版，请及时下载。')}
}
function register(a){
 if(assets.has(a.id))return
 if(a.blob)a.src=a.preview=URL.createObjectURL(a.blob)
 assets.set(a.id,a)
}
function collect(j,group){
 if(!j?.cards)return
 j.cards.forEach((c,i)=>{if(c.image)register({id:j.id+'-'+i,title:c.title,group,src:c.image,preview:c.preview||c.image,origin:{version:j.id,title:c.title,sha256:c.sha256,ref:c.url}})})
}
function library(){
 const q=el('#assetQuery').value.trim().toLowerCase(),s=el('#shelf'),groups=new Map()
 s.replaceChildren()
 const all=Array.from(assets.values()).sort((a,b)=>Number(!!b.blob)-Number(!!a.blob))
 for(const a of all){
  if(a.hidden||!(a.title+a.group).toLowerCase().includes(q))continue
  if(!groups.has(a.group)){
   const g=node('div','','tiles');s.append(node('h4',a.group),g);groups.set(a.group,g)
  }
  const b=btn(a.title,()=>run(()=>insert(a)))
  const pic=new Image();pic.loading='lazy';pic.src=a.preview;pic.alt=a.title;b.prepend(pic);draggableAsset(b,a)
  if(!a.blob){groups.get(a.group).append(b);continue}
  const wrap=node('div','','userAsset'),remove=btn('×',()=>run(async()=>{
   if(!confirm('从本浏览器删除素材「'+a.title+'」？正在使用的图层会保留。'))return
   const conn=await db()
   await new Promise((ok,fail)=>{
    const tx=conn.transaction('images','readwrite')
    const used=Object.values(boards).flat().some(l=>l.id===a.id)||Object.values(stacks).some(s=>[...s.past,...s.future].some(v=>v.includes(a.id)))
    if(used)tx.objectStore('images').put({id:a.id,title:a.title,blob:a.blob,origin:a.origin,group:a.group,hidden:true})
    else tx.objectStore('images').delete(a.id)
    tx.oncomplete=()=>{conn.close();ok()};tx.onabort=()=>fail(tx.error)
   })
   a.hidden=true;library()
  }))
  remove.className='removeAsset';remove.setAttribute('aria-label','删除素材 '+a.title)
  wrap.append(b,remove);groups.get(a.group).append(wrap)
 }
 if(!groups.size)s.append(node('p','没有匹配的素材'))
}
async function fetchImage(a){
 if(!a)throw Error('有素材已失效，请删除对应图层或重新导入。')
 if(!sources.has(a.id)){
  const image=new Image();image.src=a.src
  await image.decode()
  sources.set(a.id,image)
 }
 return sources.get(a.id)
}
function layerBase(){
 const [w,h]=dims()
 return {x:w/2,y:h/2,angle:0,opacity:100}
}
async function insert(a,point){
 const im=await fetchImage(a),[w,h]=dims()
 checkpoint()
 if(filters[mode]==='text')filters[mode]='all'
 view='edit'
 const first=!current().some(l=>l.id),cover=mode!==1&&first
 const width=cover?Math.max(w,h*im.width/im.height):Math.min(w*(first?.82:.54),h*(first?.88:.78)*im.width/im.height)
 current().push({...layerBase(),...(!cover&&point?point:{}),id:a.id,name:a.title,width:Math.ceil(width*100)/100,ratio:im.height/im.width})
 focus[mode]=current().length-1;refreshFree()
}
function paint(scale,press=false){
 const [w,h,b]=dims(),margin=press?b:0,canvas=document.createElement('canvas')
 canvas.width=Math.round((w+margin*2)*scale);canvas.height=Math.round((h+margin*2)*scale)
 const g=canvas.getContext('2d')
 g.scale(canvas.width/(w+2*margin),canvas.height/(h+2*margin));g.translate(margin,margin)
 if(mode===0){g.fillStyle='#fffdf7';g.fillRect(-margin,-margin,w+2*margin,h+2*margin)}
 if(mode===2){
  if(!press)g.clip(new Path2D(dies[die][3]))
  if(filters[mode]!=='text'){g.fillStyle='#fff8e7';g.fillRect(-margin,-margin,w+margin*2,h+margin*2)}
 }
 g.imageSmoothingQuality='high'
 for(const l of current().filter(printable)){
  g.save();g.translate(l.x,l.y);g.rotate(l.angle*Math.PI/180);g.globalAlpha=l.opacity/100
  if(l.text!==undefined){
   g.fillStyle=l.color;g.textAlign='center';g.textBaseline='middle'
   g.scale(.1,.1);g.font=(l.size*10)+'px '+l.font+',KaiTi,serif'
   g.shadowColor=l.shadow?'#0009':'transparent';g.shadowBlur=scale*.45
   const lines=l.text.split('\n')
   lines.forEach((s,k)=>g.fillText(s,0,(k-(lines.length-1)/2)*l.size*12))
  }else{
   const im=sources.get(l.id),[width,height]=bounds(l),[iw,ih,ox,oy]=cropBox(l)
   if(l.frame){
    const [,fw,fh,path]=dies[l.frame-1]
    g.translate(-width/2,-height/2);g.scale(width/fw,height/fh)
    g.clip(new Path2D(path));g.scale(fw/width,fh/height);g.translate(width/2,height/2)
   }
   if(im)g.drawImage(im,ox,oy,iw,ih)
  }
  g.restore()
 }
 // Transparent textile transfers must never repeat ink into an empty margin.
 if(press&&mode!==1)extendEdges(g,b,w+2*b,h+2*b)
 return canvas
}
function redraw(){
 const ticket=++viewToken
 if(view==='scene'){showScene(ticket);buttons();persist();return}
 if(view==='back'){
  present(postReverse(false))
  const issue=postIssue()
  info(issue||'')
  el('#postAlert').textContent=issue||''
  buttons();persist();return
 }
 const [w]=dims(),canvas=paint(960/w)
 present(canvas)
 if(chosen()&&visibleLayer(chosen()))outline()
 el('#hint').hidden=!!visibleIndices().length
 buttons()
 persist()
}
function refreshFree(){
 viewControls()
 const [w,h,b]=dims(),l=chosen()
 el('#freeSize').textContent=w+' × '+h+' mm'+(mode===2?' · 成品原尺寸 · 生产包另含出血':' · 出血 '+b+' mm')
 ui.querySelectorAll('[data-filter]').forEach(e=>e.setAttribute('aria-pressed',String(e.dataset.filter===filters[mode])))
 el('#hint').textContent=filters[mode]==='text'?'点击「＋ 文字」开始':matchMedia('(pointer:coarse)').matches?'轻点图片添加，长按可拖入':'拖入图片，或点击选择文件'
 el('#modeHelp').textContent=filters[mode]==='all'?'拖动画面中的图层，叠放顺序不变。':'仅预览和导出'+(filters[mode]==='text'?'文字':'图片')+'层，切回图文可恢复其他层。'
 ui.querySelectorAll('[data-mode]').forEach(e=>e.setAttribute('aria-pressed',String(+e.dataset.mode===mode)))
 el('#toBag').hidden=mode===1;el('#freeShapes').hidden=mode!==2||view!=='edit'
 el('#freeShapes').replaceChildren(...dies.map(([name,W,H],n)=>btn(name,()=>{
  if(n===die)return
  checkpoint()
  for(const a of current()){a.x*=W/w;a.y*=H/h}
  die=n;refreshFree()
 },n===die)))
 renderLayers()
 el('#arrange').hidden=mode!==1||!current().some(l=>l.id&&visibleLayer(l))
 const box=el('#freeFields');box.replaceChildren();el('#layerOps').hidden=!l
 if(l){
  if(l.text!==undefined){
   const text=node('textarea');text.value=l.text;text.rows=2;text.maxLength=180;text.placeholder='输入文字，支持换行'
   track(text,()=>{l.text=text.value;renderLayers();redraw()})
   const color=node('input');color.type='color';color.value=l.color;track(color,()=>{l.color=color.value;redraw()})
   box.append(text,color,btn('手写',()=>changeFace('LongCang'),l.font==='LongCang'),btn('毛笔',()=>changeFace('MaShanZheng'),l.font==='MaShanZheng'),btn('阴影',()=>{checkpoint();l.shadow=!l.shadow;refreshFree()},l.shadow))
  }
  const advanced=node("details");advanced.append(node("summary","精确位置与透明度"))
  for(const [key,label,min,max] of [['x','横向位置',0,w],['y','纵向位置',0,h],l.id?['width','宽度 mm',5,Math.max(3*w,Math.ceil(l.width))]:['size','字号 mm',2,40],['angle','旋转 °',-180,180],['opacity','不透明度',0,100]]){
   const line=node('label',label),r=node('input'),out=node('output',String(+l[key].toFixed(1)))
   Object.assign(r,{type:'range',id:'free-'+key,min,max,step:.1,value:l[key]})
   track(r,()=>{l[key]=+r.value;out.value=r.value;redraw()});line.append(r,out);(['x','y','opacity'].includes(key)?advanced:box).append(line)
  }
  if(l.id&&(mode!==2||l.frame)){
   const style=node('details');style.append(node('summary','图片形状与取景'))
   const shape=node('select')
   shape.id='layerShape';shape.setAttribute('aria-label','图片形状')
   for(const name of ['原图',...dies.map(d=>d[0])])shape.add(new Option(name))
   shape.selectedIndex=l.frame||0
   shape.onchange=()=>{
    checkpoint();l.frame=shape.selectedIndex
    if(l.frame)l.width=Math.min(l.width,h*.92*dies[l.frame-1][1]/dies[l.frame-1][2])
    refreshFree();el('#layerShape').parentNode.open=true
   }
   style.append(shape)
   if(l.frame)for(const [key,label,min,max,val] of [['zoom','图内放大',100,300,100],['panX','左右',-100,100,0],['panY','上下',-100,100,0]]){
    const line=node('label',label),r=node('input'),out=node('output',String(l[key]??val))
    Object.assign(r,{type:'range',min,max,value:l[key]??val,id:'crop-'+key})
    track(r,()=>{l[key]=+r.value;out.value=r.value;redraw()})
    line.append(r,out);style.append(line)
   }
   box.append(style)
  }
  box.append(advanced)
 }
 redraw()
}
async function run(fn){
 if(busy)return
 busy=true;ui.querySelector('.freeLayout').inert=true;el('#modes').inert=true;ui.querySelector('.deliver').inert=true;info('正在处理…')
 try{await fn();if(el('#freeInfo').textContent==='正在处理…')info('')}
 catch(e){console.warn(e);info(e.message||'加载失败，请重试')}
 finally{ui.querySelector('.freeLayout').inert=false;el('#modes').inert=false;ui.querySelector('.deliver').inert=false;busy=false}
}
function changeFace(font){run(async()=>{await useFace(font);checkpoint();chosen().font=font;refreshFree()})}
el('#addText').onclick=()=>run(async()=>{
 await useFace('LongCang')
 checkpoint()
 if(filters[mode]==='image')filters[mode]='all'
 const [w,h]=dims(),overImage=current().some(l=>l.id&&visibleLayer(l))
 current().push({...layerBase(),text:'',color:overImage?'#fff4d9':'#183e36',size:Math.round(w*.09),font:'LongCang',shadow:overImage,y:overImage?h*.72:h/2})
 focus[mode]=current().length-1;refreshFree()
 setTimeout(()=>el('#freeFields textarea')?.focus(),0)
})
ui.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{switchProduct(+b.dataset.mode)})
ui.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{
 const f=b.dataset.filter
 if(filters[mode]===f)return
 filters[mode]=f
 if(!chosen()||!visibleLayer(chosen()))focus[mode]=visibleIndices().at(-1)??-1
 refreshFree();info('')
})
function move(from,to){
 if(from<0||to<0||from===to||to>=current().length)return
 checkpoint()
 current().splice(to,0,...current().splice(from,1))
 focus[mode]=to;refreshFree()
}
function moveSelected(where){
 const ids=visibleIndices(),idx=ids.indexOf(focus[mode])
 if(idx<0)return
 move(focus[mode],ids[where==='top'?ids.length-1:where==='bottom'?0:idx+where]??-1)
}
function renderLayers(){
 const root=el('#layerList'),indices=visibleIndices(),idx=indices.indexOf(focus[mode])
 el('#upLayer').disabled=el('#forward').disabled=idx===indices.length-1
 el('#bottom').disabled=el('#backward').disabled=idx<=0
 const old=root.scrollTop
 root.replaceChildren(...indices.reverse().map(n=>{
  const l=current()[n],wrap=node('div','','layerRow'),handle=node('span','⠿','grip')
  wrap.dataset.index=n
  handle.title='拖动调整层级'
  const title=l.id?l.name:l.text.trim()||'空白文字'
  const b=btn((l.id?'图片':'文字')+' · '+title,()=>{focus[mode]=n;refreshFree()},n===focus[mode])
  handle.onpointerdown=e=>{
   if(e.button!==0||drag||sorting)return
   e.preventDefault();handle.setPointerCapture(e.pointerId)
   sorting={from:n,to:n,id:e.pointerId}
   wrap.classList.add('moving')
  }
  handle.onpointermove=e=>{
   if(sorting?.id!==e.pointerId)return
   const r=root.getBoundingClientRect()
   if(e.clientY<r.top+15)root.scrollTop-=9
   if(e.clientY>r.bottom-15)root.scrollTop+=9
   let best=Infinity,target
   for(const row of root.children){
    row.classList.remove('above','below')
    const rect=row.getBoundingClientRect(),distance=Math.abs(e.clientY-rect.top-rect.height/2)
    if(distance<best){best=distance;target=row}
   }
   sorting.to=Number(target.dataset.index)
   if(sorting.to!==n)target.classList.add(sorting.to>n?'above':'below')
  }
  handle.onpointerup=e=>{
   if(sorting?.id!==e.pointerId)return
   const {from,to}=sorting;sorting=null
   if(from!==to)move(from,to);else renderLayers()
  }
  handle.onlostpointercapture=handle.onpointercancel=e=>{if(sorting?.id===e.pointerId){sorting=null;renderLayers()}}
  wrap.append(handle,b);return wrap
 }))
 root.scrollTop=old
}
el('#upLayer').onclick=()=>moveSelected('top')
el('#bottom').onclick=()=>moveSelected('bottom')
el('#forward').onclick=()=>moveSelected(1)
el('#backward').onclick=()=>moveSelected(-1)
el('#delLayer').onclick=()=>{
 if(!chosen())return
 checkpoint()
 const n=focus[mode]
 current().splice(n,1)
 const ids=visibleIndices()
 focus[mode]=ids.find(k=>k>=n)??ids.at(-1)??-1
 refreshFree();info('已删除图层，可撤销。')
}
el('#copyLayer').onclick=()=>{
 if(!chosen())return
 checkpoint()
 const n=focus[mode]+1,l=chosen()
 current().splice(n,0,{...l,x:Math.min(dims()[0],l.x+2),y:Math.min(dims()[1],l.y+2)})
 focus[mode]=n;refreshFree()
}
el('#emptyBoard').onclick=()=>{
 if(!confirm('清空当前产品的全部图层（包括隐藏层）？素材库和其他产品不受影响。'))return
 checkpoint();boards[mode]=[];focus[mode]=-1;refreshFree()
}
el('#arrange').onchange=e=>{
 const style=e.target.value
 e.target.value=''
 const photos=current().filter(l=>l.id&&visibleLayer(l))
 if(!style||!photos.length)return
 checkpoint()
 const [w,h]=dims(),n=photos.length
 const cols=style==='row'?n:Math.ceil(Math.sqrt(n)),rows=Math.ceil(n/cols)
 photos.forEach((l,i)=>{
  const row=Math.floor(i/cols),col=i%cols
  const count=Math.min(cols,n-row*cols),cw=.92*w/cols,ch=.92*h/rows
  const [a,b]=bounds(l),loose=style==='scatter'
  l.width=Math.min(cw,ch*a/b)*(loose?.86:.96)
  l.x=w/2+(col-(count-1)/2)*cw
  l.y=h/2+(row-(rows-1)/2+(loose&&n>1?(i%2?.06:-.06):0))*ch
  l.angle=loose?(i%2?7:-7):0
 })
 refreshFree()
}
el('#undoFree').onclick=()=>restore(false)
el('#redoFree').onclick=()=>restore(true)
ui.addEventListener('keydown',e=>{
 if(view!=="edit"||busy||drag||sorting||e.target.matches('textarea,input,select,[contenteditable]'))return
 if((e.metaKey||e.ctrlKey)&&['z','y'].includes(e.key.toLowerCase())){
  e.preventDefault();restore(e.shiftKey||e.key.toLowerCase()==='y')
 }else if(e.key==='Delete'&&chosen()){e.preventDefault();el('#delLayer').click()}
})
const probe=document.createElement('canvas')
probe.width=probe.height=1
const cg=probe.getContext('2d',{willReadFrequently:true})
function bounds(l){
 if(l.id){
  const frame=dies[l.frame-1]
  return [l.width,l.width*(frame?frame[2]/frame[1]:l.ratio)]
 }
 cg.font=(l.size*10)+'px '+l.font+',KaiTi,serif'
 const lines=l.text.split('\n')
 return [Math.max(l.size,...lines.map(t=>cg.measureText(t).width/10)),l.size*1.2*lines.length]
}
function cropBox(l){
 const [w,h]=bounds(l)
 const width=l.frame?Math.max(w,h/l.ratio)*(l.zoom||100)/100:w,height=width*l.ratio
 return [width,height,-width/2+(width-w)*(l.panX||0)/200,-height/2+(height-h)*(l.panY||0)/200]
}
function outline(){
 const l=chosen(),[w,h]=dims(),[a,b]=bounds(l),g=pad.getContext('2d')
 g.save()
 g.scale(pad.width/w,pad.height/h);g.translate(l.x,l.y);g.rotate(l.angle*Math.PI/180)
 const px=w/pad.width
 g.lineWidth=2.5*px;g.strokeStyle='#fff';g.strokeRect(-a/2,-b/2,a,b)
 g.setLineDash([10*px,7*px]);g.strokeStyle='#176a54';g.strokeRect(-a/2,-b/2,a,b)
 g.restore()
}
function hit(x,y){
 if(mode===2&&!cg.isPointInPath(new Path2D(dies[die][3]),x,y))return -1
 for(const n of visibleIndices().reverse()){
  const l=current()[n]
  if(!l.opacity)continue
  const t=-l.angle*Math.PI/180,[a,b]=bounds(l)
  const u=(x-l.x)*Math.cos(t)-(y-l.y)*Math.sin(t)+a/2
  const v=(x-l.x)*Math.sin(t)+(y-l.y)*Math.cos(t)+b/2
  if(u<0||u>=a||v<0||v>=b)continue
  if(l.id){
   const im=sources.get(l.id)
   if(!im)continue
   if(l.frame){
    const [,fw,fh,path]=dies[l.frame-1]
    if(!cg.isPointInPath(new Path2D(path),u/a*fw,v/b*fh))continue
   }
   const [iw,ih,ox,oy]=cropBox(l)
   cg.clearRect(0,0,1,1)
   cg.drawImage(im,Math.floor((u-a/2-ox)/iw*im.width),Math.floor((v-b/2-oy)/ih*im.height),1,1,0,0,1,1)
   if(cg.getImageData(0,0,1,1).data[3]<10)continue
  }else if(!l.text.trim())continue
  return n
 }
 return -1
}
pad.onclick=e=>{
 if(view==='edit'&&!busy&&!visibleIndices().length&&filters[mode]!=='text')el('#localFiles').click()
}
pad.onpointerdown=e=>{
 if(view!=="edit"||busy||drag||sorting||e.button!==0)return
 const r=pad.getBoundingClientRect(),[w,h]=dims()
 focus[mode]=hit((e.clientX-r.left)*w/r.width,(e.clientY-r.top)*h/r.height)
 pad.focus({preventScroll:true});refreshFree()
 if(!chosen())return
 drag={id:e.pointerId,x:e.clientX,y:e.clientY,l:chosen(),sx:chosen().x,sy:chosen().y,w:r.width,h:r.height}
 pad.setPointerCapture(e.pointerId)
}
pad.onpointermove=e=>{
 if(drag?.id!==e.pointerId)return
 const [w,h]=dims(),d=drag
 if(!d.moved){
  if(Math.hypot(e.clientX-d.x,e.clientY-d.y)<3)return
  checkpoint();d.moved=true
 }
 d.l.x=Math.max(0,Math.min(w,d.sx+(e.clientX-d.x)*w/d.w))
 d.l.y=Math.max(0,Math.min(h,d.sy+(e.clientY-d.y)*h/d.h))
 for(const key of ['x','y']){const r=el('#free-'+key);r.value=d.l[key];r.nextElementSibling.value=r.value}
 redraw()
}
pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=e=>{if(drag?.id===e.pointerId)drag=null}

function recipe(){
 const [width,height,bleed]=dims()
 return {width,height,bleed,unit:'mm',shape:mode===0?'明信片':mode===1?'帆布袋':dies[die][0],filter:filters[mode],layers:current().filter(printable).map(l=>({...l,source:assets.get(l.id)?.origin}))}
}
async function ensureImages(){
 if(!current().some(printable))throw Error('请先添加图片或文字')
 await Promise.all(current().filter(printable).map(l=>l.id?fetchImage(assets.get(l.id)):useFace(l.font)))
}
async function storeArt(add){
 await ensureImages()
 const title=recipe().shape+' · '+(current().filter(printable).find(l=>l.text)?.text||current().find(printable)?.name||'组合').slice(0,14)
 const a={id:crypto.randomUUID(),title,group:'我的素材',blob:await asPNG(paint(16)),origin:recipe()}
 await storage(a);register(a);el('#assetQuery').value='';library();el('#shelf').scrollTop=0
 if(add){mode=1;await insert(a)}
 info(add?'已加入帆布袋，可拖动并调整大小。':'已存入本浏览器的素材库。')
}
el('#keep').onclick=()=>run(()=>storeArt(false))
el('#toBag').onclick=()=>run(()=>storeArt(true))
el('#localFiles').onchange=e=>{
 const files=[...e.target.files];e.target.value=''
 run(()=>addFiles(files,null))

}
el('#assetQuery').oninput=library
async function openFree(cardIndex){
 if(!ui.open)ui.showModal()
 view='edit'
 el('#assetQuery').value=''
 await run(async()=>{
  collect(job,'当前作品')
  samples.forEach(j=>collect(j,j.input))
  if(!loaded){
   try{for(const a of await storage())register(a)}catch{info('本浏览器无法持久保存素材')}
   try{
    const state=JSON.parse(localStorage.getItem('walk-free-v1'))
    if(state){mode=state.mode;die=state.die;Object.assign(boards,state.boards);Object.assign(focus,state.focus);Object.assign(filters,state.filters)}
   }catch{}
   loaded=true
  }
  library();refreshFree()
  const ids=readList().filter(t=>!expired(t)&&!sampleByID(t.id)&&t.id!==job?.id)
  for(let n=0;n<ids.length;n+=8){
   await Promise.all(ids.slice(n,n+8).map(async t=>{
    try{const r=await fetch('api/runs/'+t.id+'/data.json');if(r.ok)collect(await r.json(),'历史 · '+t.title+' '+t.id.slice(0,5))}catch{}
   }))
  }
  library()
  await Promise.allSettled(Object.values(boards).flat().map(l=>l.id?fetchImage(assets.get(l.id)):useFace(l.font)))
  if(Number.isInteger(cardIndex)&&job){
   const a=assets.get(job.id+'-'+cardIndex)
   if(a){
    const k=current().findIndex(l=>l.id===a.id&&printable(l))
    if(k<0)await insert(a)
    else focus[mode]=k
   }
  }
  refreshFree()
 })
}

function switchProduct(next){
 if(mode!==next&&!boards[next].length&&current().some(printable)){
  const from=current().filter(printable),[oldW,oldH]=dims()
  mode=next;checkpoint()
  const [w,h]=dims(),ratio=Math.min(w/oldW,h/oldH)
  boards[mode]=from.map(l=>({...l,x:w/2+(l.x-oldW/2)*ratio,y:h/2+(l.y-oldH/2)*ratio,
   ...(l.id?{width:from.length===1&&mode!==1&&!l.frame?Math.max(w,h/l.ratio):l.width*ratio}:{size:Math.max(2,Math.min(40,l.size*ratio))})}))
  filters[mode]='all';focus[mode]=from.length-1
  info('已沿用当前设计，可单独调整。')
 }else info('')
 mode=next;view='edit';refreshFree()
}
function viewControls(){
 const editing=view==='edit'
 el('#parts').hidden=!editing
 el('#sceneFields').hidden=view!=='scene'
 el('#postFields').hidden=view!=='back'
 el('#backView').hidden=mode!==0
 el('#designView').textContent=mode===0?'正面':'编辑'
 el('#exportPDF').textContent=['双面 PDF','下载 PDF',die===3?'成品 PDF':'异形 PDF'][mode]
 el('#freeZip').textContent=mode===2?'生产包 ZIP（含刀线）':'下载生产包 ZIP'
 el('#fabricLine').hidden=mode!==1
 el('#exportPhoto').hidden=view!=='scene'
 for(const [key,id] of [['edit','designView'],['back','backView'],['scene','sceneView']])el('#'+id).setAttribute('aria-pressed',String(view===key))
 el('#workpad').classList.toggle('scene',view==='scene')
 ui.querySelector('.toolsA').style.visibility=editing?'visible':'hidden'
 el('#hint').hidden=true
}
function present(canvas){
 pad.width=canvas.width;pad.height=canvas.height
 pad.getContext('2d').drawImage(canvas,0,0)
}
const postage=()=>({recipient:el('#oneRecipient').value,postcode:el('#oneCode').value,address:el('#oneAddress').value})
function postIssue(){
 const problem=mailProblem(postage())
 return problem?.[1]||(wrap(el('#oneWords').value).length>5?'寄语最多五行，每行十五字。':'')
}
function postReverse(press){
 const page=document.createElement('canvas'),b=press?3:0,W=148+2*b,H=100+2*b
 page.width=Math.ceil(W*(press?12.8:7));page.height=Math.ceil(H*(press?12.8:7))
 const g=page.getContext('2d')
 g.scale(page.width/W,page.height/H);g.translate(b,b)
 const label=(s,x,y,size,max,color,align='left',f=0)=>{
  g.save();g.scale(.1,.1);g.textAlign=align;g.fillStyle=color
  g.font=f===1?'bold '+size*10+'px Arial':size*10+'px '+el('#oneFont').value+', KaiTi,serif'
  g.fillText(s,x*10,y*10,max*10);g.restore()
 }
 const title=current().find(l=>printable(l)&&l.text)?.text.split('\n')[0]||''
 drawReverse(g,0,paint(7),label,b,{title:Array.from(title).slice(0,8).join(''),words:el('#oneWords').value,mail:postage()})
 return page
}
function sceneImage(){return sceneCanvas(0,mode,false,paint(mode===1?7:14),die)}
async function showScene(token){
 try{
  const canvas=await sceneImage()
  if(token===viewToken)present(canvas)
 }catch{if(token===viewToken){view='edit';refreshFree();info('暂时无法加载场景，请重试。')}}
}
function changeView(next){
 view=next;info('');refreshFree()
 if(view==='back')useFace(el('#oneFont').value).then(()=>{if(view==='back')redraw()}).catch(()=>info('字体加载失败，请重试。'))
}
el('#designView').onclick=()=>changeView('edit')
el('#sceneView').onclick=()=>changeView('scene')
el('#backView').onclick=()=>changeView('back')
el('#postFields').oninput=()=>redraw()
el('#oneFont').onchange=()=>changeView('back')
el('#clearPost').onclick=()=>{for(const id of ['oneRecipient','oneCode','oneAddress'])el('#'+id).value='';redraw()}
el('#sceneFields').oninput=()=>{
 surface=el('#oneBg').value;surfaceColor=el('#oneColor').value;fabric=el('#oneCloth').value
 el('#oneColor').hidden=surface!=='plain';redraw()
}
const boardArea=el('#workpad')
function dropPosition(x,y){
 const r=pad.getBoundingClientRect(),[w,h]=dims()
 return view!=='edit'?null:{x:Math.max(0,Math.min(w,(x-r.left)*w/r.width)),y:Math.max(0,Math.min(h,(y-r.top)*h/r.height))}
}
function draggableAsset(b,a){
 b.draggable=true;b.querySelector('img').draggable=false
 b.ondragstart=e=>{e.dataTransfer.setData('application/x-walk',a.id);e.dataTransfer.effectAllowed='copy'}
 b.ondragend=()=>boardArea.classList.remove('drop')
 let touch
 function cancel(){
  if(!touch)return
  clearTimeout(touch.timer);touch.icon?.remove();touch=null;boardArea.classList.remove('drop')
 }
 b.addEventListener('touchstart',e=>{
  cancel()
  const t=e.touches[0]
  touch={x:t.clientX,y:t.clientY}
  touch.timer=setTimeout(()=>{
   touch.icon=b.querySelector('img').cloneNode()
   touch.icon.className='floatingPic'
   Object.assign(touch.icon.style,{left:touch.x+'px',top:touch.y+'px'})
   ui.append(touch.icon)
  },240)
 },{passive:true})
 b.oncontextmenu=e=>{if(touch)e.preventDefault()}
 b.addEventListener('touchmove',e=>{
  if(!touch)return
  const t=e.touches[0]
  if(!touch.icon){
   if(Math.hypot(t.clientX-touch.x,t.clientY-touch.y)>8)cancel()
   return
  }
  e.preventDefault()
  Object.assign(touch.icon.style,{left:t.clientX+'px',top:t.clientY+'px'})
  boardArea.classList.toggle('drop',boardArea.contains(document.elementFromPoint(t.clientX,t.clientY)))
 },{passive:false})
 b.ontouchend=e=>{
  if(touch?.icon){
   e.preventDefault()
   const t=e.changedTouches[0]
   if(boardArea.contains(document.elementFromPoint(t.clientX,t.clientY)))run(()=>insert(a,dropPosition(t.clientX,t.clientY)))
  }
  cancel()
 }
 b.ontouchcancel=cancel
}
boardArea.ondragover=e=>{e.preventDefault();e.dataTransfer.dropEffect='copy';boardArea.classList.add('drop')}
boardArea.ondragleave=e=>{if(!boardArea.contains(e.relatedTarget))boardArea.classList.remove('drop')}
async function addFiles(files,point){
 for(const f of files){
  if(!['image/jpeg','image/webp','image/png'].includes(f.type))throw Error('请选择 PNG、JPEG 或 WebP')
  const a={id:crypto.randomUUID(),title:f.name,group:'我的素材',blob:f,origin:{file:f.name}}
  register(a)
  try{await fetchImage(a);await storage(a)}catch(e){assets.delete(a.id);URL.revokeObjectURL(a.src);throw e}
  if(point!==undefined)await insert(a,point)
 }
 el('#assetQuery').value='';library();el('#shelf').scrollTop=0
}
boardArea.ondrop=e=>{
 e.preventDefault();boardArea.classList.remove('drop')
 const a=assets.get(e.dataTransfer.getData('application/x-walk')),point=dropPosition(e.clientX,e.clientY),files=[...e.dataTransfer.files]
 run(()=>a?insert(a,point):addFiles(files,point))
}
async function deliver(kind){
 el('#moreExports').open=false
 await ensureImages()
 const [w,h,b]=dims(),name=recipe().shape
 if(kind==='scene')return save(await asPNG(await sceneImage()),name+'-效果图.png')
 if(mode===0){
  const error=postIssue()
  if(error){changeView('back');info(error);el('#postAlert').scrollIntoView({block:'nearest'});return}
  await useFace(el('#oneFont').value)
 }
 if(mode===2&&kind==='pdf')return save(await finishedMagnet(0,die,paint(16)),name+'-成品.pdf')
 const press=paint(12.8,true),back=mode===0?postReverse(true):null
 const config={canvas:press,back,w,h,b,transparent:filters[mode]==='text'&&mode===2}
 if(kind==='pdf')return save(await printPDF(0,mode,config),name+'-印刷.pdf')
 const files=[['成品.png',await asPNG(paint(16))],['含出血.png',await asPNG(press)],['排版和来源.json',new Blob([JSON.stringify(recipe(),null,2)])]]
 if(back)files.push(['背面.png',await asPNG(back)])
 files.push(['印刷.pdf',await printPDF(0,mode,config)])
 if(mode===2)files.push(['成品.pdf',await finishedMagnet(0,die,paint(16))],['刀线.svg',knife(0,die)])
 files.push(['效果图.png',await asPNG(await sceneImage())])
 save(await zip(files),name+'-生产包.zip')
}
el('#freeZip').onclick=()=>run(()=>deliver('zip'))
el('#exportPDF').onclick=()=>run(()=>deliver('pdf'))
el('#exportScene').onclick=el('#exportPhoto').onclick=()=>run(()=>deliver('scene'))
ui.addEventListener('click',e=>{if(!e.target.closest('#moreExports summary'))el('#moreExports').open=false},true)
ui.addEventListener('cancel',e=>{if(busy)e.preventDefault()})
function returnHome(){
 if(['#free','#customize'].includes(location.hash)){
  history.replaceState(null,'',location.pathname+(isHistory?'#history':job?'#'+job.id:''));el('#showcase').hidden=!!job||isHistory
 }
}
ui.onclose=returnHome
el('#leaveFree').onclick=()=>{if(!busy){returnHome();ui.close()}}
el('#openFree').onclick=()=>openFree()
window.openDesign=i=>openFree(i)
function openLink(){
 if(!ui.open&&['#free','#customize'].includes(location.hash))openFree()
}
window.addEventListener('hashchange',openLink)
openLink()
})()

