'use strict';
// Each page is drawn locally, keeping enterprise names and interview data off the server.
function drawPages(entry){
 if(entry.body.r.agent)return openPDF(entry);
 const {sample:id,body:{r,answers,parent,changes}}=entry;
 const pages=[], ink='#161616',green='#161616',muted='#555555',mint='#f1f1f1';
 let c,g,y;
 function rect(x,Y,w,h,color){g.fillStyle=color;g.fillRect(x,Y,w,h)}
 function write(s,x,Y,size=16,color=ink,weight=400,max=682){
   g.font=weight+' '+size+'px "Microsoft YaHei","PingFang SC",sans-serif';g.fillStyle=color;
   let line='',pos=Y;
   // Keep amounts intact and avoid starting lines with closing punctuation.
   for(const ch of s.match(/(?:¥?[0-9]+(?:[,\.][0-9]+)*%?(?:–¥?[0-9,]+)?|[A-Za-z]{2,14}|.)[。，、！？：”）]*/gu)||[]){
     if(line&&g.measureText(line+ch).width>max){g.fillText(line,x,pos);line='';pos+=Math.ceil(size*1.6)}
     line+=ch;
   }
   g.fillText(line,x,pos);return pos+Math.ceil(size*1.6);
 }
 function begin(i){
   c=document.createElement('canvas');c.width=1588;c.height=2246;g=c.getContext('2d');g.scale(2,2);g.textBaseline='top';
   rect(0,0,794,1123,'white');rect(0,0,794,10,green);
   write('问策   /   企业 AI 转型快速诊断',56,40,18,green,700);
   write(id>=0?'虚构样例 0'+(id+1):r.web?'联网检索报告':r.localOnly?'本地试算 · 未联网':'企业访谈报告',590,42,15,muted);
   rect(56,1052,682,1,'#cecece');write(entry.id+'    /    '+r.version,56,1070,14,muted);
   write('0'+(pages.length+1)+'    /    '+(r.brief?'05':r.refs?'04':'03'),661,1070,14,green,600);
 }
 function end(){pages.push(c.toDataURL('image/jpeg',.96).split(',')[1]);c.width=0}
 if(r.decision&&r.story){
   begin(0);
   const a=r.decision,b=r.brief;
   y=write(r.name+'    /    '+a.status,56,88,16,muted,600);
   y=write(a.title,56,y+12,27,ink,700);
   y=write(r.story.context,56,y+6,16,muted);
   rect(56,y+13,682,65,ink);
   write(a.cost,71,y+32,20,'white',650);
   write(a.terms,341,y+35,14,'white',400,375);
   y=write('今天就能试',56,y+97,18,ink,700);
   y=write(a.action+a.boundary,56,y+4,16);
   y=write('现在先别做',56,y+11,18,ink,700);
   y=write(a.avoid,56,y+4,16);
   y=write('什么时候值得花钱',56,y+11,18,ink,700);
   y=write(a.gate,56,y+4,16);
   y=write('如果定制   /   '+r.first.title+'   ·   '+b.effort,56,y+14,16,muted,600);
   y=write(price(r.first)+'   ·   '+span(r.first),56,y+3,21,ink,700);
   y=write(fundOrigin(entry.body)+'。'+a.limit,56,y+5,15);
   y=write(a.reason,56,y+4,15,muted);
   y=write('模拟例子    '+b.example,56,y+9,14,muted);
   y=write('依据    '+basisId(r,r.first)+'   ·   访谈与定制估算见第 3–4 页，方法出处见第 5 页。',56,y+9,14,muted);
   end();
 }else if(r.story){
   begin(0);
   const b=r.brief,s=r.story;
   y=write(r.name+'    /    先试这一件事',56,90,16,muted,600);
   y=write(b.title,56,y+12,b.title.length>40?21:27,ink,700);
   y=write(s.context,56,y+7,17,muted);
   y=write('今天怎么试',56,y+17,19,ink,700);
   y=write(b.step,56,y+5,17);
   y+=13;
   rect(56,y,682,128,mint);
   write('举个例子    /    模拟数据',74,y+13,15,muted,600);
   write(b.example,74,y+41,16,ink,400,640);
   y=write('怎样才值得继续',56,y+148,19,ink,700);
   y=write(b.gate,56,y+5,17);
   y=write(s.start,56,y+6,15,muted);
   y+=18;
   rect(56,y,682,92,ink);
   write('开发'+r.first.title+'   /   '+b.effort,75,y+15,15,'white',500);
   write(price(r.first)+'     ·     '+span(r.first),75,y+43,23,'white',650);
   y=write(s.alternative,56,y+106,16,ink);
   if(b.estimated)y=write(r.advice,56,y+4,14,muted);
   if(r.web){
     y=write('依据    /    '+factName(r.first.fact)+'  +  W'+(r.first.ref+1)+'   ·   第 5 页可查看原文',56,y+14,14,muted);
     if(y<966)y=write(r.first.why,56,y+4,15,muted);
   }else{
     y=write('做法依据    /    R'+(s.method.id+1)+'    '+s.method.title+'   ·   第 5 页可查看原文',56,y+15,14,muted);
     if(y<965)y=write(s.method.note,56,y+5,15,muted);
   }
   end();
 }else if(r.brief){
   begin(0);
   const b=r.brief;
   y=write(r.name+'   /   建议先试这件事',56,105,17,green,600);
   y=write(b.title,56,y+19,30,ink,700);
   y=write(b.step,56,y+10,19,muted);
   rect(56,y+17,682,148,mint);
   write('试做示例   /   模拟数据',76,y+38,16,green,600);
   write(b.example,76,y+73,17,ink,400,640);
   y=write('怎样才值得继续',56,y+199,20,green,700);
   y=write(b.gate,56,y+5,17,ink);
   rect(56,y+16,682,108,green);
   write('若开发'+r.first.title+'   /   '+b.effort,76,y+36,16,'white',500);
   write(price(r.first)+'     ·     '+span(r.first),76,y+68,24,'#ffffff',650);
   y=write(r.advice,56,y+153,16,muted);
   y=write(b.origin+'。详见后页工作量及参考资料。',56,y+12,15,green);
   end();
 }
 begin(1);
 y=write(r.name,56,88,26,ink,700);
 rect(56,146,682,99,green);
 for(const [i,label,val] of [[0,r.decision?'定制备选':'建议先试点',r.first.title],[1,'首项工期',span(r.first)],[2,'首项预算',price(r.first)]]){
   write(label,77+i*218,167,14,'#eeeeee');write(val,77+i*218,194,19,'#ffffff',650);
 }
 write(r.decision?'验证通过后再考虑定制，后两项按需选择':r.story?'先做第一项，其他两项看需要再加':'现状与实施前提',56,274,20,green,700);
 y=write(r.overview,56,310,16,muted);y=write(r.story?'现状见第 4 页 Q1–Q6。岗位、试做方法和验收为建议，参考资料见第 5 页。':r.advice,56,y+4,16,muted);
 y=Math.max(y+16,435);
 r.plans.forEach((p,k)=>{
   rect(56,y,682,38,mint);
   write('0'+(k+1)+'   '+p.title+'   /   '+p.owner+(r.story?'   ['+(r.web?'W':'R')+(p.ref+1)+']':''),67,y+9,16,green,700);
   write(span(p)+'     '+price(p),423,y+10,15,green,600);
   y+=51;
   for(const [key,text] of [['资料',p.input],['流程',p.flow],['验收',p.test]]){
     write(key,56,y,15,ink,650);y=write(text,110,y,15,muted,400,625)+4;
   }
   y+=10;
 });
 end();begin(2);
 write('试点顺序与预算依据',56,92,27,ink,700);
 write(r.name,56,140,16,muted);
 rect(56,192,682,69,green);
 write('三项合计',73,215,19,'white',650);write(span(r.total),252,215,19,'white',650);write(price(r.total),478,215,20,'#ffffff',650);
 write('01   从第一项开始',56,296,19,green,700);
 y=write(r.story?r.first.start+(r.first.start.length<57?'确认第一项能用后，再决定是否追加预算。':''):r.first.owner+'先准备试点资料。'+r.first.start+'首项通过验收后，再决定是否追加另外两项。',56,335,16,muted);
 write('02   一次性准备   /   '+r.extra+' 人日，计入首项',56,413,19,green,700);
 r.setup.forEach(([s,v],i)=>write(s+' = '+v+' 人日',56+i%2*337,455+Math.floor(i/2)*34,16,muted));
 write('03   各项工作量   /   单位为人日',56,551,19,green,700);
 ['智能体','设计','开发','验收','准备','合计范围'].forEach((s,i)=>write(s,[65,267,352,437,522,623][i],596,15,muted));
 r.plans.forEach((p,k)=>{
   rect(56,621+k*48,682,44,mint);
   [p.title,...p.parts,k?0:r.extra,p.days+'–'+p.high].forEach((s,i)=>write(String(s),[65,272,357,442,527,626][i],635+k*48,16,ink,600));
 });
 y=write('各项工时是项目假设。上限另留 25% 的联调时间，分别向上取整再相加。',56,784,15,muted);
 if(r.story)y=write(altMath(r),56,y+5,14,ink);
 y=write(r.rates,56,y+7,15,muted);
 y=write(r.scope,56,y+7,15,muted);
 y=write(r.risk,56,y+7,14,green,600);end();
 begin(3);
 write('报告溯源',56,86,26,ink,700);
 write(id<0?stamp(entry.created)+' 北京时间':'虚构企业 · 预设输入',441,93,15,muted);
 y=write('报告编号 '+entry.id+'    /    规则版本 '+r.version,56,133,15,green,600);
 if(parent)y=write('上版 '+parent+'    /    '+(changes.length?'改动项 '+changes.map(s=>s.split(' · ')[0]).join('、'):'内容未变'),56,y+3,14,muted);
 y+=14;
 for(const [k,a] of answers.entries()){
   rect(56,y,682,36,k%2? 'white':mint);
   write('Q'+(k+1)+'   '+a.label,66,y+10,15,green,600);
   write(a.value,207,y+10,14,ink,600,356);
   write(a.source.turn?'对话第 '+a.source.turn+' 轮':a.source.type,578,y+10,14,muted);
   y+=37;
 }
 if(r.decision)y=write(fundOrigin(entry.body)+'。试错预算不参与定价。初步判断按访谈与首项估算作出。',56,y+7,14,muted);
 const models=[...new Set(answers.map(a=>a.source.model).filter(Boolean))];
 if(models.length)y=write('识别模型 '+models.join('、')+'。可在历史记录及下载的溯源清单中核对访谈原话。',56,y+10,14,muted);
 y=write('推荐依据',56,y+18,18,green,700);
 y=write(r.basis,56,y+4,14,muted);
 for(const p of r.plans)y=write(p.title+' · '+p.why,56,y+4,14,ink);
 y=write('准备工作量来源',56,y+15,18,green,700);
 y=write(costOrigin(entry),56,y+4,14,muted);
 y=write(r.refs?'工作量与验收门槛是项目假设，日费折算见 R6。访谈信息由填写者确认。':'行业排序、工时和日费均为规则假设，未查询外部报价。访谈内容由填写者确认。',56,y+8,14,muted);
 if(entry.hash)y=write('SHA-256   '+entry.hash,56,y+8,13,green);
 end();
 if(r.web){
   begin(4);pages.links=[];
   const w=r.web,cut=(s,n)=>s.length>n?s.slice(0,n-1)+'…':s;
   write('逐项核对访谈与网上原文',56,88,25,ink,700);
   y=write(stamp(w.at)+' 北京时间    /    '+w.model+'    /    '+w.mode+'，读到 '+w.read+' 份资料，引用 '+w.sources.length+' 份',56,136,14,muted);
   y=write('检索词　'+w.queries.join('  ·  '),56,y+5,14,muted);
   y=write('点击标题查原文。摘录仅说明可参考的方法，应用理由是 AI 判断，须由企业核实。',56,y+5,14,muted);
   for(const [i,p] of r.plans.entries()){
      const doc=w.sources[p.ref];
      const fact=factText(entry.body,p.fact)||'';
      const info=p.fact.startsWith('Q')?fact:(typeof publicTerms!=='undefined'?publicTerms.filter(t=>fact.includes(t)&&!publicTerms.some(u=>t!==u&&u.includes(t)&&fact.includes(u))).slice(0,4).join('、'):fact.slice(0,16));
      y=write('0'+(i+1)+'　'+p.title+'    /    '+factName(p.fact)+(info?'　'+cut(info,16):''),56,y+15,16,ink,700);
      rect(56,y,682,35,mint);
      if(publicUrl(doc.url))pages.links.push({y,url:doc.url});
      write('W'+(p.ref+1)+'   '+doc.site+'   /   '+cut(doc.title,31)+'   ↗',68,y+9,14,ink,650);
      y=write('摘录　'+p.quote,64,y+42,p.quote.length>110?12:14,muted,400,659);
      y=write('应用　'+p.why,64,y+3,14,ink,400,659);
      y=write('待核　'+scopeNote(p),64,y+2,13,muted,400,659);
   }
   y+=16;rect(56,y,682,35,mint);pages.links.push({y,url:referenceBook[5][2]});
   write('R6   费用依据    /    '+referenceBook[5][0]+'   ↗',68,y+9,14,ink,650);
   y=write('第 13 页表 4.7 武汉行与第 14 页表注。工时按项目假设估算，复算见本报告第 3 页。',56,y+44,14,muted);
   end();
 }else if(r.reading){
   begin(4);pages.links=[];
   write('这些建议从哪里来',56,87,26,ink,700);
   y=write('点击标题打开原文。案例仅说明做法，实际效果要用自己的资料验证。',56,136,16,muted);
   const gap=r.reading.length<=6?24:10;
   for(const row of r.reading){
     y+=gap;
     rect(56,y,682,35,mint);
     const ref=referenceBook[row.id];
     if(Number.isInteger(row.id)&&Array.isArray(ref)&&ref[2]===row.url)pages.links.push({y,url:ref[2]});
     write('R'+(Number(row.id)+1)+'   '+row.role+'    /    '+row.title+'  ↗',68,y+9,15,ink,650);
     y=write(row.note,68,y+42,15,muted,400,655);
   }
   y=write('资料按本次条件从问策资料库选取。产品文档供核对方法，使用任何服务前需另行确认权限。',56,y+15,14,muted);
   end();
 }else if(r.refs){
   begin(4);pages.links=[];
   write('试点决策与外部来源',56,88,26,ink,700);
   y=write(r.reason,56,142,16,muted);
   y=write('先看这三个验收指标',56,y+15,18,green,700);
   for(const [k,p] of r.plans.entries()){
     y=write('0'+(k+1)+'  '+p.title+'  [R'+(p.ref+1)+']  ·  '+p.test,56,y+5,14,ink);
   }
   y=write('来源与适用范围   /   点击标题查阅原文',56,y+20,18,green,700);
   for(const i of r.refs){
     const [title,note,url]=referenceBook[i];
     y+=12;
     rect(56,y,682,35,mint);pages.links.push({y,url});
     write('[R'+(i+1)+']   '+title+'   ↗',68,y+9,15,green,650);
     y=write(note,56,y+44,14,muted);
   }
   y=write('技术资料用于说明方法，不代表已采购产品或获准上云。费率为武汉地区开发参考值，实际合同需另行询价。',56,y+16,14,muted);
   end();
 }
 return pages;
}
// Minimal PDF container. JPEG bytes remain binary, with byte-accurate cross references.
function makePDF(pages){
 const chunks=[],offsets=[0];let length=0;
 function push(s){chunks.push(s);length+=s.length}
 function obj(i,s,bytes){offsets[i]=length;push(i+' 0 obj\n'+s+'\n');if(bytes){push('stream\n');push(bytes);push('\nendstream\n')}push('endobj\n')}
 push('%PDF-1.4\n');obj(1,'<< /Type /Catalog /Pages 2 0 R >>');obj(2,'<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,k)=>(3+3*k)+' 0 R').join(' ')+'] >>');
 pages.forEach((data,k)=>{
   const i=3+3*k,cmd='q 595 0 0 842 0 0 cm /P Do Q',image=Uint8Array.from(atob(data),ch=>ch.charCodeAt(0));
   const pageLinks=pages.linkSets?.[k]||(k===pages.length-1?pages.links:null);
   const links=pageLinks?.length?' /Annots ['+pageLinks.map(({y,url})=>'<< /Type /Annot /Subtype /Link /Rect [42 '+Math.floor(842-(y+35)*.75)+' 553 '+Math.ceil(842-y*.75)+'] /Border [0 0 0] /A << /S /URI /URI ('+new URL(url).href+') >> >>').join(' ')+'] ':'';
   obj(i,'<< /Type /Page /Parent 2 0 R '+links+' /MediaBox [0 0 595 842] /Resources << /XObject << /P '+(i+2)+' 0 R >> >> /Contents '+(i+1)+' 0 R >>');
   obj(i+1,'<< /Length '+cmd.length+' >>',cmd);
   obj(i+2,'<< /Type /XObject /Subtype /Image /Width 1588 /Height 2246 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+image.length+' >>',image);
 });
 const start=length;push('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
 offsets.slice(1).forEach(v=>push(String(v).padStart(10,'0')+' 00000 n \n'));
 push('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n');
 return new Blob(chunks,{type:'application/pdf'});
}
function downloadPDF(entry){
 const r=entry.body.r;
 const a=document.createElement('a');a.href=URL.createObjectURL(makePDF(drawPages(entry)));a.download=r.name+'-AI转型诊断'+(entry.sample<0?'-'+entry.id:'')+'.pdf';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
