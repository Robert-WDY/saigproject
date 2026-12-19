const el=s=>document.querySelector(s)
let mode='restore'
const pics=[],messages=['','','']
let job,reverse=false,selected=0,product=0,exporting=false,timer,last='',pollTimer
const node=(type,t,cls)=>{const e=document.createElement(type);e.textContent=t||'';if(cls)e.className=cls;return e}
function notice(msg){el('#feedback').textContent=msg;clearTimeout(timer);if(msg)timer=setTimeout(()=>notice(''),5200)}
// All ornamentation is drawn in trim millimetres, both on screen and in the press file.
// Font assets ship with the site. Names and addresses never enter a font request.
const typeChoices=['LongCang','LongCang','LongCang'],typeLoads=new Map(),typeReady=new Set()
function typeface(i){return typeChoices[i]}
function useFace(name){
 if(typeLoads.has(name))return typeLoads.get(name)
 const face=new FontFace(name,'url("'+name+'.woff2") format("woff2")')
 const promise=face.load().then(loaded=>{
  document.fonts.add(loaded)
  typeReady.add(name)
  document.querySelectorAll('#grid .media').forEach((btn,i)=>{
   if(typeface(i)===name&&job?.cards[i]?.status==='done'&&pics[i])btn.replaceChildren(draw(i,0))
  })
  if(job&&!el('#edit').hidden&&product===1)updateArt(selected,1,false)
  if(job&&!el('#edit').hidden&&product===0&&typeface(selected)===name){
   el('#typeStatus').textContent=''
   updateArt(selected,0,reverse)
  }
 }).catch(err=>{
  typeLoads.delete(name)
  if(typeface(selected)===name)el('#typeStatus').textContent='字体暂未加载，点击字体可重试。'
  throw err
 })
 typeLoads.set(name,promise)
 return promise
}
function prepareFaces(targets){
 return Promise.all([...new Set(targets.map(typeface))].map(useFace))
}
function syncType(i,j){
 el('#lettering').hidden=j!==0
 if(j!==0)return
 for(const btn of document.querySelectorAll('#lettering button'))btn.setAttribute('aria-pressed',String(btn.value===typeface(i)))
 el('#typeStatus').textContent=typeReady.has(typeface(i))?'':'正在加载字体…'
 useFace(typeface(i)).catch(()=>{})
}
document.querySelectorAll('#lettering button').forEach(btn=>{
 btn.onclick=()=>{
  if(pending||exporting)return
  typeChoices[selected]=btn.value
  syncType(selected,0)
  if(typeReady.has(btn.value)){
   document.querySelectorAll('#grid .media')[selected]?.replaceChildren(draw(selected,0))
   updateArt(selected,0,reverse)
  }
 }
})

const bagState=[null,null,null],layoutNames=['单图','双联','三拼','错落']
const layer=(card,x=120,y=80,w=120,angle=0)=>({card,x,y,w,angle,shape:0,z:115,u:50,v:50})
function readyCards(){return job.cards.map((c,i)=>c.status==='done'&&pics[i]?i:-1).filter(i=>i>=0)}
function preset(i,k){
 const ids=[i,...readyCards().filter(n=>n!==i)],a=ids[1]??i,b=ids[2]??i
 return {mode:k,focus:0,list:[
 [layer(i,120,80,240)],
 [layer(i,61,80,112),layer(a,179,80,112)],
 [layer(i,80,80,149),layer(a,197,50,76),layer(b,197,110,76)],
 [layer(i,84,58,132,-8),layer(a,157,102,130,9)]
 ][k]}
}
function bagOf(i){return bagState[i]??=preset(i,0)}
function buttonFor(t,action,on){
 const btn=node('button',t)
 if(on!==undefined)btn.setAttribute('aria-pressed',String(on))
 btn.onclick=()=>{if(!exporting&&!pending)action()}
 return btn
}
function thumbnails(container,add){
 container.replaceChildren()
 for(const i of readyCards()){
  const card=job.cards[i],btn=buttonFor((add?'＋ ':'')+card.title,()=>{
   if(!add){selected=i;el('#edit').hidden=false;preview(0);el('#edit').scrollIntoView();return}
   const s=bagOf(selected)
   if(s.list.length>=8)return notice('每只袋最多放 8 张图')
   s.list.push(layer(i,120,80,105));s.focus=s.list.length-1;s.mode=-1;preview(1)
  })
  const img=new Image();img.src=card.preview||card.image;img.alt=card.title
  btn.prepend(img);container.append(btn)
 }
}
function renderBag(i,j){
 el('#bagEditor').hidden=j!==1
 el('#production').hidden=j===0
 if(j!==1)return
 const s=bagOf(i),l=s.list[s.focus]
 function choose(n){bagState[i]=preset(i,n);preview(1)}
 el('#resetBag').onclick=()=>choose(0)
 el('#layouts').replaceChildren(...layoutNames.map((name,n)=>buttonFor(name,()=>choose(n),s.mode===n)))
 thumbnails(el('#addCards'),true)
 el('#layers').replaceChildren(...s.list.map((x,n)=>buttonFor((n+1)+' · '+job.cards[x.card].title,()=>{s.focus=n;preview(1)},n===s.focus)))
 el('#cuts').replaceChildren(...['横版','票根','拱窗','花窗','方形'].map((name,n)=>buttonFor(name,()=>{
  l.shape=n;if(n>=2&&l.w>150)l.w=145;preview(1)
 },n===l.shape)))
 el('#drop').disabled=s.list.length===1
 el('#drop').onclick=()=>{if(s.list.length>1){s.list.splice(s.focus,1);s.focus=0;s.mode=-1;preview(1)}}
 el('#raise').onclick=()=>{s.list.push(...s.list.splice(s.focus,1));s.focus=s.list.length-1;preview(1)}
 const fields=[['w','图案宽度',32,240,'mm'],['x','横向位置',0,240,'mm'],['y','纵向位置',0,160,'mm'],['angle','旋转',-45,45,'°'],['z','内部放大',100,250,'%'],['u','左右取景',0,100,'%'],['v','上下取景',0,100,'%']]
 const measure=()=>{
  const h=l.shape>=2?l.w:l.w*2/3
  const rad=Math.abs(l.angle)*Math.PI/180,dx=(l.w*Math.cos(rad)+h*Math.sin(rad))/2,dy=(h*Math.cos(rad)+l.w*Math.sin(rad))/2
  el('#actual').textContent='印花区 240 × 160 mm · 当前图案 '+l.w+' × '+Math.round(h)+' mm'+(l.x<dx||l.x+dx>240||l.y<dy||l.y+dy>160?' · 超出印花区的部分将裁掉':'')
 }
 el('#adjust').replaceChildren(...fields.map(([key,title,min,max,suffix])=>{
  const line=node('label',title),r=node('input'),out=node('output',l[key]+suffix)
  Object.assign(r,{type:'range',min,max,value:l[key],id:'layer-'+key})
  r.oninput=()=>{
   l[key]=+r.value;out.value=l[key]+suffix
   if(['u','v'].includes(key)&&l.z===100){l.z=115;el('#layer-z').value=115;el('#layer-z').nextElementSibling.value='115%'}
   measure();updateArt(i,1,false)
  }
  line.append(r,out);return line
 }))
 measure()
}
function bagCanvas(i,press=false){
 const canvas=document.createElement('canvas'),m=press?12.8:5,b=press?5:0
 canvas.width=Math.round((240+2*b)*m);canvas.height=Math.round((160+2*b)*m)
 const g=canvas.getContext('2d')
 g.scale(m,m);g.translate(b,b);g.imageSmoothingQuality='high'
 for(const l of bagOf(i).list){
  const im=pics[l.card],w=l.w,h=l.shape>=2?w:w*2/3
  g.save();g.translate(l.x,l.y);g.rotate(l.angle*Math.PI/180);g.translate(-w/2,-h/2)
  if(l.shape){
   const [,dw,dh,path]=dies[l.shape-1]
   g.scale(w/dw,h/dh);g.clip(new Path2D(path));g.scale(dw/w,dh/h)
  }else{g.beginPath();g.rect(0,0,w,h);g.clip()}
  const scale=Math.max(w/im.naturalWidth,h/im.naturalHeight)*l.z/100
  const W=im.naturalWidth*scale,H=im.naturalHeight*scale
  g.drawImage(im,(w-W)*l.u/100,(h-H)*l.v/100,W,H)
  if(titleInks[i]==='none'||titleInks[l.card]==='none'){g.restore();continue}
  const shade=g.createLinearGradient(0,h*.58,0,h)
  shade.addColorStop(0,'#14171a00');shade.addColorStop(1,titleInks[l.card]==='#203a35'?'#fff6daec':'#14171a99')
  g.fillStyle=shade;g.fillRect(0,0,w,h)
  const size=h*.09
  g.fillStyle=titleInks[l.card];g.textAlign='center';g.scale(.1,.1)
  g.font=(size*10)+'px '+typeface(l.card)+',KaiTi,serif'
  g.fillText(job.cards[l.card].title,w*5,h*(l.shape===3?7.6:8.6),w*(l.shape===3?5:7.4))
  g.restore()
 }
 if(press)extendEdges(g,5,250,170)
 return canvas
}
function dependencies(i,j){return j===1?[...new Set(bagOf(i).list.map(l=>l.card))]:[i]}
async function loadDesign(ids){
 await Promise.all([...ids.map(originalImage),prepareFaces(ids)])
}
function asPNG(c){return new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('PNG')),'image/png'))}
async function cutFiles(i,j){
 const prefix=id(i,j)
 if(j===2)return [['成品/'+prefix+'-'+dies[choices[i]][0]+'.pdf',await finishedMagnet(i,choices[i],draw(i,2))],['刀线/'+knifeName(i),knife(i)],['透明图/'+prefix+'-'+dies[choices[i]][0]+'.png',await asPNG(draw(i,2))]]
 return [['透明图/'+prefix+'-含出血.png',await asPNG(bagCanvas(i,true))],['排版/'+prefix+'.json',new Blob([JSON.stringify({mm:[240,160],bleed:5,layers:bagOf(i).list.map(l=>({...l,title:job.cards[l.card].title,source:job.cards[l.card].sha256}))},null,2)])]]
}
el('#production').onclick=async()=>{
 if(exporting||pending)return
 const i=selected,j=product
 exporting=true;refresh()
 try{
  await loadDesign(dependencies(i,j))
  const files=[[filename(i,j),await printPDF(i,j)],...await cutFiles(i,j)]
  files.push(['说明.txt',new Blob([j===2?'PDF 含 3 mm 出血。等大对齐 SVG 后切割，透明 PNG 为成品轮廓。':'印花区 240 × 160 mm，含出血 250 × 170 mm。透明 PNG 用于布料印花，空白处不印白墨。按实际尺寸输出。'])])
  save(await zip(files),id(i,j)+'-生产包.zip')
 }catch{notice('导出失败，请检查网络后重试')}finally{exporting=false;refresh()}
}


