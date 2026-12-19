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
function knife(i){
 const [name,w,h,d]=dies[choices[i]],b=spec(i,2)[4],W=w+2*b,H=h+2*b
 return new Blob(['<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'mm" height="'+H+'mm" viewBox="0 0 '+W+' '+H+'"><title>'+name+' '+w+' × '+h+' mm</title><path id="CutContour" transform="translate('+b+' '+b+')" d="'+d+'" fill="none" stroke="#ff00ff" stroke-width="0.1"/></svg>'],{type:'image/svg+xml'})
}
function knifeName(i){return id(i,2)+'-'+dies[choices[i]][0]+'-刀线.svg'}
