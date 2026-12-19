from pathlib import Path
import csv, json, zipfile,hashlib
base=Path('墨检-手动测试')
rows=json.loads((base/'来源与答案.json').read_text('utf8'))
def yes(x):return {True:'有',False:'无',None:'应拒绝'}[x]
with (base/'来源与预期结果.csv').open('w',encoding='utf-8-sig',newline='') as f:
 w=csv.writer(f);w.writerow(['分组','文件名','显式标识','隐式标识','素材来源','生成工具或图库','来源地址','生产者','生产编号','说明','SHA-256'])
 for x in rows:w.writerow([x['group'],x['name'],yes(x['vis']),yes(x['imp']),x['source'],x['author'],x['link'],x['producer'],x['pid'],x['note'],x['sha']])
page="""<!doctype html><html lang=zh-CN><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>墨检 · 手动测试</title>
<style>
*{box-sizing:border-box}body{background:#f5f6f0;color:#193f38;font:15px/1.7 system-ui,"Microsoft YaHei";max-width:1020px;margin:26px auto;padding:0 16px 60px}header,nav,.row{display:flex;align-items:center;gap:10px;flex-wrap:wrap}header{justify-content:space-between}h1,h2,p{margin:0 0 9px}h1{font:bold 29px SimSun}h2{font-size:19px}button,.btn{font:inherit;text-decoration:none;padding:9px 14px;color:#13594d;background:white;border:1px solid #ccdbd0;border-radius:9px;cursor:pointer}.active,.btn{background:#145e50;color:white}section{background:white;border-radius:14px;margin:15px 0;padding:20px;border:1px solid #e3e7dd}a{color:#126352;text-underline-offset:3px}small,footer{color:#586f65}ol{padding-left:21px;margin-bottom:0}#info{font-weight:600;padding:12px;background:#eaf3ec;margin:12px 0;color:#15534b;border-radius:10px}#info.bad,.wrong{background:#ffebe2;color:#94350c}article{display:grid;grid-template-columns:96px 1fr auto;gap:14px;padding:14px 0;border-bottom:1px solid #e6eae4;align-items:center;overflow-wrap:anywhere}img{width:96px;height:66px;object-fit:cover;border-radius:6px}article small{display:block}.status{text-align:right}label{cursor:pointer}#input{max-width:100%}aside{color:#924323;font-weight:600}nav button{flex:1;min-width:140px}#guide{margin-bottom:17px}#folder{display:inline-block;margin:4px 0 10px} @media(max-width:650px){section{padding:13px}article{grid-template-columns:64px 1fr;gap:9px}img{width:64px;height:55px}.status{grid-column:2;text-align:left}nav button{padding:8px 4px}h1{font-size:24px}}
</style>
<header><h1>墨检 · 手动测试</h1><a class=btn href="https://projects.wuduoyi.cn/saig25/" target=_blank rel=noopener>打开云端自查台 ↗</a></header>
<section><h2>从 A 组开始</h2><ol><li>若拿到的是 ZIP，先解压。打开自查台，点击「导入图片」，进入一个分组文件夹，全选文件。</li><li>等检测完成，点「导出结果」→「下载登记表 CSV」。返回本页选择对应组，再读取 CSV 核对。请用登记表，不要用历史导出。</li><li>换组前请先下载需要保留的副本，清空当前队列。手动导入没有内置样图的答案栏和来源预填，之前登记过的文件可能恢复记录。</li></ol></section>
<nav id=groups></nav>
<section><h2 id=title></h2><a id=folder>打开本组图片目录</a><div id=guide></div>
<div class=row><b>核对导出的 CSV</b><input type=file id=input accept=".csv,text/csv"><label><input type=checkbox id=show> 展开预期与来源</label></div>
<div id=info role=status></div><div id=list></div></section>
<footer>登记表仅在本页本地读取。点击图片文件名可下载该原文件。请勿截图或通过会压缩图片的应用转发，避免丢失元数据。A 组取自 B 组，D 组含一张 B 组样图，均不另计独立样本。<br><a href="来源与预期结果.csv">完整对照表</a>　<a href="手机扫码.png">手机入口二维码</a>　<a href="CDLA-Permissive-2.0.txt">Rapidata 样本许可</a></footer>
<script>
const rows=__DATA__,get=id=>document.getElementById(id)
const tips=[
'<b>四种组合各 1 张。</b>先导出一次原始结果，再选 A04 → 补标复验。机构可填「墨检演示工作室」，勾选添加可见角标，生成副本并回读，再点「重新导入副本复验」。应看到第 5 张副本，显式、隐式都能检出，原图不变。<br>在副本「来源登记」填「墨检自建测试样本 #17」，依据实际凭证填写授权，不确定时保留待核实。导出后刷新，查看「检测历史」并搜索 A04。<br>进阶测试：对 A01 只追加传播方，保留生产者和生产编号，勿重复添加角标。',
'<b>20 张标准样图。</b>含 PNG、JPEG、WebP 和易混淆文字。核对显式、隐式各自是否命中，预期 10 张未见显式、11 张未见隐式。与网站体验包同源，用文件选择框测试可避免自动填入样图信息。',
'<b>4 张生成图和 4 张摄影图库图。</b>来源可追溯，涵盖 Seedream、GPT 系列、Imagen、Midjourney 和 Picsum。用来测试登记来源和导出。两类标识均未检出是先前的检测记录，不能据此判断图片真伪。不要给实拍图添加 AI 标识。',
'<b>2 个文件，请一起导入。</b>D01 是故意构造的无效 JPEG，应该显示错误。D02 应继续完成。登记表只导出成功项，D01 的错误须在网页队列中手动确认。']
let idx=0,actual=null
const label=v=>v===null?'应报错':v?'有':'无'
function parse(s){
 s=s.replace(/^\\uFEFF/,'')
 let a=[],row=[],v='',q=false
 for(let i=0;i<s.length;i++){
  const c=s[i]
  if(c==='"'){if(q&&s[i+1]==='"'){v+='"';i++}else q=!q}
  else if(!q&&c===','){row.push(v);v=''}
  else if(!q&&(c==='\\r'||c==='\\n')){if(v||row.length)a.push(row.concat(v));v='';row=[]}
  else v+=c
 }
 if(v||row.length)a.push(row.concat(v))
 const h=a.shift()||[]
 if(q||!['SHA-256','显式AI标识','隐式AI标识'].every(t=>h.includes(t))) throw Error()
 return a.map(r=>Object.fromEntries(h.map((k,i)=>[k,r[i]])))
}
function render(){
 const list=get('list'),items=rows.filter(r=>r.group[0]==='ABCD'[idx]),n=items.filter(x=>x.vis!==null).length
 get('title').textContent=items[0].group;get('folder').href=items[0].group+'/';get('guide').innerHTML=tips[idx]
 list.replaceChildren()
 let v=0,h=0,seen=0,matched=0
 for(const r of items){
  const file=r.group+'/'+r.name,el=document.createElement('article'),im=document.createElement('img'),d=document.createElement('div'),a=document.createElement('a'),status=document.createElement('div')
  if(r.vis!==null){im.src=file;im.alt='';el.append(im)}else{const icon=document.createElement('b');icon.textContent='无效 JPG';el.append(icon)}
  a.textContent=r.name;a.href=file;a.download=r.name;d.append(a)
  if(get('show').checked){
   const note=document.createElement('small');note.textContent=r.vis===null?r.note:'显式 '+label(r.vis)+' · 隐式 '+label(r.imp)+' ｜ '+r.source+(r.producer?' ｜ '+r.producer+' · '+r.pid:'');d.append(note)
   if(r.link){const link=document.createElement('a');link.href=r.link;link.target='_blank';link.rel='noopener';link.textContent='查看出处 ↗';d.append(link)}
  }
  status.className='status'
  if(actual&&r.vis!==null){
   const hit=actual.find(x=>x['SHA-256']===r.sha)
   if(hit){
    seen++
    const x=hit['显式AI标识']===label(r.vis),y=hit['隐式AI标识']===label(r.imp)
    v+=Number(x);h+=Number(y);matched+=Number(x&&y)
    status.textContent=(x?'显式 ✓':'显式不符')+'　'+(y?'隐式 ✓':'隐式不符')
    if(!x||!y)el.className='wrong'
   }else{status.textContent='未找到原文件';el.className='wrong'}
  }
  el.append(d,status);list.append(el)
 }
 get('info').className=actual&&matched!==n?'bad':''
 get('info').textContent=actual?'原图匹配 '+seen+'/'+n+'　显式一致 '+v+'/'+n+'　隐式一致 '+h+'/'+n+'　两项一致 '+matched+'/'+n+'　未计入 '+(actual.length-seen)+' 行（副本、重复或其他图片）':'尚未读取登记表。仅按文件指纹匹配，新增的补标副本需单独查看。'
}
;['A　快速上手','B　批量验收','C　真实来源','D　异常混传'].forEach((s,i)=>{
 const b=document.createElement('button');b.textContent=s;b.className=i===0?'active':''
 b.onclick=()=>{idx=i;actual=null;get('input').value='';get('show').checked=false;for(const e of get('groups').children)e.className=e===b?'active':'';render()}
 get('groups').append(b)
})
get('input').onchange=async e=>{
 const f=e.target.files[0];if(!f)return
 try{actual=parse(await f.text());render()}catch{actual=null;render();get('info').textContent='无法读取。请直接使用墨检导出的登记表 CSV。'}
}
get('show').onchange=render;render()
</script></html>"""
(base/'00-从这里开始.html').write_text(page.replace('__DATA__',json.dumps(rows,ensure_ascii=False).replace('</','<\\/')),'utf8')