function drawReverse(c,i,im,label,bleed,custom){
 const paper='#fffaf0',coral='#ad5137',russet='#99523a',dark='#29413e',rule='#cfbfaa'
 const tau=Math.PI*2
 function stroke(d,col,width=.18){
  c.strokeStyle=col;c.lineWidth=bleed?width:Math.max(width,.25);c.stroke(new Path2D(d))
 }
 function spaced(text,x,y,sz,step,color,max,face=2){
  const chars=Array.from(text)
  step=Math.min(step,max/chars.length)
  chars.forEach((s,n)=>label(s,x+step*(n+.5),y,Math.min(sz,step),step,color,'center',face))
 }
 c.save()
 c.lineCap='round';c.lineJoin='round'
 c.fillStyle=paper;c.fillRect(-bleed,-bleed,148+2*bleed,100+2*bleed)
 // Landscape vignette with a perforated edge. This is a keepsake, separate from the postage area.
 c.save()
 c.translate(21,19);c.rotate(-.077)
 c.fillStyle='#fffdf5';c.fillRect(-13.8,-10,27.6,20)
 c.strokeStyle='#b7a379';c.lineWidth=.16;c.strokeRect(-13.8,-10,27.6,20)
 c.fillStyle=paper
 for(const k of [-1,1]){
  for(let n=0;n<17;n++){
   c.beginPath();c.arc((n-8)*1.6,k*10,.45,k===1?Math.PI:0,k===1?tau:Math.PI);c.stroke();c.fill()
   c.fillRect((n-8)*1.6-.39,k*10-.16,.78,.32)
  }
  for(let n=0;n<12;n++){
   c.beginPath();c.arc(k*13.8,(n-5.5)*1.6,.45,k===1?Math.PI*.5:-Math.PI*.5,k===1?Math.PI*1.5:Math.PI*.5);c.stroke();c.fill()
   c.fillRect(k*13.8-.16,(n-5.5)*1.6-.39,.32,.78)
  }
 }
 c.imageSmoothingQuality='high'
 c.save();c.beginPath();c.rect(-12,-8,24,16);c.clip()
 const iw=im.naturalWidth||im.width,ih=im.naturalHeight||im.height,scale=Math.max(24/iw,16/ih)
 const w=iw*scale,h=ih*scale
 c.drawImage(im,-w/2,-h/2,w,h)
 c.fillStyle='#b9783215';c.fillRect(-12,-8,24,16);c.restore()
 c.restore()
 // A three-line cancellation connects the scene to its title.
 const chars=Array.from(custom?custom.title:job.cards[i].title)
 const step=Math.min(5.8,26/chars.length)
 if(custom||titleInks[i]!=='none')spaced(chars.join(''),53.8-step*chars.length/2,17.8,5,step,dark,26)
 c.save();c.globalAlpha=.77
 for(let k=0;k<3;k++){
  c.save();c.translate(40.6,22.5+k*1.45)
  stroke('M1 0C5 -3 9 3 13 0S21 3 25 0',coral,.23)
  c.restore()
 }
 c.translate(34.1,25.6);c.rotate(-.21)
 c.strokeStyle='#a73f24'
 for(const r of [7.1,5.95]){
  c.beginPath();c.arc(0,0,r,0,tau);c.lineWidth=r>7?.42:.18;c.stroke()
 }
 stroke('M-4 -1L4 -2.5L.5 3.7L-.55 .6Z M-.55 .6L4 -2.5 M-.55 .6L-1.35 2.6L.05 2', '#a73f24',.38)
 c.restore()
 // Keep the reverse writable with five baselines and a fine interrupted centre rule.
 stroke('M74 9V46M74 54V91','#bfaa8c',.19)
 c.fillStyle='#b7794a'
 c.fill(new Path2D('M74 47.6Q74.25 49.75 75.7 50Q74.25 50.25 74 52.4Q73.75 50.25 72.3 50Q73.75 49.75 74 47.6'))
 for(let n=0;n<5;n++)stroke('M7 '+(45+10*n)+'h60','#d9cbb6',.16)
 wrap(custom?custom.words:messages[i]).slice(0,5).forEach((s,n)=>label(s,7,43+n*10,3.9,60,'#283e45','left',2))
 c.strokeStyle=coral;c.lineWidth=.24
 for(let n=0;n<6;n++)c.strokeRect(81+n*6.35,11.2,5.2,6.8)
 // Empty stamp reserve with a light botanical guide.
 c.save();c.translate(131.7,20)
 c.setLineDash([.5,.75]);c.strokeStyle='#af976d';c.lineWidth=.27;c.strokeRect(-9.3,-11.7,18.6,23.4)
 c.setLineDash([]);c.lineWidth=.12;c.strokeStyle='#cebe9e';c.strokeRect(-8.35,-10.75,16.7,21.5)
 stroke('M-2.55 5.25Q-1.5 1.8 2.65 -4.6','#c1b28e',.24)
 c.fillStyle='#c9b994'
 c.fill(new Path2D('M0 .15Q-1.6 -2 .65 -4.3Q1.25 -1.8 0 .15 M1.6 -2.4Q1.6 -5.1 4.6 -5.85Q4 -3.25 1.6 -2.4 M.1 .1Q2.25 -2.25 4.65 -1.35Q3.6 .8 .1 .1 M-1.45 2.75Q-4 .85 -3.25 -2.2Q-1.15 -.35 -1.45 2.75M-1.5 2.75Q1.25 .55 3.55 1.65Q1.85 3.6 -1.5 2.75'))
 c.restore()
 spaced('收件地址',80.8,38,3.25,3.65,russet,18,0)
 spaced('收件人',80.8,75.7,3.25,3.65,russet,18,0)
 for(const y of [50,62,85])stroke('M81 '+y+'h60',rule,.18)
 drawMail(i,label,custom?.mail)
 c.restore()
}

