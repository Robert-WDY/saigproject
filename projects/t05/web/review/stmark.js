'use strict';
const AI_LABEL='AI 生成效果示意 · 非实景照片';
// Single production path for both full-resolution preview and every download.
function tagAIImage(canvas,source='OpenAI ImageGen / 场记',quality=.93){
 const w=canvas.width,h=canvas.height,pen=canvas.getContext('2d');
 const size=Math.max(12,Math.round(w/57)),pad=Math.max(8,Math.round(size*.65));
 pen.save();pen.font='bold '+size+'px "Microsoft YaHei",sans-serif';
 const labelWidth=Math.ceil(pen.measureText(AI_LABEL).width)+pad*2;
 pen.fillStyle='rgba(9,23,37,.88)';pen.fillRect(w-labelWidth-pad,h-size-3*pad,labelWidth,size+2*pad);
 pen.fillStyle='#fff';pen.textBaseline='middle';pen.fillText(AI_LABEL,w-labelWidth,h-size*.5-2*pad);pen.restore();
 const meta='http://ns.adobe.com/xap/1.0/\0<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmp:CreatorTool="'+source+'" dc:title="'+AI_LABEL+'" dc:description="本图为 AI 生成效果示意，非实景照片" /></rdf:RDF></x:xmpmeta>';
 const segment=new TextEncoder().encode(meta),jpeg=Uint8Array.from(atob(canvas.toDataURL('image/jpeg',quality).split(',')[1]),c=>c.charCodeAt(0)),data=new Uint8Array(jpeg.length+segment.length+4);
 data.set([255,216,255,225,(segment.length+2)>>8,(segment.length+2)&255]);data.set(segment,6);data.set(jpeg.subarray(2),6+segment.length);
 let binary='';for(let i=0;i<data.length;i+=24000)binary+=String.fromCharCode(...data.subarray(i,i+24000));
 return 'data:image/jpeg;base64,'+btoa(binary)
}
async function markScene(raw,maxWidth=2000,source){
 const img=new Image();img.src=raw;await img.decode();
 const c=document.createElement('canvas');
 c.width=Math.min(img.naturalWidth,maxWidth);c.height=Math.round(c.width*img.naturalHeight/img.naturalWidth);
 c.getContext('2d').drawImage(img,0,0,c.width,c.height);
 return tagAIImage(c,source)
}
function verifiedScene(url){
 if(!url.startsWith('data:image/jpeg;base64,')||!new TextDecoder().decode(Uint8Array.from(atob(url.slice(23,23+864)),s=>s.charCodeAt(0))).includes(AI_LABEL))throw Error('缺少 AI 示意标识，已停止导出。');
 return url
}
