/* 本地手绘街区示意图。固定演练点位，不读取真实底图和设备位置。 */
const points = {
  P01:[43,32], P02:[23,55], P03:[55,55], P04:[80,41],
  P05:[38,79], P06:[15,29], P07:[67,19], P08:[69,79]
}

function drawDistrict(){
  const scene=document.getElementById('geography')
  let seed=117, random=()=>((seed=seed*48271%2147483647)/2147483647)
  const n=v=>Math.round(v*10)/10
  const rect=(x,y,w,h,c,r=2)=>`<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${r}" fill="${c}"/>`
  const road=(d,c,w,dash='')=>`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="${dash||'none'}"/>`
  const label=(x,y,t,size=15,tilt=0,c='#818c8d',outline='#fff')=>`<text transform="translate(${x} ${y}) rotate(${tilt})" fill="${c}" stroke="${outline}" stroke-width="3.8" stroke-linejoin="round" paint-order="stroke" text-anchor="middle" font-size="${size}" font-weight="600" letter-spacing="2">${t}</text>`
  const plant=(x,y,r=3)=>`<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${random()>.55?'#9cc9a4':'#b0d5b3'}" opacity=".78"/>`
  const block=(x,y,w,h)=>{
    let b=rect(x,y,w,h,'#eef0ed',5)
    const cols=w>105?3:2
    const rows=h>109?3:2
    const rw=(w-8)/cols,rh=(h-8)/rows
    for(let i=0;i<cols;i++) for(let j=0;j<rows;j++){
      const px=x+5+rw*i,py=y+5+rh*j, width=rw-3-random()*5, height=rh-3-random()*5
      if(random()<.1){
        b+=rect(px,py,width,height,'#d3e6cf',3)+plant(px+8,py+9,4)+plant(px+width-7,py+height-8,5)
        continue
      }
      const roof=random()>.5?'#e1e4e2':'#dfe3e2'
      const z=Math.floor(random()*4)
      b+=rect(px,py+1.5,width,height,'#d2d9d7')+rect(px,py,width,height,roof)
      if(z===0) b+=rect(px+4,py+5,width*.48,height*.4,'#f0f1ee')
      if(z===1) b+=rect(px+width*.6,py+height*.6,width*.4+1,height*.4+1.6,'#eef0ed',0)
      if(z===2) b+=rect(px+width*.42,py-1,4,height+3,'#f1f2ef',0)
    }
    return b
  }
  const X=[-220,-52,63,185,310,435,532]
  const Y=[-198,-76,47,160,290,388,485,615,746,880,1020]
  let art=`<svg width="100%" height="100%" viewBox="0 0 720 720" preserveAspectRatio="none" role="img" aria-label="含沿江步道与老街的模拟街区">
   <defs><pattern id="waves" width="76" height="48" patternUnits="userSpaceOnUse" patternTransform="rotate(-24)">
   <path d="M4 23q6 3 12 0t12 0m20 14q6 3 12 0t12 0" fill="none" stroke="#fff" stroke-width="1.6" opacity=".38"/></pattern></defs>
   <rect width="720" height="720" fill="#f7f8f4"/>
   <g transform="rotate(24 360 360)">`
  for(let i=1;i<X.length;i++) for(let j=1;j<Y.length;j++){
    const x=X[i-1]+7,y=Y[j-1]+7,w=X[i]-x-7,h=Y[j]-y-7
    if((i===4&&j===5)||(i===6&&j===3)||(i===3&&j===8)||(i===2&&j===4)||(i===5&&j===6)){
      art+=rect(x,y,w,h,'#cfe5c9',7)
      for(let k=0;k<45;k++)art+=plant(x+6+(w-12)*random(),y+6+(h-12)*random(),2+random()*4.6)
      art+=road(`M${x} ${y+h*.77}q${w*.4} 0 ${w*.47} -${h*.31}T${x+w} ${y+h*.22}`,'#faf9f2',4)
      if(i===5)art+=`<circle cx="${x+w*.5}" cy="${y+h*.5}" r="26" fill="#f4eedc" stroke="#fafaf3" stroke-width="6"/><circle cx="${x+w*.5}" cy="${y+h*.5}" r="8" fill="#9fd3db"/>`
    } else {
      art+=block(x,y,w,h)
    }
  }
  for(const x of X) art+=road(`M${x} -200V990`,'#fff',x===185||x===532?20:11)
  for(const y of Y) art+=road(`M-240 ${y}H545`,'#fff',y===290||y===485?18:10)
  for(const x of [185,532]) art+=road(`M${x} -120V990`,'#ebe6cd',9)
  for(const y of [290,485]) art+=road(`M-210 ${y}H532`,'#f1ebd5',7)
  for(const x of [63,185,310,435,532])for(const y of [47,160,290,388,485,615,746]){
    for(let k=0;k<5;k++)art+=rect(x-6+k*2.8,y+11,1.5,5,'#d5d9d5',0)
  }
  const edge='M587 -190C577 0 632 93 594 246S629 462 605 615Q585 747 627 980'
  art+=road(edge,'#c2dfc0',80)+road(edge,'#fbfcf5',62)+road(edge,'#cbe7c7',55)
  art+=road('M558 -100Q615 76 565 272T579 547Q540 760 589 960','#fefcf6',5)
  for(let i=-150;i<990;i+=12){
    art+=plant(547+random()*3,i,3.8)+plant(562+random()*9,i+random()*3,4.5)
  }
  art+=`<path d="${edge}H1100V-190Z" fill="#a9d9e9" stroke="#f8fbf2" stroke-width="6"/><path d="${edge}H1100V-190Z" fill="url(#waves)"/>`
  art+=road('M695 -100C697 225 654 287 694 577S671 780 665 950','#e5f7fa',2,'10 10')
  for(const y of [58,486,747]){
    art+=rect(571,y,75,14,'#fff',3)+rect(640,y-19,15,50,'#fff',3)
    art+=rect(573,y+3,75,8,'#e2e6e4')+rect(644,y-15,7,42,'#d1dede')
    art+=`<path d="M672 ${y-20}l6 10v27h-12v-27z" fill="#fff" stroke="#86bccd" stroke-width="1.4"/>`
  }
  art+=label(269,164,'郝梦龄路',15)+label(411,295,'黎黄陂路',16)+label(113,393,'洞庭街',14)
  art+=label(345,490,'兰 陵 路',16)+label(252,620,'黄 兴 路',15)+label(226,751,'鄱 阳 街',16)
  art+=label(190,355,'胜 利 街',15,-90)+label(190,675,'胜 利 街',15,-90)
  art+=label(537,331,'沿 江 大 道',16,-90)+label(536,674,'沿 江 大 道',16,-90)
  art+=label(314,229,'南京路',15,-90)
  art+=label(439,93,'一元路',14,-90)
  art+=label(685,368,'长　江',24,-90,'#5b9caf','#b4e2ed')
  art+=label(138,579,'街角花园',14,-24,'#547c5e','#daf0d5')
  art+=label(340,347,'街心公园',14,-24,'#547c5e','#daf0d5')
  art+=label(492,99,'江滩绿地',14,-24,'#547c5e','#daf0d5')
  art+=label(113,234,'老街区',17,-24,'#84918b','#f5f7f5')
  art+='</g></svg>'
  scene.innerHTML=art
}