// All layouts are defined in millimetres. Trim, bleed, preview and cut paths share one coordinate system.
const items=[['明信片','PC',148,100,3,'双面白卡'],['帆布袋','BG',240,160,5,'帆布热转印'],['冰箱贴','MG',65,65,3,'覆膜软磁'],['图案','ART',150,100,0,'原画']]
const dies=[
 ['票根',78,52,'M4 0H74Q78 0 78 4V19Q78 21 76 21.6C71.5 23 71.5 29 76 30.4Q78 31 78 33V48Q78 52 74 52H4Q0 52 0 48V33Q0 31 2 30.4C6.5 29 6.5 23 2 21.6Q0 21 0 19V4Q0 0 4 0Z'],
 ['拱窗',65,65,'M0 32.5A32.5 32.5 0 0 1 65 32.5V60Q65 65 60 65H5Q0 65 0 60Z'],
 ['花窗',65,65,'M32.5 0C39 0 44 3 47 8Q48 10 50 10C56 10 59 14 59 19Q59 21 61 23C66.333333 28 66.333333 37 61 42Q59 44 59 46C59 51 56 55 50 55Q48 55 47 57C44 62 39 65 32.5 65C26 65 21 62 18 57Q17 55 15 55C9 55 6 51 6 46Q6 44 4 42C-1.333333 37 -1.333333 28 4 23Q6 21 6 19C6 14 9 10 15 10Q17 10 18 8C21 3 26 0 32.5 0Z'],
 ['方形',65,65,'M0 0H65V65H0Z']
]
const defaultDies=[0,1,2],choices=defaultDies.slice()
function centeredCrop(){return {x:50,y:50,zoom:100}}
const crops=defaultDies.map(centeredCrop)
function spec(i,j){
 if(j!==2)return items[j]
 const [name,w,h]=dies[choices[i]]
 return ['冰箱贴','MG',w,h,3,name+' · 覆膜软磁']
}
function placement(im,i,j){
 const [,,w,h]=spec(i,j),crop=j===2?crops[i]:centeredCrop()
 const scale=Math.max(w/im.naturalWidth,h/im.naturalHeight)*crop.zoom/100
 const dx=im.naturalWidth*scale,dy=im.naturalHeight*scale
 return {x:(w-dx)*crop.x/100,y:(h-dy)*crop.y/100,w:dx,h:dy,ppi:Math.floor(25.4/scale)}
}
function extendEdges(c,b,W,H){
 // Reflect edge strips into bleed. Keep the whole trim composition at its original scale.
 const {width:x,height:y}=c.canvas,l=Math.ceil(x*b/W),t=Math.ceil(y*b/H)
 c.save();c.resetTransform();c.imageSmoothingEnabled=false
 c.scale(-1,1)
 c.drawImage(c.canvas,l,t,l,y-2*t,-l,t,l,y-2*t)
 c.drawImage(c.canvas,x-l*2,t,l,y-2*t,-x,t,l,y-2*t)
 c.setTransform(1,0,0,-1,0,0)
 c.drawImage(c.canvas,0,t,x,t,0,-t,x,t)
 c.drawImage(c.canvas,0,y-t*2,x,t,0,-y,x,t)
 c.restore()
}
function draw(i,j,print=false,back=false){
 if(j===1)return bagCanvas(i,print)
 const [,,w,h,b]=spec(i,j),bleed=print?b:0,W=w+2*bleed,H=h+2*bleed
 const canvas=document.createElement('canvas'),m=print?12.8:(j===1?1500:1000)/w,im=pics[i]
 canvas.width=Math.ceil(W*m);canvas.height=Math.ceil(H*m)
 const c=canvas.getContext('2d'),ink='#273c39'
 c.scale(canvas.width/W,canvas.height/H)
 c.translate(bleed,bleed)
 function label(s,x,y,size,max,color=ink,align='left',f=0){
  c.save();c.scale(.1,.1);c.textAlign=align;c.fillStyle=color
  const hand=j===0&&f!==1
  c.font=hand?size*10+'px '+typeface(i)+', KaiTi, "Kaiti SC", serif':(f===2?'':'bold ')+size*10+'px '+['"Noto Serif SC",SimSun,serif','Arial,"Microsoft YaHei",sans-serif','KaiTi,serif'][f]
  c.fillText(s,10*x,10*y,10*max);c.restore()
 }
 if(back){
  drawReverse(c,i,im,label,bleed)
  return canvas
 }
 if(j===2&&!print)c.clip(new Path2D(dies[choices[i]][3]))
 const area=placement(im,i,j)
 c.imageSmoothingQuality='high'
 c.drawImage(im,area.x,area.y,area.w,area.h)
 if(bleed)extendEdges(c,bleed,W,H)
 if(j===3||titleInks[i]==='none')return canvas
 const magnet=j===2,flower=magnet&&choices[i]===2
 const y=h*(flower?.774:magnet?.857:.895),left=magnet?w/2:w*.066
 const light=titleInks[i]==='#203a35'
 const shade=c.createLinearGradient(0,h*(flower?.45:.60),0,h)
 shade.addColorStop(0,'rgba(18,17,21,0)')
 shade.addColorStop(.72,light?'rgba(255,245,215,.76)':magnet?'rgba(18,17,21,.44)':'rgba(18,17,21,.28)')
 shade.addColorStop(1,light?'rgba(255,245,215,.87)':'rgba(18,17,21,.53)')
 c.fillStyle=shade;c.fillRect(-bleed,-bleed,W,H)
 const chars=Array.from(job.cards[i].title),space=magnet?w*(flower?.52:.72):w*.74
 const size=Math.min(h*(magnet?.100:.087),space/(chars.length*1.2)),step=size*1.20
 c.shadowColor=light?'transparent':'rgba(18,11,4,.68)';c.shadowBlur=m*.55;c.shadowOffsetY=m*.25
 chars.forEach((ch,n)=>label(ch,left+(magnet?n-(chars.length-1)/2:n+.5)*step,y,size,size*1.15,titleInks[i],'center',2))
 return canvas
}
function knife(i,shapeIndex=choices[i]){
 const [name,w,h,d]=dies[shapeIndex],b=spec(i,2)[4],W=w+2*b,H=h+2*b
 return new Blob(['<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'mm" height="'+H+'mm" viewBox="0 0 '+W+' '+H+'"><title>'+name+' '+w+' × '+h+' mm</title><path id="CutContour" transform="translate('+b+' '+b+')" d="'+d+'" fill="none" stroke="#ff00ff" stroke-width="0.1"/></svg>'],{type:'image/svg+xml'})
}
function knifeName(i){return id(i,2)+'-'+dies[choices[i]][0]+'-刀线.svg'}

// Scene styling stays local. Neither the fabric nor the tabletop enters a print PDF.
const sceneAssets=new Map()
async function asset(name){
 if(!sceneAssets.has(name)){
  const image=new Image()
  image.src=name+'.webp'
  sceneAssets.set(name,image.decode().then(()=>image).catch(e=>{sceneAssets.delete(name);throw e}))
 }
 return sceneAssets.get(name)
}
let surface='stone',surfaceColor='#b6c6bc',fabric='#ffffff',viewSerial=0
const titleInks=['#fff6da','#fff6da','#fff6da']
const clothPath=new Path2D('M159 465L323 465C326 356 326 232 351 162C366 112 394 85 428 46C465 5 524 -2 566 3C650 7 691 45 728 154C751 223 758 353 765 465L940 465Q945 467 944 478L947 1335Q947 1343 938 1343L161 1344Q154 1344 154 1336L157 471Z M392 464C393 315 379 141 409 104C442 65 493 33 578 39C616 41 666 72 675 109C697 176 682 360 692 464Z')
function cloth(i,photo,customArt){
 const c=document.createElement('canvas')
 c.width=1122;c.height=1402
 const g=c.getContext('2d')
 g.clip(clothPath,'evenodd')
 g.drawImage(photo,0,0,1122,1402)
 if(fabric!=='#ffffff'){
  g.globalCompositeOperation='multiply';g.fillStyle=fabric;g.fillRect(0,0,c.width,c.height)
 }
 // Keep the woven texture under the inks, independent of the user's fabric colour.
 g.globalCompositeOperation='source-over'
 const pattern=customArt||bagCanvas(i)
 const layer=pattern.getContext('2d')
 layer.globalCompositeOperation='source-atop'
 layer.globalAlpha=.16
 layer.drawImage(photo,286,694,528,352,0,0,pattern.width,pattern.height)
 g.drawImage(pattern,286,694,528,352)
 return c
}
async function sceneCanvas(i,j,back,customArt,shapeIndex=choices[i]){
 const [base,photo]=await Promise.all([surface==='plain'?null:asset(surface),j===1?asset('tote'):null])
 const art=j===1?cloth(i,photo,customArt):customArt||draw(i,j,false,back)
 const c=document.createElement('canvas')
 const W=c.width=1500,H=c.height=j===0?1180:1500
 const g=c.getContext('2d')
 g.imageSmoothingQuality='high'
 if(base){
  const size=Math.max(W,H)
  g.drawImage(base,(W-size)/2,(H-size)/2,size,size)
 }else{
  g.fillStyle=surfaceColor;g.fillRect(0,0,W,H)
  const wash=g.createLinearGradient(0,0,W,H)
  wash.addColorStop(0,'#ffffff40');wash.addColorStop(.53,'#ffffff00');wash.addColorStop(1,'#18141020')
  g.fillStyle=wash;g.fillRect(0,0,W,H)
 }
 g.translate(W/2,H/2)
 g.rotate((j===1?-.037:j===2?-.092:-.055))
 const w=j===1?1060:j===2?1000:1200,h=w*art.height/art.width
 g.shadowColor='rgba(28,18,9,.34)';g.shadowBlur=j===0?25:36;g.shadowOffsetX=14;g.shadowOffsetY=30
 g.drawImage(art,-w/2,-h/2,w,h)
 g.shadowColor='transparent'
 if(j===2){
  const shape=new Path2D(dies[shapeIndex][3])
  g.save();g.translate(-w/2,-h/2);g.scale(w/dies[shapeIndex][1],h/dies[shapeIndex][2])
  g.translate(0,1.15);g.fillStyle='#38352f';g.fill(shape)
  g.translate(0,-.7);g.fillStyle='#817a6c';g.fill(shape)
  g.translate(0,-.45);g.fillStyle='#fff8e7';g.fill(shape);g.restore()
  g.drawImage(art,-w/2,-h/2,w,h)
  g.save();g.translate(-w/2,-h/2);g.scale(w/dies[shapeIndex][1],h/dies[shapeIndex][2]);g.clip(shape)
  const glaze=g.createLinearGradient(0,0,42,52)
  glaze.addColorStop(0,'#ffffff55');glaze.addColorStop(.46,'#ffffff00');glaze.addColorStop(1,'#ffffff11')
  g.fillStyle=glaze;g.fill(shape);g.strokeStyle='#ffffff66';g.lineWidth=.38;g.stroke(shape);g.restore()
 }
 return c
}
function updateArt(i,j,back){
 const art=el('#art'),seq=++viewSerial
 if(back){art.replaceChildren(draw(i,0,false,true));return}
 if(art.dataset.product!==String(j))art.replaceChildren(node('span','正在生成效果图…'))
 art.dataset.product=String(j)
 sceneCanvas(i,j,false).then(c=>{if(seq===viewSerial){
  art.replaceChildren(c)
  if(j===1)el('#mini').getContext('2d').drawImage(c,0,0,330,330)
 }})
 .catch(()=>{if(seq===viewSerial){art.replaceChildren(draw(i,j));notice('场景暂时未加载，当前显示印刷图。')}})
}
function syncStudio(i,j){

 el('#studio').hidden=reverse
 el('#fabricSet').hidden=j!==1
 el('#backgroundSet').hidden=surface!=='plain'
 el('#proof').hidden=reverse
 el('#transparent').hidden=j!==2
 for(const [selector,value] of [['#surfaces',surface],['#backgroundSet',surfaceColor],['#fabricSet',fabric],['#inks',titleInks[i]]]){
  el(selector).querySelectorAll('button').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.value===value)))
 }
 el('#backgroundPicker').value=surfaceColor
}
function controls(selector,entries,apply){
 for(const [value,label] of entries){
  const btn=node('button')
  btn.title=label;btn.setAttribute('aria-label',label);btn.value=value
  if(value.startsWith('#')){btn.className='spot';btn.style.backgroundColor=value}
  else btn.textContent=label
  btn.onclick=()=>{
   if(exporting||pending)return
   apply(value);syncStudio(selected,product);updateArt(selected,product,false)
   if(selector==='#inks')document.querySelectorAll('#grid .media')[selected]?.replaceChildren(draw(selected,0))
  }
  el(selector).append(btn)
 }
}
controls('#surfaces',[['stone','竹影石台'],['wood','暖木书桌'],['plain','纯色']],value=>surface=value)
controls('#backgroundSet',[['#f8edd8','奶油'],['#b6c6bc','青瓷'],['#3c515d','黛青'],['#ae6752','陶红'],['#e6c995','沙金']],value=>surfaceColor=value)
controls('#fabricSet',[['#ffffff','原色'],['#bbccbb','鼠尾草绿'],['#869fb5','雾蓝'],['#ce8871','砖红'],['#394450','藏青']],value=>fabric=value)
controls('#inks',[['#fff6da','象牙白'],['#ffce75','琥珀金'],['#b6faf0','浅青'],['#203a35','墨绿'],['none','无题字']],value=>titleInks[selected]=value)
el('#backgroundPicker').oninput=e=>{surfaceColor=e.target.value;syncStudio(selected,product);updateArt(selected,product,false)}
async function savePicture(c,name){
 const file=await new Promise(resolve=>c.toBlob(resolve,'image/png'))
 if(!file)throw Error()
 save(file,name+'.png')
}
async function downloadScene(transparent=false){
 if(exporting||pending)return
 const i=selected,j=product
 exporting=true;refresh()
 try{
  await loadDesign(dependencies(i,j))
  const view=transparent?draw(i,2):await sceneCanvas(i,j,false)
  const suffix=transparent?'透明图':'效果图'
  await savePicture(view,id(i,j)+'-'+(j===2?dies[choices[i]][0]:items[j][0])+suffix)
 }catch{notice('图片未能下载，请检查网络后重试。')}
 finally{exporting=false;refresh()}
}
el('#proof').onclick=()=>downloadScene()
el('#transparent').onclick=()=>downloadScene(true)


