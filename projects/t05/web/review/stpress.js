'use strict';
// Browser bridge: only the bundled source runs. No workbook or image data becomes code.
let mpReady=null;
async function localPress(){
 if(!mpReady)mpReady=printInterpreter().then(py=>{
  py.runPython('_IN_BROWSER=True\n'+printSource);
  py.FS.writeFile('/glyphs.json',JSON.stringify(glyphs));
  py.runPython('with open("/glyphs.json") as f:\n    press_glyphs=json.load(f)\n');
  return py
 });
 return mpReady
}
function pressJob(m){
 return {...m,bottom:m.id==='M05'&&isA()?100:0,filename:filename(m),pages:Array.from({length:m.sides},(_,i)=>artOps(m,i===1))}
}
async function pixelsFor(m,pic){
 const src=await bitmap(pic.url),padX=Math.ceil(pic.width*m.b/m.w),padY=Math.ceil(pic.height*m.b/m.h);
 const c=document.createElement('canvas');c.width=pic.width+2*padX;c.height=pic.height+2*padY;
 if(c.width*c.height>55000000)throw Error('单幅位图过大，建议使用下载包内 Python 的 --replace 在本机出稿。');
 const pen=c.getContext('2d',{willReadFrequently:true});
 pen.fillStyle='white';pen.fillRect(0,0,c.width,c.height);
 pen.drawImage(src,padX,padY);
 if(m.id!=='M01')for(const side of [0,1]){
  pen.drawImage(c,padX,padY+side*(pic.height-1),pic.width,1,padX,side*(pic.height+padY),pic.width,padY);
  pen.drawImage(c,padX+side*(pic.width-1),0,1,c.height,side*(pic.width+padX),0,padX,c.height)
 }
 // Stream strips into a lossless Flate stream instead of keeping a second full bitmap.
 const chunks=[],def=new fflate.Zlib({level:5},chunk=>chunks.push(chunk));let total=0;
 for(let top=0;top<c.height;top+=64){
  const rows=Math.min(64,c.height-top),data=pen.getImageData(0,top,c.width,rows).data;
  const rgb=new Uint8Array(rows*c.width*3);
  for(let i=0,j=0;i<data.length;i+=4){rgb[j++]=data[i];rgb[j++]=data[i+1];rgb[j++]=data[i+2]}
  def.push(rgb,top+rows===c.height)
 }
 const bytes=new Uint8Array(chunks.reduce((a,c)=>a+c.length,0));
 for(const part of chunks){bytes.set(part,total);total+=part.length}
 const meta={width:c.width,height:c.height,px:pic.width,py:pic.height,safe:!!pic.safe,length:total};
 c.width=c.height=1;return {meta,bytes}
}
async function makePDF(m,jobs=null,filesOut=null){
 const check=checkArt(m);
 if(!check.ok)throw Error(m.id+' 未通过印前检查 · '+check.status);
 const job=pressJob(m),pic=artFiles[m.id],py=await localPress();
 const pixels=pic?await pixelsFor(m,pic):null;
 if(pixels)job.pixel=pixels.meta;
 try{
  if(pixels)py.FS.writeFile('/rgb.z',pixels.bytes);
  py.FS.writeFile('/input.json',JSON.stringify(job));
  py.runPython('browser_run()');
  const pdf=py.FS.readFile('/print.pdf');
  if(jobs)jobs.push(job);
  if(filesOut&&pixels)filesOut['本机Python/'+m.id+'.rgb.z']=pixels.bytes;
  return pdf
 }finally{
  for(const path of ['/input.json','/rgb.z','/print.pdf'])try{py.FS.unlink(path)}catch{}
  py.runPython('gc.collect()')
 }
}
function pythonFiles(out,jobs){
 out['本机Python/print_local.py']=printSource;
 out['本机Python/jobs.json']=JSON.stringify({version:1,jobs,glyphs});
 out['本机Python/说明.txt']='\ufeffPython 3 本地出稿\n在此目录打开终端，运行 python print_local.py 。默认矢量任务和包内已嵌入的位图无需第三方依赖，输出到 Python印刷结果。单独替换位图需安装 Pillow。\n测试低清可用 python print_local.py --only M10 --replace M10 ../低清与高清/M10_lowres_trap.png\n同尺寸高清对照文件为 M10_highres.png。M05 换稿必须人工核实底部 100 mm，确认后加 --bottom-safe。双面换稿目前两面相同。仅使用自己导出的任务文件。\n';
 out['本机Python/OFL.txt']=fontNotice
}
async function runPrintAction(fn){
 const main=$('main');
 if(main.inert)return;
 main.inert=true;
 try{await fn()}finally{main.inert=false}
}