function mapControls(){
  const port=document.getElementById('mapScroll')
  const atlas=document.getElementById('atlas')
  let zoom=1, drag=null
  function adjust(next){
    const x=(port.scrollLeft+port.clientWidth/2)/atlas.offsetWidth||.5
    const y=(port.scrollTop+port.clientHeight/2)/atlas.offsetHeight||.5
    zoom=Math.max(1,Math.min(2.25,next))
    atlas.style.width=atlas.style.height=zoom*100+'%'
    port.scrollLeft=atlas.offsetWidth*x-port.clientWidth/2
    port.scrollTop=atlas.offsetHeight*y-port.clientHeight/2
    port.classList.toggle('zoomed',zoom>1)
    document.getElementById('zoomin').disabled=zoom>=2.25
    document.getElementById('zoomout').disabled=zoom<=1
  }
  document.getElementById('zoomin').onclick=()=>adjust(zoom+.25)
  document.getElementById('zoomout').onclick=()=>adjust(zoom-.25)
  document.getElementById('center').onclick=()=>adjust(1)
  port.addEventListener('pointerdown',e=>{
    if(e.pointerType!=='mouse'||zoom===1||e.target.closest('button'))return
    port.setPointerCapture(e.pointerId)
    drag=[port.scrollLeft+e.clientX,port.scrollTop+e.clientY]
  })
  port.addEventListener('pointermove',e=>{if(drag){port.scrollLeft=drag[0]-e.clientX;port.scrollTop=drag[1]-e.clientY}})
  port.addEventListener('lostpointercapture',()=>{drag=null})
  const full=document.getElementById('expandMap')
  function toggle(){
    const open=document.getElementById('board').classList.toggle('maxmap')
    full.title=open?'退出放大':'放大地图'
    full.setAttribute('aria-label',full.title)
    full.innerHTML=icon(open?'shrink':'expand')
    adjust(1)
  }
  full.onclick=toggle
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!document.querySelector('dialog[open]')&&full.closest('.maxmap'))toggle()})
  adjust(1)
}