function wrap(v){return v.split('\n').flatMap(t=>t.match(/.{1,15}/gu)||[''])}
let pending=false, restoring=false, generation=0
function active(){return pending||restoring||job&&['queued','search','drawing'].includes(job.stage)}
function refresh(){
 el('form button').disabled=active()||exporting
 el('#bagEditor').inert=exporting||pending
 el('#production').disabled=exporting||pending
 el('#pack').disabled=exporting||job?.stage!=='done'
 document.querySelectorAll('#pdf,#knife,#studio button,#studio input,#lettering button,#transparent,#dieOptions button,#framing input,#centerCrop,#types button').forEach(e=>e.disabled=exporting||pending)
 el('#mail').querySelectorAll('input,textarea,button').forEach(e=>e.disabled=exporting||pending)
 el('input').disabled=!!active()||exporting;el('select').disabled=!!active()||exporting
 document.querySelectorAll('.actions button,#retry').forEach(x=>x.disabled=exporting||!!active()&&(x.matches('.redraw,#retry')||pending))
}
function preview(j=0,b=false){
 product=j;reverse=b;syncMail(j);syncType(selected,j)
 el('#art').className=['','bag','magnet'][j]
 renderBag(selected,j);syncControls(selected,j);updateArt(selected,j,b)
 el('#selected').textContent=job.cards[selected].title
 if(el('#words').value!==messages[selected])el('#words').value=messages[selected]
 const [name,,w,h,d,mat]=spec(selected,j)
 el('#measure').textContent=name+'　'+w+' × '+h+' mm　单边出血 '+d+' mm · '+mat
 const im=pics[selected],eff=im.dataset.preview?null:placement(im,selected,j).ppi
 el('#measure').textContent+=eff===null?' · 下载时使用高清原图。':' · 原图在当前版面约 '+eff+' ppi'+(eff<300?'，放大印花请先看布样。':'。')
 el('#pdf').textContent=['下载双面明信片 PDF','下载印花 PDF','下载印刷 PDF'][j]
 document.querySelectorAll('#types button').forEach((s,n)=>s.classList.toggle('active',n===(j?j+1:b?1:0)))
}
function link(card){const a=node('a',card.source+' ↗');a.href=card.url;a.target='_blank';a.rel='noopener noreferrer';return a}
function show(){
 document.body.classList.add('started')
 if(job.input)el('input').value=job.input
 el('#showcase').hidden=true;el('#progress').hidden=false
 el('form button').textContent=active()?'正在处理…':'查看或生成　→'
 const single=Number.isInteger(job.redraw),which='第 '+(job.redraw+1)+' 张'
 const n=job.cards.filter(t=>t.status==='done').length
 const steps=[job.searched?'done':job.stage==='error'?'failed':job.stage==='queued'?'queued':'drawing',...[0,1,2].map(i=>job.cards[i]?.status||'queued')]
 const value=single?(job.stage==='done'?100:job.stage==='drawing'?50:0):steps.filter(s=>s==='done').length*25
 el('#percent').textContent=value+'%'
 el('#meter').setAttribute('aria-valuenow',value)
 el('#meter').classList.toggle('working',active())
 el('#fill').style.width=value+'%'
 el('#steps').replaceChildren(...steps.map((s,i)=>node('span',(i?'插画 '+i:'联网取材')+' · '+({done:'完成',drawing:i?'绘制中':'查询中',queued:'等待',failed:'失败'})[s],s)))
 if(single){
  const target=job.cards[job.redraw]
  el('#steps').replaceChildren(...steps.map((s,i)=>node('span',i===0?'沿用取材':'插画 '+i+' · '+(i!==job.redraw+1?'保留':({queued:'等待',drawing:'重绘中',done:'已重绘',failed:'失败'})[target.status]),s)))
 }
 el('#status').textContent=({queued:'等待绘制 · 前面还有 '+(job.ahead||0)+' 单',search:'正在查询「'+job.input+'」的公开资料…',drawing:'正在按本次取材绘制插画　'+n+' / 3',error:'本次没有生成作品',done:job.example?'街景案例 · 已打开三幅作品':mode==='cached'?'已打开缓存 · 三张图可直接使用':mode==='restore'?'已打开保存的版本':'三幅新图已生成',partial:'已生成 '+n+' 张，其余图片未完成'})[job.stage]
 el('#detail').textContent=job.error||(job.hits?'检索返回 '+job.hits+' 个不同网址。点击下方来源可核对取材，点明信片可写寄语。':'未取得可追溯的搜索结果前，不会开始绘制。')
 if(job.example)el('#detail').textContent='浏览案例不消耗生图额度。可单独重绘一张，或整组重新取材绘制。'
 if(single){
  el('#status').textContent=({queued:which+'等待重绘 · 前面还有 '+(job.ahead||0)+' 单',drawing:'正在重绘'+which+'「'+job.cards[job.redraw].title+'」',done:which+'已重绘，另两张保持原样'})[job.stage]||which+'重绘未完成'
  el('#detail').textContent=job.error||(job.guided?'按修改意见重绘，沿用上一版取材。':'沿用上一版的取材与画风。')+'原版可从「查看上一版」打开。'
 }
 el('#detail').textContent+='　提交时间 '+new Date(job.start).toLocaleString()+'　·　任务 '+job.id.slice(0,8)
 el('#star').hidden=!!active()||job.stage!=='done';el('#retry').hidden=!!active()
 el('#retry').textContent='整组重新生成'
 el('#older').hidden=!job.previous
 if(job.previous){el('#older').href='#'+job.previous;el('#older').onclick=e=>{e.preventDefault();go(job.previous)}}
 if(!restoring&&job.input)remember(job)
 el('#results').hidden=!job.cards.length
 refresh()
 if(!job.cards.length)return
 prepareFaces([0,1,2]).catch(()=>{})
 el('#heading').textContent=job.place+' · 本次取材'
 const grid=el('#grid'),sources=el('#sources')
 grid.replaceChildren();sources.replaceChildren(node('p','检索完成时间　'+job.searched+'　/　'+job.queries.filter(Boolean).join(' · ')))
 job.cards.forEach((card,i)=>{
  const panel=node('article','','card'),media=node('button','','media'),body=node('div','','body')
  const open=()=>window.openDesign(i)
  if(card.status==='done'){
   media.append(draw(i,0));media.onclick=open;media.setAttribute('aria-label','文创定制 · '+card.title)
  }else{
   media.disabled=true;media.textContent=job.stage==='error'?'本次绘制未完成':card.status==='failed'?card.error:card.status==='queued'?'准备绘制':'正在生成新图…'
  }
  body.append(node('small','0'+(i+1)+'　/　'+(card.status==='done'?'AI 生成':'图案构思')),node('h3',card.title),node('p',card.feature),link(card))
  const canRedraw=!active()&&job.cards.every((t,k)=>k===i||t.status==='done')
  const redraw=node('button',card.status==='done'?'单独重绘':'重试这张','redraw')
  redraw.title='仅重绘第 '+(i+1)+' 张「'+card.title+'」，另存新版'
  redraw.onclick=()=>askRevision(i)
  if(single&&i===job.redraw){
   panel.classList.add('changed')
   body.querySelector('small').textContent+='　·　'+(card.status==='done'?'本版重绘':active()?'单独重绘':'重绘未完成')
  }
  if(card.status==='done'){
   const row=node('div','','actions'),edit=node('button','文创定制')
   edit.onclick=open;row.append(edit);if(canRedraw)row.append(redraw);body.append(row)
  }else if(canRedraw){
   const row=node('div','','actions');row.append(redraw);body.append(row)
  }
  panel.append(media,body);grid.append(panel)
  sources.append(node('h3',card.title),link(card),node('p',card.scene),node('p',card.sha256?'插画 SHA-256　'+card.sha256:'尚未取得图片'))
 })
 refresh()
}
function clock(){
 if(!job)return
 const time=Math.max(0,Math.floor(((active()?Date.now():Date.parse(job.end||job.start))-Date.parse(job.start))/1000))
 el('#elapsed').textContent=Math.floor(time/60)+' 分 '+time%60+' 秒'
}
setInterval(clock,1000)
const mailFields=['recipient','postcode','address']
const emptyMail=()=>({recipient:'',postcode:'',address:''})
const mailing=Array.from({length:3},emptyMail)
function hasNotes(){return messages.some(Boolean)||mailing.some(m=>Object.values(m).some(Boolean))}
function mailProblem(m){
 if(!Object.values(m).some(Boolean))return null
 if(m.postcode&&!/^[0-9]{6}$/.test(m.postcode))return ['postcode','邮编必须是 6 位数字，例如 010000。']
 if(!m.recipient.trim()||m.recipient.length>16||!/[一-龥\p{L}\p{N}]/u.test(m.recipient))return ['recipient','请填写收件人姓名，最多 16 字。']
 if(!m.postcode)return ['postcode','请填写 6 位数字邮编。']
 if(addressLines(m.address).length>2)return ['address','地址最多两行，每行 24 字。']
 if(!/[\p{L}\p{N}]/u.test(m.address)||m.address.length>48)return ['address','请填写收件地址，最多 48 字。']
 return null
}
function showMailError(problem){
 el('#mailError').textContent=problem?.[1]||''
 mailFields.forEach(k=>el('#'+k).setAttribute('aria-invalid',String(problem?.[0]===k)))
}
function syncMail(j){
 el('#mail').hidden=j!==0||!reverse
 for(const k of mailFields){
  const field=el('#'+k)
  if(field.value!==mailing[selected][k])field.value=mailing[selected][k]
 }
 showMailError(mailProblem(mailing[selected]))
}
function checkMail(targets){
 for(const i of targets){
  const problem=mailProblem(mailing[i])
  if(!problem)continue
  selected=i
  el('#edit').hidden=false
  preview(0,true)
  const field=el('#'+problem[0])
  field.focus({preventScroll:true})
  field.scrollIntoView({block:'center'})
  notice('第 '+(i+1)+' 张 · '+problem[1])
  return false
 }
 return true
}
function addressLines(value){
 return value.trim().split(/\r?\n/).flatMap(v=>Array.from(v.trim()).join('').match(/.{1,24}/gu)||[''])
}
function drawMail(i,label,override){
 const m=override||mailing[i]
 if(/^[0-9]{6}$/.test(m.postcode))Array.from(m.postcode).forEach((s,k)=>label(s,83.6+k*6.35,16.25,4.5,4.2,'#283e45','center',1))
 addressLines(m.address).slice(0,2).forEach((v,n)=>label(v,81,48+n*12,3.85,60,'#283e45','left',2))
 label(m.recipient.trim(),81,83,4.5,60,'#283e45','left',2)
}
mailFields.forEach(k=>{
 el('#'+k).oninput=e=>{
  notice('')
  mailing[selected][k]=e.target.value
  preview(0,true)
 }
})
el('#clearMail').onclick=()=>{
 notice('')
 mailing[selected]=emptyMail()
 preview(0,true)
}
let reviseIndex=null,previousHint=''
function askRevision(i){
 if(active()||exporting)return
 notice('')
 reviseIndex=i
 el('#revise').querySelector('p').textContent='只换这一张，另两张保留。结果另存为新版。'
 el('#reviseTitle').textContent='第 '+(i+1)+' 张 · '+job.cards[i].title
 el('#changes').value=job.redraw===i&&job.stage==='error'?previousHint:''
 el('#changes').oninput()
 el('#revise').showModal()
}
el('#changes').oninput=()=>el('#letterCount').textContent=el('#changes').value.length+' / 200'
el('#cancelRevision').onclick=()=>el('#revise').close()
el('#sendRevision').onclick=()=>{
 if(!el('#revise').open||reviseIndex===null)return
 const text=el('#changes').value.trim()
 el('#revise').close()
 submit(true,reviseIndex,text)
}


