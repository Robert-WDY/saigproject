// All ornamentation is drawn in trim millimetres, both on screen and in the press file.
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
 for(const y of [47,56,65,85])stroke('M81 '+y+'h60',rule,.18)
 drawMail(i,label,custom?.mail)
 c.restore()
}
