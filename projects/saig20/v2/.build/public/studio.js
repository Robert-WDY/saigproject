'use strict';
const $=id=>document.getElementById(id), one=s=>document.querySelector(s)
const can=one('canvas'), brief=$('brief'), nameBox=$('headline'), code=$('code')
let picked,asset,version=0,timer,lastJob,busy=false,ownerVersion=0,previous=''
const catalog=[
  {
    "id": "bowl",
    "name": "整碗面",
    "shot": "从上向下拍，保留完整碗沿。",
    "tags": "整碗|全貌|俯拍|俯视|正上方|桌面|一碗",
    "traits": "素白深碗，浅色略粗的面，棕金色细粒鱼籽炸酱覆盖在面上，切碎的青白葱花，碗边一侧有一小堆橄榄绿色短豆角段。"
  },
  {
    "id": "lift",
    "name": "挑起面",
    "shot": "木筷挑起挂着细粒鱼籽的面条，侧面近景。",
    "tags": "筷|挑|拌面|提起|挂酱|夹起|拉起|热气",
    "traits": "素白深碗，浅色略粗的面，棕金色细粒鱼籽炸酱覆盖在面上，切碎的青白葱花，碗边一侧有一小堆橄榄绿色短豆角段。"
  },
  {
    "id": "roe",
    "name": "一勺鱼籽",
    "shot": "勺中鱼籽酱特写，颗粒分明，白面和葱花在后景。",
    "tags": "勺|微距|颗粒|特写|细节|放大|鱼籽酱",
    "traits": "素白深碗，浅色略粗的面，棕金色细粒鱼籽炸酱覆盖在面上，切碎的青白葱花，碗边一侧有一小堆橄榄绿色短豆角段。"
  },
  {
    "id": "shop",
    "name": "街边门头",
    "shot": "正面略带侧角，日常街景，保持双开间。",
    "tags": "门头|门脸|店铺|外观|街景|巷子|招牌|外立面|门店|街边|门口|店面|临街|外景|店外|橱窗|蒸笼",
    "traits": "灰石立柱、黑底招牌，右侧红字、左侧浅色字，写陶仙居。白色波边雨篷，玻璃折门，金属台、竹蒸笼、小塑料凳。"
  }
]
,pal=[['#b32117','#fff2d4'],['#142f50','#ffedcc'],['#fff2d4','#8c1f15'],['#184237','#fff2d4']]
const sample=['雨天的陶仙居街边门头，青石地面有微弱倒影，藏青蓝配色，竖版海报','一勺鱼籽酱特写，自然光，米白色方图','筷子挑起面条，深绿色背景，暖光，拍出热气','暖色晨光，俯拍一碗鱼籽炸酱面，红底小红书封面']
let draft=null
function note(t){$('state').textContent=t}
function preview(){if(innerWidth<=820)one('aside').scrollIntoView({behavior:'smooth',block:'start'})}
function match(){
 const s=brief.value.replace(/(?:不要|去掉|不拍|不想要|别拍|不画|不出现)(门头|门店|店面|筷子|挑面|葱花|勺子|特写)/g,'')
 const refs=catalog.filter(r=>RegExp(r.tags).test(s))
 return refs.find(r=>r.id==='shop')||refs.find(r=>r.id==='lift')||refs.find(r=>r.id==='roe')||catalog[0]
}
function style(){
 const s=brief.value
 $('color').selectedIndex=/蓝|藏青/.test(s)?1:/米白|白底|奶油/.test(s)?2:/绿/.test(s)?3:0
 $('format').selectedIndex=/方图|方形|1[:：]1/.test(s)?1:/海报|A2/i.test(s)?2:0
 const title=s.match(/(?:标题|题目|写上)(?:为|是|叫|用|[:：])?\s*[「“"]([^「”」"]{1,12})[」”"]/)
 nameBox.value=title?title[1]:picked.id==='shop'?'陶仙居，过早啦':picked.id==='lift'?'趁热拌':picked.id==='roe'?'一勺鱼籽酱':'鱼籽炸酱面'
}
function drawable(img,raw){
 const c=raw?document.createElement('canvas'):can
 c.width=raw?img.naturalWidth:1080
 c.height=raw?img.naturalHeight:[1440,1080,1527][$('format').selectedIndex]
 const w=c.width,h=c.height,g=c.getContext('2d'),[bg,fg]=pal[$('color').selectedIndex]
 const text=(v,x,y,size,weight=700,family='sans-serif',align='left')=>{g.fillStyle=fg;g.font=weight+' '+size+'px "Noto Sans SC","Microsoft YaHei",'+family;g.textAlign=align;g.fillText(v,x,y)}
 if(raw){
  g.drawImage(img,0,0)
  const fs=Math.max(15,Math.round(Math.min(w,h)*.031))
  g.fillStyle='#1b1715';g.fillRect(w-7.9*fs,h-2.45*fs,7.3*fs,1.85*fs)
  g.fillStyle='white';g.font='600 '+fs+'px sans-serif';g.textAlign='right';g.fillText('AI 生成示意图',w-fs,h-1.18*fs)
 }else{
  g.fillStyle=bg;g.fillRect(0,0,w,h)
  let y=h===1080?266:h===1440?254:319,dh=h-y-116,scale=Math.max(w/img.width,dh/img.height)
  g.drawImage(img,(img.width-w/scale)/2,(img.height-dh/scale)/2,w/scale,dh/scale,0,y,w,dh)
  text('陶 仙 居',62,87,46,900);text('武 汉 过 早',1015,86,34,650,'sans-serif','right')
  const title=nameBox.value.trim()||'陶仙居'
  g.font='900 100px "Noto Serif SC","SimSun",serif'
  const fs=Math.min(y<300?110:135,96000/g.measureText(title).width)
  g.font='900 '+fs+'px "Noto Serif SC","SimSun",serif';g.textAlign='center';g.fillText(title,540,110+(y-110)/2+fs*.32,962)
  text(picked.id==='shop'?'陶仙居  /  武汉':'陶仙居  /  鱼籽炸酱面',56,h-44,36)
  text('AI 生成示意图',1023,h-44,33,550,'sans-serif','right')
  $('size').textContent=w+' × '+h
 }
 return c
}
function draw(){if(asset)drawable(asset,false)}
async function loadAsset(src,label){
 const ver=++version
 asset=null;can.getContext('2d').clearRect(0,0,can.width,can.height)
 $('save').disabled=$('raw').disabled=true
 const im=new Image();im.src=src
 try{await im.decode();if(ver!==version)return
 asset=im;$('origin').textContent=label;draw();$('save').disabled=$('raw').disabled=false
 }catch{note('图片加载失败，请重试。')}finally{if(src.startsWith('blob:'))URL.revokeObjectURL(src)}
}
function pick(r,mode='已匹配',src=''){
 if(!src)previous=''
 picked=r
 document.querySelectorAll('.source button').forEach((b,i)=>b.classList.toggle('picked',catalog[i].id===r.id))
 $('features').textContent=r.traits+' '+r.shot
 $('match').textContent=mode+' · '+r.name
 style()
 return loadAsset(src||r.id+'.jpg',src?'云端作品 · AI 生成示意图':'现有素材 · AI 生成示意图')
}
catalog.forEach(r=>{
 const b=document.createElement('button');b.innerHTML='<img alt="" src="'+r.id+'.jpg"><i>AI 生成</i>'+r.name
 b.onclick=()=>{pick(r,'手动选择');note('已选用此角度，重绘时以这组特征为准。')}
 one('.source').append(b)
})
function auto(){if(previous){note('将识别上版作品并结合新要求重绘。若要换素材，请点「重新匹配」。');return}
 const r=match();if(r!==picked)pick(r);else style();draw();note('已按关键词匹配。新场景和光影需点 AI 重绘。')}
brief.oninput=auto;$('auto').onclick=()=>pick(match())
document.querySelectorAll('.examples button').forEach((b,i)=>b.onclick=()=>{brief.value=sample[i];pick(match());note('已匹配示例。新场景和光影需点 AI 重绘。')})
;['headline','color','format'].forEach(id=>$(id).oninput=draw)
$('compose').onclick=()=>{if(asset){draw();preview();note('已更新版式，可下载 PNG。未调用绘图模型。')}}
function download(raw){
 if(!asset)return
 if(!raw&&/最正宗|第一|顶级|最棒|疗效|降糖|治病/.test(nameBox.value)){note('请去掉极限词或功效表述。');return}
 const img=raw?drawable(asset,true):can
 img.toBlob(blob=>{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='陶仙居-'+picked.name+'-AI生成-'+Date.now()+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),15000)})
}
$('save').onclick=()=>download(false);$('raw').onclick=()=>download(true)
async function request(path,data={}){
 if(!code.value.trim()){code.focus();throw Error('请先在店主作品库输入店主码。')}
 const epoch=ownerVersion
 const r=await fetch('api/'+path,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+code.value.trim()},body:JSON.stringify(data),cache:'no-store',redirect:'error'})
 if(epoch!==ownerVersion)throw Error('已退出。')
 if(!r.ok){let t=await r.json().catch(()=>({}));throw Error(t.error||'暂时无法连接，请稍后重试。')}
 return path==='image'?r.blob():r.json()
}
function setBusy(v){busy=v;$('paint').disabled=v;$('paint').textContent=v?'绘制中…':'按要求 AI 重绘'}
async function restore(j){
 const epoch=ownerVersion
 note('正在读取云端原图…')
 const data=await request('image',{id:j.id})
 if(epoch!==ownerVersion)return
 brief.value=j.brief
 previous=j.id
 await pick(catalog.find(r=>r.id===j.ref),'沿用上版',URL.createObjectURL(data))
 if(draft?.id===j.id){nameBox.value=draft.title;$('format').selectedIndex=draft.format;$('color').selectedIndex=draft.color;draft=null;draw()}
 note('已载入作品，沿用「'+j.mode+'」。请核对细节后下载。')
 preview()
}
function fail(e){note(e.message==='Failed to fetch'?'网络暂时不可用，请点「读取云端记录」重试。':e.message)}
async function sync(){
 clearTimeout(timer)
 const {items}=await request('history')
 const list=one('.history');list.replaceChildren()
 const status={matching:'识别素材中',painting:'重绘中',done:'查看',error:'未完成'}
 items.forEach(j=>{
  const b=document.createElement('button')
  const time=new Date(j.time*1000).toLocaleString('zh-CN')
  b.textContent=status[j.status]+' · '+time+'　'+j.brief
  b.disabled=j.status!=='done'
  b.onclick=()=>restore(j).catch(fail);list.append(b)
 })
 const pending=items.find(j=>['matching','painting'].includes(j.status))
 setBusy(!!pending)
 if(pending){
  lastJob=pending.id;note(status[pending.status]+' · '+pending.mode+'。可以离开页面，稍后从作品库取图。')
  timer=setTimeout(()=>sync().catch(e=>{fail(e);setBusy(false)}),4800)
 }else{
  const j=items.find(j=>j.id===lastJob);lastJob=null
  if(j?.status==='done')await restore(j)
  else if(j?.status==='error')note('模型未完成本次重绘，现有素材已保留。请稍后再试。')
  else note(items.length?'已读取云端记录，点一条作品即可载入。':'店主码已验证，还没有云端作品。')
 }
}
$('paint').onclick=async()=>{
 if(busy)return
 if(!brief.value.trim()){note('请描述想要的画面。');return}
 try{setBusy(true);note('正在提交重绘…')
 const values={title:nameBox.value,format:$('format').selectedIndex,color:$('color').selectedIndex}
 const j=await request('create',{brief:brief.value.trim(),ref:picked.id,parent:previous});lastJob=j.id;draft={id:j.id,...values};await sync()
 }catch(e){setBusy(false);fail(e)}
}
$('sync').onclick=()=>sync().catch(fail)
function clearUser(){ownerVersion++;clearTimeout(timer);lastJob=null;if(previous){brief.value=sample[3];pick(catalog[0])}one('.history').replaceChildren();setBusy(false)}
code.oninput=clearUser
$('forget').onclick=()=>{clearUser();code.value='';brief.value=sample[3];pick(catalog[0]);note('已退出，云端作品保留 30 天。')}
pick(catalog[0])

