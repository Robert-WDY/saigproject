// PDF page edge = full bleed. The TrimBox gives the nominal cut size.
// Die paths are independent, so no plotter ink is baked into the artwork.
const bytes=s=>new TextEncoder().encode(s)
const id=(i,j)=>'PC-0'+(i+1)+'-'+spec(i,j)[1]
const filename=(i,j)=>(j===3?'图案/':'印刷稿/')+id(i,j)+'-'+(j===2?dies[choices[i]][0]+'-':'')+spec(i,j)[0]+'.pdf'
const pt=v=>+(v*72/25.4).toFixed(5)
async function printPDF(i,j,custom){
 const [,,w,h,b]=custom?[0,0,custom.w,custom.h,custom.b]:spec(i,j),W=w+2*b,H=h+2*b,n=j===0?2:1
 const frame=d=>'['+[d,d,W-d,H-d].map(pt).join(' ')+']'
 const pages=n===2?'3 0 R 6 0 R':'3 0 R'
 const objects=[['<< /Type /Catalog /Pages 2 0 R >>'],['<< /Type /Pages /Count '+n+' /Kids ['+pages+'] >>']]
 for(let side=0;side<n;side++){
  const img=(side?custom?.back:custom?.canvas)||draw(i,j,true,side===1),x=img.width,y=img.height
  const ctx=img.getContext('2d'),src=ctx.getImageData(0,0,x,y).data
  img.width=1
  const rgb=new Uint8Array(x*y*3)
  const alpha=j===1||custom?.transparent?new Uint8Array(x*y):null
  if(alpha)for(let z=0;z<alpha.length;z++)alpha[z]=src[z*4+3]
  for(let z=0,p=0;z<src.length;z+=4){rgb[p++]=src[z];rgb[p++]=src[z+1];rgb[p++]=src[z+2]}
  const data=await new Response(new Blob([rgb]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer()
  const content=bytes('q '+(custom?.clip||'')+pt(W)+' 0 0 '+pt(H)+' 0 0 cm /Art Do Q\n')
  objects.push(['<< /Type /Page /Parent 2 0 R /MediaBox '+frame(0)+' /TrimBox '+frame(b)+' /BleedBox '+frame(0)+' /Resources << /XObject << /Art '+(4+3*side)+' 0 R >> >> /Contents '+(5+3*side)+' 0 R >>'],
   ['<< /Type /XObject /Subtype /Image /Width '+x+' /Height '+y+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length '+data.byteLength+' >>\nstream\n',data,'\nendstream'],
   ['<< /Length '+content.length+' >>\nstream\n',content,'endstream'])
  if(alpha){
   const mask=await new Response(new Blob([alpha]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer()
   objects[3][0]=objects[3][0].replace('/Subtype /Image','/Subtype /Image /SMask 6 0 R')
   objects.push(['<< /Type /XObject /Subtype /Image /Width '+x+' /Height '+y+' /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode /Length '+mask.byteLength+' >>\nstream\n',mask,'\nendstream'])
  }
 }
 objects.push(['<< /Creator (OpenAI Codex) /Keywords (AI generated, AIGC, '+id(i,j)+') >>'])
 const count=objects.length+1,parts=['%PDF-1.5\n%âãÏÓ\n']
 let offset=bytes(parts[0]).length,xref='xref\n0 '+count+'\n0000000000 65535 f \n'
 objects.forEach((arr,index)=>{
  xref+=String(offset).padStart(10,'0')+' 00000 n \n'
  const obj=new Blob([index+1+' 0 obj\n',...arr,'\nendobj\n']);offset+=obj.size;parts.push(obj)
 })
 return new Blob([...parts,xref+'trailer\n<< /Size '+count+' /Info '+objects.length+' 0 R /Root 1 0 R >>\nstartxref\n'+offset+'\n%%EOF\n'],{type:'application/pdf'})
}


// Export a tight, ink-free clipping path in PDF points. Use the same die as the canvas and plotter.
function finishedMagnet(i,shape,canvas){
 const [,w,h,path]=dies[shape]
 return printPDF(i,2,{canvas,w,h,b:0,transparent:true,clip:dieClip(path,h)})
}
function dieClip(path,height){
 // The four built-in dies use explicit absolute SVG commands. The arch uses a top semicircle.
 const tokens=path.match(/[A-Za-z]|-?\d+(?:\.\d+)?/g)
 let x=0,y=0,n=0
 const out=[],next=()=>Number(tokens[n++]),point=(a,b)=>pt(a)+' '+pt(height-b)
 function line(a,b,op='l'){out.push(point(a,b)+' '+op);x=a;y=b}
 function curve(a,b,c,d,u,v){
  out.push(point(a,b)+' '+point(c,d)+' '+point(u,v)+' c');x=u;y=v
 }
 while(n<tokens.length){
  switch(tokens[n++]){
   case 'M':line(next(),next(),'m');break
   case 'H':line(next(),y);break
   case 'V':line(x,next());break
   case 'C':curve(next(),next(),next(),next(),next(),next());break
   case 'Q':{
    const a=next(),b=next(),u=next(),v=next()
    curve((x+2*a)/3,(y+2*b)/3,(u+2*a)/3,(v+2*b)/3,u,v)
    break
   }
   case 'A':{
    const r=next(),ry=next(),angle=next(),large=next(),sweep=next(),u=next(),v=next()
    if(r!==ry||angle||large||sweep!==1||u-x!==2*r||v!==y)throw Error('此弧线暂不支持导出')
    const k=r*4*(Math.SQRT2-1)/3,cx=x+r,top=y-r
    curve(x,y-k,cx-k,top,cx,top)
    curve(cx+k,top,u,v-k,u,v)
    break
   }
   case 'Z':out.push('h');break
   default:throw Error('无法读取冰箱贴轮廓')
  }
 }
 return out.join('\n')+'\nW n\n'
}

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
