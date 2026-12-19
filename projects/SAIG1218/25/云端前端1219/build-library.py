from pathlib import Path
import json,shutil,hashlib,zipfile,re
src=Path('../墨检-场景手测')
old=Path('before-library')
web=Path('web')
license_file='CDLA-Permissive-2.0.txt'
shutil.copyfile(src/license_file,web/license_file)
rows=json.loads((src/'来源与答案.json').read_text('utf-8-sig'))[:32]
gallery=[]
with zipfile.ZipFile(web/'scenes.zip','w') as z:
 for r in rows:
  name=r['name']
  code,cat,title,by=name.split('-',3)
  file='scene'+code+Path(name).suffix
  data=(src/r['group']/name).read_bytes()
  assert hashlib.sha256(data).hexdigest()==r['sha']
  (web/file).write_bytes(data)
  z.writestr(r['group']+'/'+name,data)
  if code.startswith('C'):title+=' · '+by.split('－')[-1].split('.')[0]
  gallery.append(dict(file=name,url=file,code=code,category=cat,title=title,source=r['source'],author=r['author'],proof=r['link'],rights='待核实',expect_visible=r['vis'],expect_implicit=r['imp'],note=r['note'],license=r['license']))
 z.write(src/license_file,license_file)
 z.writestr('来源与预期结果.csv','\n'.join((src/'来源与预期结果.csv').read_text('utf-8').splitlines()[:33]))
def write(name,text):
 (web/name).write_text(text,encoding='utf8')
def read(name):
 return (old/name).read_text('utf8')
html=read('index.html').replace('1219b','gallery4')
html=html.replace('<section id="landing">','''<div id="storageWarning" hidden role="alert">此浏览器无法保存当前进度。请在离开前下载副本和结果。</div>
<section id="landing">
<div id="resume" class="row" hidden><div><b>当前批次</b>　<span id="resumeInfo"></span></div><button class="outline" id="resumeBtn">返回工作台 →</button></div>''')
a=html.index('<h1>')
b=html.index('<div id="desk"')
icon=html.split('id="btnUpload" class="primary">')[1].split('</svg>')[0]+'</svg>'
html=html[:a]+'''<h1>检查 AI 标识，<br>为作品<span>留下出处。</span></h1>
<p>查看画面角标和文件里的隐式标识，<br>按需补标、登记来源并导出。</p>
<div class="heroButtons"><button id="btnUpload" class="primary">'''+icon+'''选择图片</button><div><b>或拖入图片到这里</b><small>PNG / JPEG / WebP · 每张 ≤ 20 MB</small></div></div>
</div>
<section id="library">
<div class="sectionTitle"><h2>样图库</h2><span>点击选图，或拖到上方</span><a href="scenes.zip" download="墨检-32张场景与来源.zip">下载 32 张场景图 ↓</a></div>
<div class="row galleryNav">
<div id="groups"><button data-group="B" aria-pressed="true">复杂场景</button><button data-group="A">快速体验</button><button data-group="C">补标前后</button><button data-group="E" id="btnDemo20">标准自测</button></div>
<button id="pickGroup" class="outline"></button></div>
<div id="cards"></div>
<div class="row libraryBottom"><button id="moreScenes"></button><a href="CDLA-Permissive-2.0.txt" target="_blank" rel="noopener">Rapidata 数据许可</a></div>
</section>
<div id="tray" hidden>
<div class="row"><b id="draftInfo" role="status"></b><button id="resetDraft">清空待检</button><button class="primary" id="startCheck">开始检测</button></div>
<div id="drafts"></div><small id="trayHint"></small>
</div>
</section>
'''+html[b:]
html=html.replace('继续导入','添加图片').replace('>清空</button>','>清空批次</button>').replace('<section id="tour"','<button id="continueCheck" class="primary" hidden>继续检测剩余图片</button><section id="tour"')
html=html.replace('查看识别到的原文与检索路径','查看识别原文').replace('<small>GB 45438-2025 · 文件元数据</small>','<p id="producer"></p><details class="fold" id="metaFold"><summary>查看文件元数据</summary>').replace('id="clueList" class="clue-list"></div>','id="clueList" class="clue-list"></div></details>')
html=html.replace('本浏览器保留最近 100 条结果，不保存图片。清理站点数据会删除记录。</p>','最近 100 条摘要保存在本浏览器。待检图片和当前批次可恢复，清空对应列表后仅保留历史摘要和登记信息。</p><button id="historyBack" class="primary" hidden></button><button id="draftBack" class="outline" hidden></button>')
html=html.replace('点击「体验 20 张样图」，等待实时检测完成。对照结果仅针对样图。','进入「标准自测」，全选 20 张后点击「开始检测」。').replace('看 01 号角标放大图和生产者，再选','看第 1 张的画面角标和生产者，选择').replace('开始 20 张演示','浏览标准自测图').replace('松开即可导入图片','松开加入待检')
write('style.css',read('style.css')+'\n'+Path('library.css').read_text('utf8'))
js=read('app.js').split('async function runDemo')[0]

js=js.replace("  if (busy) return;\n  busy = true;",'''  saveSession();
  return processQueue(parent,step);
}
async function processQueue(parent=null,step=0){
  if (busy || writing || loading) return;
  busy = true;''').replace('      logCheck(r);','      logCheck(r);\n      saveSession();')
