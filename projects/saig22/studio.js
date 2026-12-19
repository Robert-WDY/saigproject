const $=s=>document.querySelector(s)
let theme='黎黄陂路',pick=0,busy=false,timer
const sizeLabel=j=>items[j][2]+' × '+items[j][3]+' mm'
const desc=j=>sizeLabel(j)+(j===3?' · 方形母版':' · 单边出血 '+items[j][4]+' mm')
function generate(name){
 name=name.trim()
 if(!/^[一-鿿a-zA-Z0-9][一-鿿a-zA-Z0-9 ·]{0,11}$/.test(name)){const i=$('input');i.setCustomValidity('请用 1–12 个汉字、字母或数字开头，可含空格或间隔号');i.reportValidity();return}
 theme=name;show(0)
}
function show(view,k=pick){
 if(!busy)$('#status').textContent=''
 pick=k
 document.querySelectorAll('nav button').forEach((b,n)=>b.classList.toggle('active',view===n))
 const top=(title,sub,tools)=>'<div class="row"><div><span class="kicker">HANKOU　 /　 '+['DESIGN STUDIO','COLLECTION　0'+(k+1),'PRINT FILES','SOURCE INDEX'][view]+'</span><h1>'+title+'</h1><p>'+sub+'</p></div>'+tools+'</div>'
 let html=''
 if(!view){
  html=top(theme+' · 老街三帖','选一张图案，看看它印在明信片、帆布袋和冰箱贴上的样子。',`<div class="editor"><form onsubmit="generate(this.elements[0].value);return false"><input aria-label="文创主题" required oninput="this.setCustomValidity('')" value="${theme}"><button class="primary">生成三套　→</button></form><div class="suggest">换个主题 ${['黎黄陂路','巴公房子','汉口江滩','梧桐秋色'].map(v=>`<button onclick="generate('${v}')">${v}</button>`).join('')}</div></div>`)
  html+='<div class="grid">'+names.map((name,i)=>`<button class="work" onclick="show(1,${i})"><div class="art"></div><div class="label"><h2><i>0${i+1}</i>${name}</h2><b>↗</b></div><p>${notes[i]}</p></button>`).join('')+'</div>'
 }else if(view===1){
  html=top(theme+' · '+names[k],'点击产品放大看稿。帆布袋标注印花区尺寸，效果图仅供参考。','<div class="tabs">'+names.map((n,i)=>`<button class="${k===i?'active':''}" onclick="show(1,${i})">${n}</button>`).join('')+'</div>')
  html+='<div class="grid">'+items.slice(0,3).map(([p],j)=>`<div><button class="work" aria-label="放大${p}" onclick="zoom(${k},${j})"><div class="scene"><div class="sample s${j}"></div></div></button><div class="label"><h2>${p}</h2><button class="down export" onclick="output(${k},${j})">↓ PDF</button></div><p>${desc(j)}</p></div>`).join('')+'</div><div class="label"><button class="outline" onclick="zoom('+k+',3)">查看方形母版</button><button class="down" onclick="show(2)">检查全部尺寸 →</button></div>'
 }else if(view===2){
  html=top(theme+' · 九份印刷稿','毫米制 · RGB 无损图像 ≥ 320 ppi · 另加 12 mm 工单边。按 100% 输出，沿裁切线取成品。','<button class="outline" onclick="show(3)">查看素材来源 →</button>')
  html+='<div class="scroll"><table><tr><th>文件</th><th>系列</th><th>产品</th><th>裁切尺寸</th><th>单边出血</th><th>含出血尺寸</th><th>工艺建议</th><th>下载</th></tr>'
  names.forEach((n,i)=>items.slice(0,3).forEach(([p,,w,h,b,m],j)=>html+=`<tr><td><button onclick="zoom(${i},${j})">${id(i,j)} ↗</button></td><td>${n}</td><td>${p}</td><td>${w} × ${h}</td><td>${b}</td><td>${w+2*b} × ${h+2*b}</td><td>${m}</td><td><button class="down export" onclick="output(${i},${j})">↓ PDF</button></td></tr>`))
  html+='</table></div><br><p>帆布袋按印花区域制作。本套规格为建议值，送印前请与打样商确认材料、色样和裁切公差。</p>'
 }else{
  html=top(theme+' · 素材来源','三张母版与九款产品逐份登记。下载 CSV 查看文件名、生成方式、规格、标识和排字信息。','<button class="outline" onclick="save(ledger(theme),theme+\'素材来源.csv\')">↓　素材来源 CSV</button>')
  html+='<div class="grid">'+names.map((v,i)=>`<div><button class="work" onclick="zoom(${i},3)"><div class="art"></div><div class="label"><h2>${v} ↗</h2><small>HK-0${i+1}</small></div></button><p>art.js　/　draw()　/　k = ${i}　·　AI 生成</p></div>`).join('')+'</div><div class="source"><h2>图形与文字</h2><p>OpenAI Codex 为本单编写几何绘图程序，未使用外部图片。主题选择配色并调整窗景、叶序和落日位置。画面右上保留 AI 生成标识。排字使用浏览器本机字体并随画面转成像素。历史街区仅取砖拱、树叶和渡船等局部意象。</p></div>'
 }
 $('main').innerHTML=html
 document.querySelectorAll('.art').forEach((el,i)=>el.append(draw(theme,i,3,155)))
 document.querySelectorAll('.sample').forEach((el,j)=>el.append(draw(theme,k,j,Math.ceil(23000/items[j][2]))))
 lock(busy);window.scrollTo(0,0)
}
function zoom(k,j){
 $('#caption').textContent=names[k]+' · '+items[j][0];$('#info').textContent=desc(j)
 $('#large').replaceChildren(draw(theme,k,j,Math.ceil(32000/items[j][2])))
 $('#single').onclick=()=>{$('dialog').close();output(k,j)}
 $('dialog').showModal()
}
function lock(v){
 busy=v;document.querySelectorAll('.export,form button,.suggest button,input').forEach(el=>el.disabled=v)
}
async function output(k,j){
 if(busy)return
 const topic=theme,all=k===undefined
 if(!all&&$('dialog').open)$('dialog').close()
 clearTimeout(timer);lock(true)
 try{
  if(!window.CompressionStream)throw Error('请用新版 Chrome 或 Edge 打开')
  const files=[]
  for(const i of all?[0,1,2]:[k])for(const p of all?[3,0,1,2]:[j]){
   $('#status').textContent='正在制作 '+topic+'　'+(files.length+1)+' / '+(all?12:1)
   await new Promise(r=>setTimeout(r,25))
   files.push([filename(i,p),await makePDF(topic,i,p)])
  }
  if(all){
   files.push(['素材来源.csv',ledger(topic)])
   save(await zip(files),'沿街散步-'+topic+'.zip')
  }else save(files[0][1],topic+'-'+files[0][0].split('/')[1])
  $('#status').textContent='已生成 '+topic+(all?' · 12 份 PDF 和素材来源表':' · '+items[j][0]+' PDF')+'，请查看下载记录'
 }catch(err){$('#status').textContent='导出失败，请重试或单份下载。'+err.message}
 finally{lock(false);timer=setTimeout(()=>$('#status').textContent='',6500)}
}
show(0)
