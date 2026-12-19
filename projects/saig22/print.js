// 使用浏览器内置 Deflate 输出无损 RGB 图和标准 PDF 页面框，所有坐标为毫米。
const bytes=s=>new TextEncoder().encode(s)
const id=(k,j)=>'HK-0'+(k+1)+'-'+items[j][1]
const filename=(k,j)=> (j===3?'图案/':'印刷稿/')+id(k,j)+'-'+names[k]+'-'+items[j][0]+'.pdf'
async function makePDF(theme,k,j){
 const [,,w,h,b]=items[j],m=b?12:0,W=w+2*b,H=h+2*b,A=W+2*m,B=H+2*m
 const pt=n=>+(n*72/25.4).toFixed(5)
 const frame=d=>'['+[d,d,A-d,B-d].map(pt).join(' ')+']'
 const img=draw(theme,k,j,320,true),x=img.width,y=img.height
 const ctx=img.getContext('2d'),src=ctx.getImageData(0,0,x,y).data
 img.width=1
 const rgb=new Uint8Array(x*y*3)
 for(let i=0,p=0;i<src.length;i+=4){rgb[p++]=src[i];rgb[p++]=src[i+1];rgb[p++]=src[i+2]}
 const compressed=await new Response(new Blob([rgb]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer()
 let stream='q '+pt(W)+' 0 0 '+pt(H)+' '+pt(m)+' '+pt(m)+' cm /I Do Q\n'
 if(b){
  stream+='0 G 0.35 w\n'
  for(const s of [-1,1])for(const u of [-1,1]){
   const l=s<0?m+b:A-m-b,r=u<0?m+b:B-m-b
   for(const [dx,dy] of [[s,0],[0,u]])stream+=pt(l+dx*(b+1))+' '+pt(r+dy*(b+1))+' m '+pt(l+dx*(b+6))+' '+pt(r+dy*(b+6))+' l S\n'
  }
  stream+='BT /F 7 Tf '+pt(m+b+4)+' '+pt(B-7.5)+' Td ('+id(k,j)+'    /    '+w+' x '+h+' mm    /    BLEED '+b+' mm) Tj ET\n'
  stream+='BT /F 7 Tf '+pt(m+b+4)+' '+pt(6.8)+' Td (AI GENERATED    /    RGB    /    PRINT AT 100%) Tj ET\n'
 }
 const content=bytes(stream)
 const utf16=value=>'FEFF'+Array.from(value,v=>v.charCodeAt(0).toString(16).padStart(4,'0')).join('')
 const title=theme+' / '+names[k]+' / '+items[j][0]+' / AI 生成'
 const objs=[
 ['<< /Type /Catalog /Pages 2 0 R >>'],
 ['<< /Type /Pages /Count 1 /Kids [3 0 R] >>'],
 ['<< /Type /Page /Parent 2 0 R /MediaBox '+frame(0)+' /TrimBox '+frame(m+b)+' /BleedBox '+frame(m)+' /Resources << /XObject << /I 4 0 R >> /Font << /F 6 0 R >> >> /Contents 5 0 R >>'],
 ['<< /Type /XObject /Subtype /Image /Width '+x+' /Height '+y+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length '+compressed.byteLength+' >>\nstream\n',compressed,'\nendstream'],
 ['<< /Length '+content.length+' >>\nstream\n',content,'endstream'],
 ['<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'],
 ['<< /Title <'+utf16(title)+'> /Creator (OpenAI Codex) /Keywords (AIGC, AI generated, HANKOU) /Subject <'+utf16('AI 生成 · 原创程序绘图 · '+id(k,j))+'> >>']
 ]
 const parts=['%PDF-1.5\n%âãÏÓ\n'];let offset=bytes(parts[0]).length,xref='xref\n0 8\n0000000000 65535 f \n'
 objs.forEach((arr,i)=>{
  xref+=String(offset).padStart(10,'0')+' 00000 n \n'
  const o=new Blob([i+1+' 0 obj\n',...arr,'\nendobj\n']);offset+=o.size;parts.push(o)
 })
 return new Blob([...parts,xref+'trailer\n<< /Size 8 /Info 7 0 R /Root 1 0 R >>\nstartxref\n'+offset+'\n%%EOF\n'],{type:'application/pdf'})
}
function ledger(theme){
 let rows=[['文件','主题','设计','产品','裁切宽mm','裁切高mm','单边出血mm','材质或工艺','作者及方法','元素来源','标识','约束','排字']]
 for(let k=0;k<3;k++)for(let j of [3,0,1,2]){
  const [product,,w,h,b,mat]=items[j]
  rows.push([filename(k,j),theme,names[k],product,w,h,b,mat,'OpenAI Codex 为本单编写绘图程序 · AI 生成','art.js draw() k='+k+' / '+['砖拱、猫、花盆','梧桐叶、花砖','渡船、飞鸟、落日'][k]+'。无外部图片','画内右上 AI 生成','仅作街区意象，不作建筑复原。保留标识','浏览器本机排字 Noto Serif SC 或宋体、Arial 或系统回退。画内转为像素，不附字库。工单使用 PDF Helvetica'])
 }
 return new Blob(['\ufeff'+rows.map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'})
}
// PDF 数据流已经压缩，ZIP 仅存储，并附 CRC32 和 UTF-8 文件名。
async function zip(files){
 let list=[],index=[],offset=0,size=0
 const table=Array.from({length:256},(_,x)=>{for(let i=0;i<8;i++)x=(x>>>1)^((x&1)?0xedb88320:0);return x})
 function header(...args){
  const data=new DataView(new ArrayBuffer(args.reduce((n,v)=>n+(Array.isArray(v)?4:2),0)))
  let p=0
  for(const v of args)if(Array.isArray(v)){data.setUint32(p,v[0],true);p+=4}else{data.setUint16(p,v,true);p+=2}
  return data.buffer
 }
 const now=new Date(),day=(now.getFullYear()-1980)*512+(now.getMonth()+1)*32+now.getDate(),time=now.getHours()*2048+now.getMinutes()*32+(now.getSeconds()>>1)
 for(const [name,file] of files){
  let crc=-1
  for(const b of new Uint8Array(await file.arrayBuffer()))crc=(crc>>>8)^table[(crc^b)&255]
  const fn=bytes(name),base=[20,2048,0,time,day,[~crc],[file.size],[file.size],fn.length,0]
  list.push(header([0x04034b50],...base),fn,file)
  index.push(header([0x02014b50],20,...base,0,0,0,[0],[offset]),fn)
  offset+=30+fn.length+file.size;size+=46+fn.length
 }
 return new Blob([...list,...index,header([0x06054b50],0,0,files.length,files.length,[size],[offset],0)],{type:'application/zip'})
}
function save(file,name){
 const link=document.createElement('a');link.href=URL.createObjectURL(file);link.download=name
 link.click();setTimeout(()=>URL.revokeObjectURL(link.href),60000)
}