js=js.replace("$('dropzone').onclick = () => $('fileInput').click();",'').replace('enqueueFiles(e.target.files);','stageLocal([...e.target.files]);')
js=js.replace("if(r.copy)URL.revokeObjectURL(r.copy.url);","").replace('    if(items[selectedIdx]===r){','    saveSession();\n    if(items[selectedIdx]===r){')
js=js.replace("  items.length = 0;","  items.length = 0;\n  saveSession();").replace('function saveReg(r) {','function saveReg(r) {\n  saveSession();')
js=js.replace("    $('loadingSub').textContent = r.err || '正在执行全图与四角增强 OCR 及国标元数据解析。';","    if(!r.err&&!r.active)$('loadingTitle').textContent=r.name+' · 等待检测';\n    $('loadingSub').textContent=r.err||(r.active?'正在检查画面和文件标识…':busy?'即将处理':'点击上方按钮继续。');")
js=re.sub(r' · SHA-256 .*?…','',js,count=1).replace('未检出显式标识','未检出').replace('未检出隐式标识','未检出').replace('已读到标准字段','已读取').replace("  const gbTable =",'''  $('producer').textContent=imp.aigc?.ContentProducer?'生产者 · '+imp.aigc.ContentProducer:'';
  $('metaFold').hidden=!imp.aigc&&!imp.clues?.length;
  const gbTable =''')
js=js.replace("r.demoMeta?'示例作品 · '+r.demoMeta.source","r.demoMeta?[r.demoMeta.source,r.demoMeta.note?.startsWith('墨检')?'标识由墨检添加，仅供演示':''].filter(Boolean).join('。')").replace('const missing=!r.visible?.found || !r.implicit?.found;',"""const missing=(r.demoMeta?.category==='AI生成'||(r.demoMeta&&!r.demoMeta.code)||r.visible?.found||r.implicit?.found)&&(!r.visible?.found||!r.implicit?.found);""")
js=js.replace("||demo.find(x=>x.done&&!x.err&&!x.visible?.found&&!x.implicit?.found)","||demo.find(x=>x.demoMeta.category==='AI生成'&&x.done&&!x.err&&!x.visible?.found&&!x.implicit?.found)")
js=js.replace("r.demoMeta?'墨检演示工作室':''","r.demoMeta&&r.demoMeta.category!=='实拍'?'墨检演示工作室':''")
js=js.replace("runDemo()","openStandard()").replace("$('addMore').onclick=()=>$('fileInput').click();","$('addMore').onclick=()=>desk(false);")
js=js.replace('function syncView(){','function syncView(){\n syncTray();').replace("'样图检测中 '","(busy?'样图检测中 ':'样图进度 ')").replace("if(!tested.length)","if(!tested.length&&!busy)$('tourCopy').textContent='等待继续检测';else if(!tested.length)")
js=js.replace(" tab=n;"," tab=n;\n saveSession();").replace(" window.scrollTo(0,0)"," syncTray();saveSession();window.scrollTo(0,0)").replace("renderLog();$('past').showModal()","renderLog();syncTray();$('past').showModal()")
js=js.replace("    a.append(t,s);list.append(a);","""    a.append(t,s);
    const match=items.find(r=>x.hash && r.hash===x.hash && r.name===x.name);
    if(match){
      const jump=document.createElement('button');
      jump.textContent='查看当前批次中的图片 →';
      jump.onclick=()=>{$('past').close();desk(true);goTo(match)};
      a.append(jump);
    }
    list.append(a);""")
js=js.replace("'合规-' + r.name","'已补标-' + r.name")
html=html.replace('生成标识副本','写入隐式标识').replace('国标标识类型（Label）','标识类型').replace('查看画面角标和文件里的隐式标识，<br>按需补标、登记来源并导出。','检查画面角标和隐式标识。<br>可补标、登记来源并导出。').replace('id="btnUpload"','disabled id="btnUpload"')
js=js.replace("'缺显式'","'未见显式'").replace("'缺隐式'","'未见隐式'")
js=js.replace("  desk(true);\n  filterBy('all');","  filterBy('all');").replace('  selectedIdx=startIdx;','  selectedIdx=startIdx;\n  desk(true);')
js=js.replace("  $('visNote').textContent = vis.found", "  $('visNote').hidden=!vis.found;\n  $('visNote').textContent = vis.found").replace('命中声明：「','「').replace('」 · $'+'{vis.visibility_note}', '」')
js=js.replace("const b=$('tourNext');","const b=$('tourNext');\n b.hidden=!copy&&!missing&&items[selectedIdx]===demo[0];")
js=js.replace("  const r = items[selectedIdx];\n  if (!r || !r.done || r.err) return;\n  if(writing)return;","  const r = items[selectedIdx];\n  if (!r || !r.done || r.err) return;\n  if(writing||loading)return;")
js=js.replace("$('btnWriteCopy').disabled=writing;","$('btnWriteCopy').disabled=writing||loading;")
write('index.html',html)
write('app.js',js+'const scenes='+json.dumps(gallery,ensure_ascii=False)+';\n'+Path('library.js').read_text('utf8'))