async function poll(token,run=generation){
 clearTimeout(pollTimer)
 try{
  const example=sampleByID(token)
  const r=example?{ok:true,json:async()=>example}:await fetch('api/runs/'+token+'/data.json')
  if(r.status===404){changeItem(token,t=>t.stage='expired');go('history');return}
  if(!r.ok)throw Error()
  const next=await r.json()
  if(next.id!==token||run!==generation)return
  const signature=JSON.stringify(next)
  if(last!==signature){
   await Promise.all(next.cards.map(async(card,i)=>{
    if(card.image&&pics[i]?.dataset?.key!==card.sha256){
     const im=new Image;im.src=card.preview||card.image;if(card.preview)im.dataset.preview='1';await im.decode();if(run!==generation)return;im.dataset.key=card.sha256;pics[i]=im
    }
   }))
   if(run!==generation)return
   restoring=false
   if(!job)el('select').selectedIndex=Math.max(0,['Layered','Elegant','Luminous'].findIndex(t=>next.style.startsWith(t)));job=next;show();clock();last=signature
  }
  if(active())pollTimer=setTimeout(()=>poll(token,run),2200)
 }catch(e){if(run!==generation)return;console.warn(e);notice('暂时无法读取云端任务，正在重连');pollTimer=setTimeout(()=>poll(token),4500)}
}
function clearPrevious(){
 el('#showcase').hidden=false;generation++;clearTimeout(pollTimer)
 bagState.fill(null);typeChoices.fill('LongCang');titleInks.fill('#fff6da');choices.splice(0,3,...defaultDies);crops.splice(0,3,...defaultDies.map(centeredCrop));job=null;last='';pics.length=0;messages.fill('')
 el('#words').value='';mailing.splice(0,3,emptyMail(),emptyMail(),emptyMail());syncMail(0);previousHint=''
 for(const selector of ['#art','#grid','#sources'])el(selector).replaceChildren()
 for(const selector of ['#edit','#results','#progress'])el(selector).hidden=true
 history.replaceState(null,'',location.pathname)
 el('form button').textContent='查看或生成　→'
}
for(const selector of ['input','select'])el(selector).addEventListener('input',()=>{
 if(!active()&&!exporting&&job){
  if(hasNotes()&&!confirm('更换地点或画风会清空本页寄语和收件信息，继续吗？')){
   el('input').value=job.input
   el('select').selectedIndex=Math.max(0,['Layered','Elegant','Luminous'].findIndex(t=>job.style.startsWith(t)))
   return
  }
  clearPrevious()
 }
})
async function submit(retry,redraw=null,hint=''){
 if(exporting||active())return
 const payload={place:el('input').value.trim(),style:el('select').selectedIndex,fresh:retry}

 if(retry&&job)payload.parent=job.id
 if(redraw!==null){
  if(!job)return
  if(hint)payload.feedback=hint
  payload.redraw=redraw
 }
 pending=true;refresh()
 try{
  const res=await fetch('api/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})
  const result=await res.json()
  if(!res.ok)throw Error(result.error)
  pending=false
  if(result.id!==job?.id){
   const saved=messages.slice(),addresses=mailing.slice(),oldDies=choices.slice(),oldCrop=crops.slice(),oldInks=titleInks.slice(),oldTypes=typeChoices.slice(),oldBags=bagState.slice()
   clearPrevious()
   if(redraw!==null){
    saved.forEach((v,i)=>messages[i]=v)
    mailing.splice(0,3,...addresses)
    previousHint=hint;choices.splice(0,3,...oldDies);crops.splice(0,3,...oldCrop);titleInks.splice(0,3,...oldInks);typeChoices.splice(0,3,...oldTypes);bagState.splice(0,3,...oldBags)
    el('#progress').hidden=false
    el('#progress').scrollIntoView({block:'start'})
   }
  }
  mode=result.mode
  last=''
  restoring=true
  el('#star').hidden=true;el('#showcase').hidden=true;el('#progress').hidden=false
  el('#status').textContent=mode==='cached'?'缓存已命中，正在读取图片…':mode==='joined'?'已加入同一地点的进行中任务':'已提交，正在读取进度…'
  history.replaceState(null,'','#'+result.id);await poll(result.id)
 }catch(e){
  pending=false;notice(e.message);refresh()
  if(redraw!==null&&hint&&job){
   el('#reviseTitle').textContent='第 '+(redraw+1)+' 张 · '+job.cards[redraw].title
   el('#revise').querySelector('p').textContent=e.message
   el('#revise').showModal()
  }
 }
}
el('form').onsubmit=e=>{e.preventDefault();submit(false)}
el('#retry').onclick=()=>{if(!hasNotes()||confirm('整组重新生成会清空本页寄语和收件信息，继续吗？'))submit(true)}
el('#words').oninput=()=>{messages[selected]=el('#words').value;preview(0,true);if(wrap(messages[selected]).length>5)notice('寄语超出 5 行，请删减后下载')}
el('#close').onclick=()=>el('#edit').hidden=true
el('#pdf').onclick=()=>exportFiles(selected,product)
el('#pack').onclick=()=>exportFiles()
document.querySelectorAll('#types button').forEach((b,n)=>b.onclick=()=>preview(Math.max(n-1,0),n===1))


function syncControls(i,j){
 el('#shapes').hidden=j!==2
 el('#toteInfo').hidden=j!==1
 el('#knife').hidden=j!==2
 syncStudio(i,j)
 syncCrop(i)
 el('#dieOptions').querySelectorAll('button').forEach((btn,k)=>btn.setAttribute('aria-pressed',String(choices[i]===k)))
}
for(const [k,[name,w,h,d]] of dies.entries()){
 const btn=node('button')
 btn.innerHTML='<svg aria-hidden="true" width="36" height="30" viewBox="-2 -2 '+(w+4)+' '+(h+4)+'"><path d="'+d+'" fill="currentColor"/></svg>'+name
 btn.onclick=()=>{if(!exporting){choices[selected]=k;preview(2)}}
 el('#dieOptions').append(btn)
}
const cropFields={pan:'x',panY:'y',zoom:'zoom'}
function syncCrop(i){
 for(const [id,key] of Object.entries(cropFields)){
  const slider=el('#'+id),val=crops[i][key]
  slider.value=val
  slider.nextElementSibling.value=key==='zoom'?val+'%':val===50?'居中':(key==='x'?(val<50?'左':'右'):(val<50?'上':'下'))+Math.abs(val-50)
 }
}
function adjustCrop(id,val){
 if(exporting||pending)return
 const i=selected,field=cropFields[id],crop=crops[i],im=pics[i]
 crop[field]=val
 const [,,w,h]=spec(i,2)
 const {w:width,h:height}=placement(im,i,2)
 const tightX=width-w<.1,tightY=height-h<.1
 if(field==='zoom'){
  if(tightX)crop.x=50
  if(tightY)crop.y=50
 }else if(val!==50&&(field==='x'?tightX:tightY)){
  crop.zoom=Math.max(crop.zoom,115)
 }
 syncCrop(i)
 updateArt(i,2,false)
 if(!im.dataset.preview)el('#measure').textContent=el('#measure').textContent.split(' · 原图')[0]+' · 原图约 '+placement(im,i,2).ppi+' ppi'
}
for(const id of Object.keys(cropFields))el('#'+id).oninput=e=>adjustCrop(id,+e.target.value)
el('#centerCrop').onclick=()=>{crops[selected]=centeredCrop();preview(2)}
el('#knife').onclick=()=>save(knife(selected),knifeName(selected))
async function originalImage(i){
 if(!pics[i].dataset.preview)return
 const im=new Image;im.src=job.cards[i].image;await im.decode()
 im.dataset.key=job.cards[i].sha256;pics[i]=im
}


function sheet(){
 const rows=[['文件','用户输入','检索地名','作品','取材特征','资料来源','网址','查找时间','构图','画风','图像来源','生成时间','图片SHA256','生成方式','裁切mm','单边出血mm','材质建议','原图像素','原图按版面有效ppi']]
 job.cards.forEach((card,i)=>items.forEach((_,j)=>{
  const [name,code,w,h,b,mat]=spec(i,j)
  const im=pics[i],ppi=placement(im,i,j).ppi
  rows.push([filename(i,j),job.input,job.place,card.title,card.feature,card.source,card.url,job.searched,card.scene,job.style,'Codex 图像生成 · 公开文字取材 · 本机排字'+(j===0?' · '+typeface(i)+' (SIL OFL 1.1)':'')+(j===1?' · 预览另用 AI 生成空白帆布袋，未印入稿件':''),card.generated,card.sha256,'AI 生成',w+' × '+h,b,mat,im.naturalWidth+' × '+im.naturalHeight,Math.floor(ppi)])
 }))
 const cell=x=>'"'+String(x).replace(/^(\s*[=+\-@])/,"'$1").replaceAll('"','""')+'"'
 return new Blob(['\ufeff'+rows.map(row=>row.map(cell).join(',')).join('\r\n')],{type:'text/csv'})
}
async function exportFiles(index,j){
 if(exporting||pending)return
 const all=index===undefined,targets=all?[0,1,2]:[index]
 if((all||j===0)&&!checkMail(targets))return
 if((all||j===0)&&targets.some(k=>wrap(messages[k]).length>5))return notice('有寄语超过 5 行，请先缩短')
 exporting=true;refresh()
 try{
  notice('正在读取印刷原图…')
  await loadDesign(all?targets:dependencies(index,j))
  const files=[]
  for(const i of targets)for(const type of all?[3,0,1,2]:[j]){
   notice('生成 PDF　'+(files.length+1)+' / '+(all?12:1));await new Promise(r=>setTimeout(r,25))
   files.push([filename(i,type),await printPDF(i,type)])
  }
  const prefix=job.input+'-'+job.id.slice(0,6)
  if(all){
   for(const i of targets)files.push(...await cutFiles(i,2),...await cutFiles(i,1))
   files.push(['印刷说明.txt',new Blob(['按实际尺寸 100% 印刷。PDF 页面含出血，按 TrimBox 裁切。帆布袋请使用透明印花图，组合图层及对应原图见排版目录。冰箱贴对应 SVG 与 PDF 同尺寸，原点对齐，洋红线仅供切割。原图分辨率见素材来源表，请先打样。插画由 AI 生成。'])])
   files.push(['素材来源.csv',sheet()],['取材记录.json',new Blob([JSON.stringify({...job,titleInks,typeChoices,magnet:targets.map(i=>({shape:dies[choices[i]][0],crop:crops[i]}))},null,2)])])
   save(await zip(files),prefix+'.zip')
  }else save(files[0][1],prefix+'-'+files[0][0].split('/')[1])
  notice('已生成，请查看下载记录。')
 }catch(e){console.error(e);notice('导出失败，请用新版 Chrome 或 Edge 重试')}
 finally{exporting=false;refresh()}
}


const recentKey='saig22-recent',isHistory=location.hash==='#history'
const validID=id=>typeof id==='string'&&/^[a-f0-9]{32}$/.test(id)
const sampleByID=id=>samples.find(t=>t.id===id)
const styleName=t=>['旅行水粉','木刻版画','钢笔淡彩'][Math.max(0,['Layered','Elegant','Luminous'].findIndex(s=>t?.startsWith(s)))]
const formatTime=v=>new Date(v).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false})
let favoritesOnly=false,removed=null
function readList(){
 try{
  const all=JSON.parse(localStorage.getItem(recentKey)||'[]')
  return Array.isArray(all)?all.filter(t=>t&&validID(t.id)&&typeof t.title==='string').slice(0,100):[]
 }catch{return []}
}
function storeList(list){
 try{localStorage.setItem(recentKey,JSON.stringify(list.slice(0,100)))}
 catch{notice('浏览器阻止了历史存储，请保存作品链接。')}
 updateCount()
}
function updateCount(){
 const list=readList()
 el('#count').textContent=list.length
 if(job)el('#star').textContent=list.some(t=>t.id===job.id&&t.favorite)?'★ 已收藏':'☆ 收藏这组'
}
function record(value,old){
 const index=value.cards[value.redraw]?.status==='done'?value.redraw:value.cards.findIndex(c=>c.status==='done')
 const preview=value.cards[index]?.preview
 const examplePreview=samples.some(s=>s.cards.some(c=>c.preview===preview))?preview:null
 return {id:value.id,title:value.input,start:value.start,stage:value.stage,style:styleName(value.style),
  redraw:value.redraw,examplePreview,
  titles:value.cards.map(c=>c.title).join(' · '),cover:index,favorite:!!old?.favorite,note:old?.note||''}
}
function remember(value){
 const all=readList()
 const old=all.find(t=>t.id===value.id)
 storeList([record(value,old),...all.filter(t=>t.id!==value.id)])
}
function go(hash=''){
 if(exporting||pending)return
 if(hasNotes()&&!confirm('本页寄语和收件信息不会写入历史。确认离开吗？'))return
 location.hash=hash
 location.reload()
}
function control(label,act){
 const btn=node('button',label)
 btn.onclick=act
 return btn
}
function changeItem(id,fn){
 const list=readList(),row=list.find(t=>t.id===id)
 if(row){fn(row);storeList(list);if(isHistory)paintList()}
}
function toggleFavorite(t){changeItem(t.id,r=>r.favorite=!r.favorite)}
function target(t){
 const a=node('a','','tileLink')
 a.href='#'+t.id
 a.onclick=e=>{if(!e.ctrlKey&&!e.metaKey){e.preventDefault();go(t.id)}}
 return a
}
function picture(src,title){
 const img=node('img')
 img.alt=title
 img.src=src
 img.loading='lazy'
 img.onerror=()=>img.replaceWith(node('div','缩略图暂不可用','noPic'))
 return img
}
function showCases(){
 for(const [i,t] of samples.entries()){
  const box=target(t),card=t.cards[t.cover]
  const line=node('div','','row')
  const heading=node('h3')
  heading.append(node('small','0'+(i+1)),document.createTextNode(t.place.replace(/^武汉/,'')))
  line.append(heading,node('span','查看整组 ↗'))
  box.append(picture(card.preview,card.title),line,node('p',t.cards.map(c=>c.title).join(' · ')))
  el('#cases').append(box)
 }
}
function expired(t){return !sampleByID(t.id)&&(t.stage==='expired'||Date.now()-Date.parse(t.start)>30*86400000)}
function removeHistory(id){
 const all=readList()
 if(!all.length)return
 if(!confirm(id?'从当前浏览器移除这条历史？已分享的作品链接不受影响。':'清空这个浏览器的全部历史和收藏？云端作品仍按原期限保存。'))return
 removed=all
 storeList(id?all.filter(r=>r.id!==id):[])
 paintList()
}
function paintList(){
 const needle=el('#findWork').value.toLowerCase().trim()
 const all=readList(),list=all.filter(t=>(!favoritesOnly||t.favorite)&&[t.title,t.titles,t.note,t.style].join(' ').toLowerCase().includes(needle))
 el('#matches').textContent='显示 '+list.length+' / '+all.length+' 组'
 el('#undo').hidden=!removed
 el('#clearList').disabled=!all.length
 const records=el('#records')
 records.replaceChildren()
 if(!list.length)records.append(node('p',all.length?'没有符合条件的作品。':'还没有记录。打开街景案例或生成一组作品，就会出现在这里。'))
 for(const t of list){
  const sample=sampleByID(t.id),gone=expired(t)
  const label=gone?'已过期':sample?'案例':({queued:'排队中',drawing:'绘制中',search:'取材中',done:'已完成',partial:'部分完成',error:'生成失败'})[t.stage]||'查看进度'
  const box=node('article','','tile'),a=gone?node('div','','tileLink'):target(t)
  const idx=[0,1,2].includes(t.cover)?t.cover:0
  if(!gone&&(sample||t.cover>=0||t.stage==='done'))a.append(picture(sample?sample.cards[sample.cover].preview:t.examplePreview||'api/runs/'+t.id+'/'+idx+'.jpg',t.title))
  else a.append(node('div',label,'noPic'))
  a.append(node('p',label+'　'+formatTime(t.start)+'　'+(t.style||'')),node('h3',t.note||t.title))
  if(Number.isInteger(t.redraw))a.append(node('strong','单独重绘 · 第 '+(t.redraw+1)+' 张','variation'))
  if(t.note)a.append(node('p',t.title))
  if(t.titles)a.append(node('p',t.titles))
  const tools=node('div','','historyTools')
  tools.append(control(t.favorite?'★ 已收藏':'☆ 收藏',()=>toggleFavorite(t)),
    control('备注',()=>{const v=prompt('给这组作品加备注（限 30 字）',t.note||'');if(v!==null)changeItem(t.id,r=>r.note=v.trim().slice(0,30))}),
    control('移除',()=>removeHistory(t.id)))
  if(!gone)tools.append(control('打开 →',()=>go(t.id)))
  box.append(a,tools);records.append(box)
 }
}
async function syncPending(){
 const outstanding=readList().filter(t=>!expired(t)&&!sampleByID(t.id)&&(!t.style||['queued','search','drawing'].includes(t.stage)))
 for(const t of outstanding.slice(0,10)){
  try{
   const res=await fetch('api/runs/'+t.id+'/data.json')
   if(res.status===404)changeItem(t.id,v=>v.stage='expired')
   else if(res.ok){
    const value=await res.json()
    if(value.id===t.id&&value.stage!==t.stage||value.id===t.id&&!t.style)changeItem(t.id,v=>Object.assign(v,record(value,v)))
   }
  }catch{}
 }
 if(outstanding.length)setTimeout(syncPending,12000)
}
el('#backHome').onclick=()=>go()
el('#home').onclick=()=>go()
el('#openLibrary').onclick=()=>go('history')
el('#star').onclick=()=>{if(job){if(!readList().some(t=>t.id===job.id))remember(job);toggleFavorite(job)}}
el('#findWork').oninput=paintList
el('#liked').onclick=()=>{favoritesOnly=!favoritesOnly;el('#liked').setAttribute('aria-pressed',favoritesOnly);el('#liked').textContent=favoritesOnly?'★ 只看收藏':'☆ 只看收藏';paintList()}
el('#clearList').onclick=()=>removeHistory()
el('#undo').onclick=()=>{if(removed)storeList(removed);removed=null;paintList()}
window.addEventListener('storage',e=>{if(e.key===recentKey){updateCount();if(isHistory)paintList()}})
updateCount()
el('#library').hidden=!isHistory
el('#hero').hidden=isHistory
el('#showcase').hidden=isHistory||!!location.hash
if(isHistory){paintList();syncPending()}else showCases()

el('#scan').onclick=()=>el('dialog').showModal()
el('#dismiss').onclick=()=>el('dialog').close()
async function ping(){
 try{const data=await (await fetch('api/status')).json()
 el('#online').textContent=data.online?'● 绘图在线':'仅缓存可用'
 }catch{el('#online').textContent='连接中断'}
}
ping();setInterval(ping,30000)

if(/^#[a-f0-9]{32}$/.test(location.hash)){restoring=true;refresh();poll(location.hash.slice(1))}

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

