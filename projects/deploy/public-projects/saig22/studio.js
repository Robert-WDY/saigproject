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
function cloth(i,photo){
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
 g.drawImage(photo,286,694,528,352,286,694,528,352)
 g.globalCompositeOperation='multiply'
 g.drawImage(draw(i,1),286,694,528,352)
 return c
}
async function sceneCanvas(i,j,back){
 const [base,photo]=await Promise.all([surface==='plain'?null:asset(surface),j===1?asset('tote'):null])
 const art=j===1?cloth(i,photo):draw(i,j,false,back)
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
  const shape=new Path2D(dies[choices[i]][3])
  g.save();g.translate(-w/2,-h/2);g.scale(w/spec(i,2)[2],h/spec(i,2)[3])
  g.translate(0,1.15);g.fillStyle='#38352f';g.fill(shape)
  g.translate(0,-.7);g.fillStyle='#817a6c';g.fill(shape)
  g.translate(0,-.45);g.fillStyle='#fff8e7';g.fill(shape);g.restore()
  g.drawImage(art,-w/2,-h/2,w,h)
  g.save();g.translate(-w/2,-h/2);g.scale(w/spec(i,2)[2],h/spec(i,2)[3]);g.clip(shape)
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
 el('#reuseDesign').hidden=reverse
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
  await originalImage(i)
  const view=transparent?draw(i,2):await sceneCanvas(i,j,false)
  const suffix=transparent?'透明图':'效果图'
  await savePicture(view,id(i,j)+'-'+(j===2?dies[choices[i]][0]:items[j][0])+suffix)
 }catch{notice('图片未能下载，请检查网络后重试。')}
 finally{exporting=false;refresh()}
}
el('#proof').onclick=()=>downloadScene()
el('#transparent').onclick=()=>downloadScene(true)

