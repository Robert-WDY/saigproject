"use strict";
// PaddleOCR mobile DB detection + CTC recognition. Input never leaves this worker.
importScripts("vendor/ort.wasm.min.js","grid.js");
ort.env.wasm.wasmPaths=new URL("vendor/",location.href).href;
ort.env.wasm.numThreads=1;ort.env.wasm.simd=true;
let detector,recognizer,dict;
async function load(){
 if(recognizer)return;
 const model=async name=>{
  const url=new URL("vendor/ch_PP-OCRv4_"+name+"_infer.onnx",location.href).href;
  let cache,response;
  try{cache=await caches.open("changji-ppocr-v4-1");response=await cache.match(url)}catch{}
  if(!response){
   response=await fetch(url);if(!response.ok)throw Error('识别模型暂时无法载入，请重试');
   if(cache)cache.put(url,response.clone()).catch(()=>{})
  }
  try{return await ort.InferenceSession.create(new Uint8Array(await response.arrayBuffer()),{executionProviders:["wasm"]})}
  catch(e){if(cache)await cache.delete(url);throw e}
 };
 postMessage({stage:"首次载入本地识字模型，请稍候…"});
 dict=["",...(await (await fetch("vendor/ppocr_keys_v1.txt")).text()).trimEnd().split(/\r?\n/)," "];
 [detector,recognizer]=await Promise.all([model("det"),model("rec")]);
}
function canvas(w,h){
 const c=new OffscreenCanvas(w,h),ctx=c.getContext('2d',{willReadFrequently:true});
 ctx.fillStyle="white";ctx.fillRect(0,0,w,h);return ctx
}
function tensor(ctx,W,H,det=false){
 const n=W*H,v=new Float32Array(n*3),raw=ctx.getImageData(0,0,W,H).data;
 for(let c=0;c<3;c++){
  const avg=det?[.485,.456,.406][c]:.5,std=det?[.229,.224,.225][c]:.5;
  for(let i=0;i<n;i++)v[i+c*n]=(raw[i*4+2-c]/255-avg)/std
 }
 return new ort.Tensor('float32',v,[1,3,H,W])
}
async function run(model,ctx,w,h,det=false){
 const r=await model.run({[model.inputNames[0]]:tensor(ctx,w,h,det)});
 return r[model.outputNames[0]]
}
async function detect(image){
 const factor=Math.min(2,1600/Math.max(image.width,image.height));
 const w=Math.max(32,Math.round(image.width*factor/32)*32),h=Math.max(32,Math.round(image.height*factor/32)*32);
 const ctx=canvas(w,h);ctx.drawImage(image,0,0,w,h);
 const {data:d}=await run(detector,ctx,w,h,true),boxes=[],queue=new Int32Array(w*h);
 for(let k=0;k<d.length;k++){
  if(d[k]<.32)continue;
  let n=1,sum=0,x0=w,x1=0,y0=h,y1=0;queue[0]=k;
  for(let j=0;j<n;j++){
   const i=queue[j],x=i%w,y=(i/w)|0;
   x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
   for(const a of [i-1,i+1,i-w,i+w]){
    if(d[a]>.32){sum+=d[a];queue[n++]=a;d[a]=0}
   }
  }
  if(n<9||sum/n<.45||y1-y0<3||x1-x0<2)continue;
  let bw=x1-x0+1,bh=y1-y0+1,pad=Math.min(bh*.76,bw*bh/(bw+bh)*.72);
  boxes.push([Math.max(0,x0-pad)*image.width/w,Math.max(0,y0-pad)*image.height/h,(bw+2*pad)*image.width/w,(bh+2*pad)*image.height/h])
 }
 if(boxes.length>720)throw Error("本页文字块过多，请单独选取报价页");
 return boxes.sort((a,b)=>a[1]-b[1])
}
async function recognize(image,box){
 const [x,y,w,h]=box,W=Math.min(900,Math.max(16,Math.round(48*w/h))),ctx=canvas(W,48);
 ctx.drawImage(image,x,y,w,h,0,0,W,48);
 const {data,dims}=await run(recognizer,ctx,W,48);
 let last=0,text="",sum=0,cnt=0;
 for(let j=0;j<data.length;j+=dims[2]){
  let m=0;
  for(let i=1;i<dims[2];i++)if(data[j+i]>data[j+m])m=i;
  if(m&&m!==last){text+=dict[m]||"";sum+=data[j+m];cnt++}
  last=m
 }
 return {text:text.trim(),score:cnt?Math.round(sum*100/cnt):0,box:box.map(v=>Math.round(v))}
}
onmessage=async({data:{image,rects}})=>{
 try{
  await load();postMessage({stage:"定位表格内的文字和数字…"});
  let boxes=rects||await detect(image),cells=[];
  if(!rects&&boxes.filter(b=>b[3]>b[2]*1.7).length>=8&&boxes.filter(b=>b[2]>b[3]*1.7).length<3){
   postMessage({sideways:true,cells:[]});return
  }
  for(let i=0;i<boxes.length;i++){
   if(!(i%8))postMessage({stage:"正在识别 "+i+" / "+boxes.length+" 个区域"});
   const cell=await recognize(image,boxes[i]);if(cell.text)cells.push(cell)
  }
  if(!rects){
   for(const {cols,y,centers,radius,height} of bands(cells,image.width)){
    for(let j=0;j<3;j++)if(!cols[j]){
     const w=Math.min(radius[j]*1.6,height*(j?3.3:1.45)),h=height*1.22;
     const c=await recognize(image,[centers[j]-w/2,y-h/2,w,h]);
     if(asNum(c.text)&&c.score>=76)cells.push({...c,recovered:true})
    }
   }
  }
  postMessage({cells})
 }catch(e){postMessage({error:String(e.message||e).slice(0,230)})}
 finally{image.close()}
};
