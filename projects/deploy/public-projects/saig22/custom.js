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
function gallery(){
 el('#custom').hidden=!readyCards().length
 thumbnails(el('#gallery'),false)
}
el('#combine').onclick=()=>{
 if(exporting||pending)return
 selected=readyCards()[0]
 if(selected===undefined)return
 el('#edit').hidden=false
 if(!bagState[selected]||JSON.stringify(bagState[selected])===JSON.stringify(preset(selected,0)))bagState[selected]=preset(selected,2)
 preview(1);el('#edit').scrollIntoView()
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

