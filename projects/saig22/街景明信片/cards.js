const cards=[
 ['黎黄陂路','梧桐晴日','LIHUANGPI ROAD','604 米的老街，走着走着就慢了下来。','黎黄陂路全长 604 米。梧桐树下，石板路把红砖老房子和街边咖啡馆串在一起。','https://sw.wuhan.gov.cn/xwdt/gzdt/202609/t20260908_2844581.shtml','武汉市商务局 · 步行街指南','#245846'],
 ['黎黄陂路','窗边听雨','LIHUANGPI ROAD','等一阵雨停，够写一封短短的信。','这条街被称为“街头博物馆”。从咖啡馆的窗边看出去，石板路映着沿街老房子的砖红。','https://sw.wuhan.gov.cn/xwdt/mtbd/202210/t20221004_2052136.shtml','武汉市商务局 · 黎黄陂路的奇妙一天','#954323'],
 ['巴公房子','茶商的窗台','BAGONG HOUSE','一杯茶的工夫，听红砖讲一段汉口往事。','俄国茶商巴诺夫兄弟建造了巴公房子。画中用一壶茶呼应这段往事，窗外取清水红砖、拱券和曲栏的局部意象。','https://www.wuhan.gov.cn/sy/whyw/202205/t20220525_1976737.shtml','武汉市政府 · 巴公房子复活记','#8d3424']
]
const el=s=>document.querySelector(s)
let pos=0,reverse=false
const pics=artwork.map(src=>{let im=new Image;im.src=src;return im})
const ready=Promise.all(pics.map(i=>i.decode()))
function page(n,back,bleed=0,message=''){
 const [place,title,en,line,story,,,ink]=cards[n]
 const canvas=document.createElement('canvas'),w=148+2*bleed,h=100+2*bleed
 canvas.width=Math.ceil(w*12.8);canvas.height=Math.ceil(h*12.8)
 const c=canvas.getContext('2d',{alpha:false})
 c.scale(canvas.width/w,canvas.height/h)
 c.fillStyle=back?'#fffdf5':'#fbf4e3';c.fillRect(0,0,w,h)
 c.translate(bleed,bleed)
 const red='#b53e26',grey='#676450'
 function text(s,x,y,size,col=ink,align='left',font='serif',max=140){
  c.textAlign=align;c.fillStyle=col
  c.font=(font==='serif'?'bold ':font==='sans'?'600 ':'')+(size*10)+'px '+(font==='serif'?'"Noto Serif SC",SimSun,serif':font==='pen'?'"KaiTi","Noto Serif SC",serif':'Arial,"Microsoft YaHei",sans-serif')
  c.save();c.scale(.1,.1);c.fillText(s,x*10,y*10,max*10);c.restore()
 }
 function rule(x,y,u,v,col=ink,width=.17){
  c.lineWidth=width;c.strokeStyle=col;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke()
 }
 function seal(x,y){
  c.fillStyle=red;c.fillRect(x,y,6,10)
  for(let i=0;i<2;i++)text('汉口'[i],x+3,y+4.28+i*4.35,3.9,'#fff8e4','center')
 }
 if(!back){
  c.drawImage(pics[n],6,6,120,80)
  text('0'+(n+1),137,11.4,4.0,red,'center','sans')
  rule(133.7,14.5,140.3,14.5,red,.24)
  ;[...place].forEach((ch,i)=>text(ch,137,27+10.2*i,7.45,ink,'center'))
  seal(134,65)
  text('AI 生成',137,85.1,2.32,grey,'center','sans')
  text(title,6,94,4.2)
  text(line,34.5,93.7,2.95,grey,'left','pen',60)
  text(en,142,93.6,2.45,ink,'right','sans')
 }else{
  seal(7,7);text(place+'  ·  '+title,17,12,4.25)
  text('W U H A N    /    H A N K O U     +     0'+(n+1),17,16.9,1.94,red,'left','sans')
  const desc=['全长 604 米的黎黄陂路，梧桐成荫。','黎黄陂路，汉口的“街头博物馆”。','俄国茶商巴诺夫兄弟曾在此建起红砖公寓。'][n]
  text(desc,7,25.3,2.78,ink,'left','pen',62)
  rule(74,8,74,92,'#c2b9a3')
  for(let i=0;i<5;i++)rule(7,39+10*i,67,39+10*i,'#ddd5c2',.13)
  const lines=message.split('\n').flatMap(t=>t.match(/.{1,15}/gu)||[''])
  lines.slice(0,5).forEach((s,i)=>text(s,7.4,37.5+i*10,3.87,'#163f50','left','pen',59))
  text('寄 自 汉 口',7,91.5,2.76,ink)
  text('AI 生成插画  ·  街区意象',67,91.5,2.2,grey,'right','sans')
  for(let i=0;i<6;i++){c.lineWidth=.26;c.strokeStyle=red;c.strokeRect(81+i*6.3,9,5.25,6.9)}
  c.strokeStyle='#a6a28c';c.setLineDash([1,.8]);c.strokeRect(122,7,19,25);c.setLineDash([])
  text('贴邮票处',131.5,20.5,2.63,grey,'center')
  text('收件地址',81,39,2.7,grey)
  for(let y of [49,60,77])rule(81,y,141,y,'#a6a28c')
  text('收件人',81,67,2.7,grey)
  text('明 信 片    /    P O S T C A R D',141,91.5,2.2,ink,'right','sans')
 }
 return canvas
}
function render(){
 const [place,title,en,line,story,url,src]=cards[pos]
 el('h1').textContent=place+' · '+title;el('#intro').textContent=story;el('#ref').href=url;el('#ref').textContent=src+' ↗'
 el('#art').replaceChildren(page(pos,reverse,0,el('textarea').value))
 el('#flip').textContent=reverse?'查看正面':'翻到背面'
 document.querySelectorAll('nav button').forEach((b,i)=>b.classList.toggle('active',i===pos))
}
function select(i){pos=i;reverse=false;render()}
async function getPDF(i,s){
 await ready
 const objects=[['<< /Type /Catalog /Pages 2 0 R >>'],['<< /Type /Pages /Count 2 /Kids [3 0 R 6 0 R] >>']]
 const mm=v=>+(v*72/25.4).toFixed(5)
 const rect=a=>'['+[a,a,178-a,130-a].map(mm).join(' ')+']'
 for(let b of [0,1]){
  const img=page(i,b,3,s)
  const rgb=img.getContext('2d').getImageData(0,0,img.width,img.height).data
  const pixels=new Uint8Array(img.width*img.height*3)
  for(let u=0,p=0;u<rgb.length;u+=4){pixels[p++]=rgb[u];pixels[p++]=rgb[u+1];pixels[p++]=rgb[u+2]}
  const data=await new Response(new Blob([pixels]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer()
  let ops='q '+mm(154)+' 0 0 '+mm(106)+' '+mm(12)+' '+mm(12)+' cm /Pic Do Q\n0 G 0.35 w\n'
  for(let x of [15,163])for(let y of [15,115])for(let [dx,dy] of [[x===15?-1:1,0],[0,y===15?-1:1]])
   ops+=[mm(x+4*dx),mm(y+4*dy),'m',mm(x+9*dx),mm(y+9*dy),'l S'].join(' ')+'\n'
  ops+='BT /F 8 Tf 58 347 Td (HANKOU   /   0'+(i+1)+'   /   '+(b?'BACK':'FRONT')+'   /   148 x 100 mm   /   BLEED 3 mm   /   AI GENERATED) Tj ET\n'
  objects.push(['<< /Type /Page /Parent 2 0 R /MediaBox '+rect(0)+' /BleedBox '+rect(12)+' /TrimBox '+rect(15)+' /Resources << /Font << /F 9 0 R >> /XObject << /Pic '+(4+3*b)+' 0 R >> >> /Contents '+(5+3*b)+' 0 R >>'],
   ['<< /Type /XObject /Subtype /Image /Width '+img.width+' /Height '+img.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length '+data.byteLength+' >>\nstream\n',data,'\nendstream'],
   ['<< /Length '+ops.length+' >>\nstream\n',ops,'endstream'])
 }
 objects.push(['<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'],['<< /Creator (OpenAI Codex) /Keywords (AI generated, AIGC, Hankou, PC-0'+(i+1)+') >>'])
 let start=new Blob(['%PDF-1.5\n%âãÏÓ\n']),offset=start.size,parts=[start],xref='xref\n0 11\n0000000000 65535 f \n'
 objects.forEach((arr,n)=>{
  xref+=String(offset).padStart(10,'0')+' 00000 n \n'
  const obj=new Blob([n+1+' 0 obj\n',...arr,'\nendobj\n']);parts.push(obj);offset+=obj.size
 })
 return new Blob([...parts,xref+'trailer\n<< /Size 11 /Root 1 0 R /Info 10 0 R >>\nstartxref\n'+offset+'\n%%EOF\n'],{type:'application/pdf'})
}
async function downloadPDF(){
 const i=pos,s=el('textarea').value
 if(s.split('\n').reduce((a,t)=>a+Math.max(1,Math.ceil([...t].length/15)),0)>5){el('#msg').textContent='寄语超过 5 行，请缩短后再导出。';return}
 el('#msg').textContent='正在排版…';el('#save').disabled=true
 try{
 const link=document.createElement('a');link.href=URL.createObjectURL(await getPDF(i,s))
 link.download=cards[i][0]+'-'+cards[i][1]+'.pdf';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),60000)
 el('#msg').textContent='已生成双面 PDF，请查看下载记录。'
 }catch(e){el('#msg').textContent='生成失败，请使用新版 Chrome 或 Edge。'}finally{el('#save').disabled=false}
}
el('textarea').oninput=()=>{reverse=true;render();el('#msg').textContent=''}
ready.then(render)
