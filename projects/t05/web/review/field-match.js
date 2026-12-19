'use strict';
// DINOv2-small quantized. The worker receives pixels only, never a project or point ID.
importScripts('vendor/ort.wasm.min.js');
ort.env.wasm.wasmPaths=new URL('vendor/',location.href).href;
ort.env.wasm.numThreads=1;
ort.env.wasm.simd=true;
let session,cache;
async function encode(rgba){
 const size=224*224,pixels=new Float32Array(3*size);
 for(let i=0;i<size;i++)for(let c=0;c<3;c++)
  pixels[c*size+i]=(rgba[4*i+c]/255-[.485,.456,.406][c])/[.229,.224,.225][c];
 const out=await session.run({pixel_values:new ort.Tensor('float32',pixels,[1,3,224,224])});
 const f=out.last_hidden_state.data;
 if(f.length!==257*384)throw Error('模型输出不匹配');
 for(let i=0;i<f.length;i+=384){
  let n=0;for(let j=i;j<i+384;j++)n+=f[j]*f[j];
  n=Math.sqrt(n)||1;
  for(let j=i;j<i+384;j++)f[j]/=n;
 }
 return f
}
function compare(a,b){
 function dot(i,j){
  let val=0;for(let x=i*384,y=j*384,k=0;k<384;k++)val+=a[x+k]*b[y+k];return val
 }
 const A=new Float32Array(256).fill(-1),B=A.slice(),ai=[],bi=[];
 for(let i=0;i<256;i++)for(let j=0;j<256;j++){
  const d=dot(i+1,j+1);
  if(d>A[i]){A[i]=d;ai[i]=j}
  if(d>B[j]){B[j]=d;bi[j]=i}
 }
 let mutual=0,strong=0,dist=0,low=0;
 for(let i=0;i<256;i++){
  const j=ai[i];if(bi[j]!==i)continue;
  mutual++;dist+=((i>>4)-(j>>4))**2+(i%16-j%16)**2;
  if(A[i]>.55){strong++;if(i>=160&&j>=144)low++}
 }
 const mean=x=>x.reduce((s,v)=>s+v,0)/x.length;
 return {global:dot(0,0),a:mean(A),b:mean(B),top:mean(A.sort().slice(-12)),strong,low,rms:Math.sqrt(dist/(mutual||1))}
}
let chain=Promise.resolve();
onmessage=({data:{id,ref,shot}})=>{
 chain=chain.then(async()=>{
  if(!session)session=await ort.InferenceSession.create('vendor/dino-small-q.onnx',{executionProviders:['wasm']});
  if(!cache||!ref.every((v,i)=>cache.ref[i]===v))cache={ref,f:await encode(ref)};
  const result=shot?compare(cache.f,await encode(shot)):null;
  postMessage({id,result})
 }).catch(err=>postMessage({id,error:String(err)}))
};