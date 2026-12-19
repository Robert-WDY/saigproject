'use strict'
const $ = id => document.getElementById(id)
const cloud = document.body.dataset.mode === 'cloud'
async function refreshArk(initial=false) {
  try {
    const x=await (await fetch('./check',{cache:'no-store'})).json()
    if (!x.doubao) return
    $('arkChoice').hidden=false
    $('balance').textContent='　全站今日剩余 '+x.remaining+'/100 张 · 北京时间零点恢复'
    if (initial) $('ark').checked=x.remaining>0
    if (!x.remaining) $('ark').checked=false
    $('ark').disabled=!x.remaining
  } catch {}
}
const maxMB = cloud ? 8 : 16
const keys = ['source','rights','author','proof'] // Preserve the order used by older registrations.
const registered = r => !!r.source.trim()
const missing = r => r.done && !r.err && !registered(r)
const say = text => { $('info').textContent = text }
let items = [], pos = 0, busy = false, loading = false
if (cloud) {
  refreshArk(true)
  $('mode').textContent = '●　云端识别'
  $('privacy').textContent = '图片上传本站临时识别，请勿提交隐私或未授权图片。历史和来源仅存于当前浏览器。'
}
$('limits').textContent = '支持 PNG / JPEG，可多次追加。每张不超过 '+maxMB+' MB、'+(cloud?1200:2400)+' 万像素。'

if (cloud) $('limits').textContent='支持多选 PNG / JPEG，原图检测限 8 MB、1200 万像素。较大的 JPEG（24 MB、5000 万像素以内）将尝试缩放，仅供初筛。'
// Only file names and hashes are loaded here. The answer key stays in the download.
const catalog = fetch('demo/catalog.csv',{signal:globalThis.AbortSignal?.timeout?.(12000)}).then(async response => {
  if (!response.ok) throw Error()
  const pairs = (await response.text()).trim().split(/\r?\n/).map(line => line.split(','))
  if (pairs.length !== 20 || !pairs.every(([name,hash]) =>
      /^\d{2}\.(jpg|png)$/.test(name) && /^[a-f0-9]{64}$/.test(hash))) throw Error()
  return new Map(pairs.map(([name,hash]) => [hash,name]))
}).catch(() => {
  say('测试清单加载失败，可继续上传自己的图片并手动登记。')
  return new Map()
})

// Match the source catalogue independently of the detector. Never use the filename as evidence.
const sources = fetch('mixed/sources.json',{signal:globalThis.AbortSignal?.timeout?.(12000)}).then(async res => {
  if (!res.ok) throw Error()
  const rows = await res.json()
  if (rows.length!==20 || rows.some(x=>!/^m[0-9]{2}\.(jpg|png)$/.test(x.name)
      || !/^[0-9a-f]{64}$/.test(x.sha) || !x.source.startsWith('https://'))) throw Error()
  return new Map(rows.map(x=>[x.sha,x]))
}).catch(()=>{
  say('对照组来源清单未加载，仍可手动登记。')
  return new Map()
})

// Join the answer key after each model response. Never submit reference labels.
const selectedCases=cloud ? fetch('selected25.json').then(async res=>{
  if(!res.ok) throw Error()
  const rows=await res.json()
  const map=new Map(rows.map(x=>[x.sha,x]))
  if(map.size!==20 || rows.some(x=>!x.source.startsWith('https://') || !['ai','photo'].includes(x.expected))) throw Error()
  $('selectedHint').textContent=rows.filter(x=>x.expected==='ai').length+' 张生成图、'+rows.filter(x=>x.expected==='photo').length+' 张实拍。按历史表现筛选，仅供演示，不能代表新图准确率。'
  return map
}).catch(()=>new Map()) : Promise.resolve(new Map())

function updateSelected() {
  $('selectedTrial').disabled=busy||loading
  const group=items.filter(r=>r.selectedBatch || r.expected)
  const box=$('selectedScore')
  box.hidden=!group.length
  if(!group.length) return
  if (items.some(r=>!r.done) && !group.every(r=>r.selectedBatch)) {
    box.textContent='正在识别导入文件 · 已匹配 '+group.length+' 张筛选样本，完成后统计'
    return
  }
  const done=group.filter(r=>r.done)
  const hits=done.filter(r=>!r.err && r.expected && r.expected===r.assessment?.verdict).length
  const miss=done.filter(r=>r.err || !r.expected || r.expected!==r.assessment?.verdict)
  box.textContent='筛选样本 · 本次主判断 '+(done.length===group.length?hits+'/'+group.length+' 正确（'+(100*hits/group.length).toFixed(1)+'%）':'已完成 '+done.length+'/'+group.length+'，判对 '+hits+' 张')+
    (miss.length?' · 待复核 '+miss.map(r=>r.name.slice(0,2)).join('、'):'')
}
$('selectedTrial').onclick=async()=>{
  if (items.length) { say('请先导出所需记录并清空当前列表，再开始新一轮演示。'); return }
  loading=true
  stats()
  say('正在加载已筛选的实测图片…')
  try {
    const cases=await selectedCases
    if (cases.size!==20) throw Error()
    const response=await fetch('selected25.zip')
    if(!response.ok) throw Error()
    const zip=await response.blob()
    const files=[]
    for (const x of cases.values()) {
      const bytes=await zip.slice(x.offset,x.offset+x.length).arrayBuffer()
      const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('')
      if(sha!==x.sha) throw Error()
      files.push(new File([bytes],x.name,{type:'image/jpeg'}))
    }
    say('')
    await add(files,true,true)
  } catch { say('演示包加载失败，请下载后解压并批量上传。') }
  finally { loading=false;stats() }
}

// Inspect metadata segments only. This is not a C2PA validator or a signature check.
async function readHints(file,fmt) {
  const buf = await file.arrayBuffer(), view = new DataView(buf), size = buf.byteLength
  const utf8 = new TextDecoder()
  const read = (a,b) => utf8.decode(new Uint8Array(buf,a,b-a))
  let manifest = '', other = '', c2pa = false
  if (fmt==='PNG') {
    for (let p=8; p+12<=size;) {
      const n=view.getUint32(p), end=p+8+n
      if (end+4>size) break
      const type=read(p+4,p+8)
      if (type==='caBX' && n>=20 && read(p+12,p+16)==='jumb') {
        c2pa=true
        manifest+=read(p+8,end)
      } else if (type==='iTXt' || type==='tEXt') other+='\n'+read(p+8,end)
      p=end+4
      if (type==='IEND') break
    }
  } else {
    for (let p=2; p+4<=size && view.getUint8(p)===255;) {
      const marker=view.getUint8(p+1)
      if (marker===218 || marker===217) break
      if (marker===255) { p++;continue }
      const len=view.getUint16(p+2), end=p+2+len
      if (len<2 || end>size) break
      if (marker===235 && len>=10 && read(p+4,p+6)==='JP') manifest+=read(p+12,end)
      if (marker===225 || marker===254) other+='\n'+read(p+4,end)
      p=end
    }
    c2pa=manifest.includes('jumdc2pa')
  }
  const parts=[]
  if (c2pa) parts.push('C2PA 内容凭证线索（未验签）')
  const meta=other+(c2pa?'\n'+manifest:'')
  if (/digitalsourcetype\/trainedAlgorithmicMedia/i.test(meta)) parts.push('数字来源类型含 AI 生成记录')
  else if (/digitalsourcetype\/compositeWithTrainedAlgorithmicMedia/i.test(meta)) parts.push('数字来源类型含 AI 合成记录')
  if (c2pa || parts.length || /(?:software|creatorTool|contentproducer|generator|parameters)/i.test(other)) {
    const names = ['ChatGPT','OpenAI','DALL-E','Seedream','Doubao','豆包','Stable Diffusion','Midjourney']
    const found=names.filter(n=>meta.toLowerCase().includes(n.toLowerCase()))
    if (found.length) parts.push('元数据提及 '+found.join(' / '))
  }
  return parts.join('\n')
}
const labels = {ai:'疑似 AI 生成',photo:'偏向非 AI',uncertain:'证据不足',unavailable:'模型不可用'}
function verdict(r) {
  return labels[r.assessment?.verdict] || labels.unavailable
}
function displayScore(r) {
  const value=r.assessment?.score
  return Number.isFinite(value) ? (value*100).toFixed(1) : ''
}
function showAssessment(r) {
  const a=r.assessment
  const grade=displayScore(r)
  $('scoreHelp').hidden=!!r.ark
  $('score').parentElement.hidden=!!r.ark
  $('pixelComparison').hidden=!a?.pixel
  $('pixelComparison').textContent=a?.pixel?pixelComparison(r):''
  $('dual').hidden=!a?.review
  $('secondVerdict').textContent=a?.review?reviewText(r):''
  $('assessment').dataset.verdict=a?.verdict || 'unavailable'
  $('verdict').textContent=verdict(r)
  $('score').textContent=grade ? grade+' / 100' : '—'
  $('track').hidden=!grade
  $('fill').style.width=grade+'%'
  $('modelInfo').textContent=grade ? a.model+' · 只分析画面像素。分数越高，AI 生成特征越强。' :
    (r.ark?'豆包 Seed 2.0 Pro · ':'')+(a?.reason || '未收到模型结果，请检查模型服务。')
  const conflict = a?.verdict==='photo' && (r.hit || r.meta || r.hints)
  $('caution').hidden=!conflict
  $('caution').textContent=conflict?'另有标识或凭证线索，请核对下方记录，低分不能证明实拍。':''
}

function showReference(r) {
  const x=r.reference
  $('refLink').hidden=!x
  $('refName').textContent=x ? '样本清单记录 · '+x.kind+' · '+(x.model || x.author)+' · '+x.title :
    (r.hit || r.meta || r.hints ? '请结合原始文件与来源凭证复核' : '来源未确认 · 未检出标识也可能是生成图')
  $('refNote').textContent=x ? '依据文件指纹匹配公开样本，非画面推断。'+x.author+' · '+x.license+
    (x.model==='Seedream 3.0'?' · 评测集展示版，非豆包客户端原图。':'') :
    '素材来源由你核实和登记，不参与模型打分。'
  if (x) $('refLink').href=x.source
}


function restore(r, samples) {
  const same = items.find(x => x !== r && x.done && x.hash === r.hash)
  if (same) {
    for (const key of keys) r[key] = same[key]
    return
  }
  try {
    const saved = JSON.parse(localStorage.getItem('mojian.'+r.hash))
    if (Array.isArray(saved)) {
      keys.forEach((key,i) => { if (typeof saved[i] === 'string') r[key] = saved[i] })
      return
    }
  } catch { storageWarning() }
  if (r.reference) {
    const x=r.reference
    r.source=x.kind+' · '+x.title+' / '+x.author+' / '+x.license
    r.proof=x.source
    r.author=x.model
    return
  }
  const name = samples.get(r.hash)
  if (name) {
    r.source = '墨检自制测试图 '+name.slice(0,2)+' · Python / Pillow 程序绘制'
    r.proof = '测试包 / 素材来源与预期结果.csv / '+name
  }
}
function storageWarning() {
  $('storage').textContent = '浏览器存储不可用，请在关闭页面前导出登记表。'
}
function save(r) {
  try { localStorage.setItem('mojian.'+r.hash,JSON.stringify(keys.map(k=>r[k]))) }
  catch { storageWarning() }
  updateLog(records=>records.map(x=>x.hash===r.hash ? {...x,source:r.source,rights:r.rights,proof:r.proof,author:r.author} : x))
  for (const x of items) {
    if (x.hash !== r.hash) continue
    for (const key of keys) x[key] = r[key]
    updateRow(x)
  }
}

function stats() {
  updateSelected()
  const n = items.length, done = items.filter(r=>r.done).length
  const hits = items.filter(r=>r.hit).length, errors = items.filter(r=>r.err).length
  const blank = items.filter(missing).length
  $('stats').innerHTML = [
    ['已处理 / 导入',done+' / '+n],['模型疑似 AI',items.filter(r=>r.assessment?.verdict==='ai').length],['发现文字声明',hits],
    ['未检出文字声明',done-hits-errors],['隐式标识或线索',items.filter(r=>r.meta || r.hints).length],
    ['已登记来源',done-errors-blank]
  ].map(([label,value])=>'<div class=stat><small>'+label+'</small><b>'+value+'</b></div>').join('')
  $('bar').style.width = (n?100*done/n:0)+'%'
  $('export').disabled = !done || busy || loading || items.some(r=>r.writing)
  $('clear').hidden = $('tools').hidden = !n
  $('clear').disabled = busy || loading || items.some(r=>r.writing)
  $('apply').disabled = busy || !blank || !$('batch').value.trim()
  $('apply').textContent = '仅补空白（'+blank+'）'
  $('missing').disabled = !blank
  $('queue').textContent = (busy ? '处理中 '+done+' / '+n : '待登记 '+blank+' 张')+' · 失败 '+errors+' 张'
  $('compare').disabled = $('sample').disabled = $('sample20').disabled = loading || busy
}
function updateRow(r) {
  const small = r.row.querySelector('small')
  small.className = r.assessment?.verdict==='photo'?'good':'warn'
  small.textContent = r.err?'读取失败':!r.done?(r.active?'检测中…':'等待检测'):
    verdict(r)+(r.hit?' · 有声明':'')+(registered(r)?' · 已登记':'')
  r.row.title = r.name+(r.source?' · '+r.source:'')
}
function appendRow(r, i) {
  const btn = r.row = document.createElement('button')
  btn.className = 'item'
  const img = document.createElement('img')
  img.alt = ''
  img.loading = 'lazy'
  const label = document.createElement('span')
  label.textContent = r.name
  label.append(document.createElement('small'))
  btn.append(img,label)
  btn.onclick = () => select(i)
  $('list').append(btn)
  updateRow(r)
}
function select(i) {
  items[pos]?.row.classList.remove('on')
  pos = i
  items[pos]?.row.classList.add('on')
  show()
}
function show() {
  const r = items[pos]
  $('work').style.gridTemplateColumns = r?'':'1fr'
  $('list').hidden = !r
  $('empty').hidden = !!r
  $('message').hidden = !r || (r.done && !r.err)
  $('record').hidden = !r || !r.done || !!r.err
  if (!r) return
  if (!r.done || r.err) {
    $('message').textContent = r.name+'　'+(r.err || (r.active?'正在分析图像像素、文字和元数据…':'等待检测…'))
    return
  }
  showAssessment(r)
  showReference(r)
  $('title').textContent = r.name
  $('size').textContent = r.fmt+'　'+r.size+' · '+(r.elapsed/1000).toFixed(2)+' 秒'+(r.scaled?' · 大图缩放初筛':'')
  $('zoom').href = $('preview').src = r.url
  $('fingerprint').textContent = '点击放大　SHA-256 '+r.hash.slice(0,16)+'…'
  $('visible').className = 'tag '+(r.hit?'good':'warn')
  $('visible').textContent = r.hit?'发现声明':'未检出 · 需复核'
  $('text').textContent = r.hit || r.text || '未识别到可读文字'
  $('meta').textContent = r.out ? '副本　'+JSON.stringify(r.outMeta,null,2) :
    [r.meta?JSON.stringify(r.meta,null,2):'',r.hints].filter(Boolean).join('\n') || '未读到支持的 AIGC 字段或凭证线索'
  if (r.scaled) {
    $('meta').textContent='大图使用压缩副本检测，模型分数和文字识别可能受影响。原图仅检查部分元数据线索，未完整核验隐式标识。'+(r.hints||'')
  }
  $('output').hidden = !r.out
  if (r.out) {
    $('download').download = 'AI-'+r.name
    $('download').href = r.out
  }
  for (const k of keys) {
    $(k).value = r[k]
    $(k).disabled = !!r.writing
  }
  $('saved').textContent = '填写后自动保存，同一文件的登记同步更新。'
  $('write').disabled = !!(r.scaled || r.meta || r.hints || r.out || r.writing)
  $('write').textContent = r.scaled?'大图初筛 · 不写入':r.meta || r.hints?'已有标识或线索 · 不覆盖':r.out?'副本已生成':r.writing?'正在写入…':'写入 AI 标识副本'
}
for (const k of keys) $(k).oninput = () => {
  const r = items[pos]
  r[k] = $(k).value
  save(r)
  stats()
  say('')
  $('saved').textContent = '登记已更新 · 请及时导出'
}
$('batch').oninput = stats
$('apply').onclick = () => {
  const value = $('batch').value.trim()
  const targets = items.filter(missing)
  if (!value || !targets.length || busy) return
  for (const r of targets) {
    r.source = value
    save(r)
  }
  $('batch').value = ''
  stats()
  show()
  say('已补填 '+targets.length+' 张图片的来源。已有来源及授权状态已保留。')
}
$('missing').onclick = () => {
  for (let step=1; step<=items.length; step++) {
    const i = (pos+step)%items.length
    if (missing(items[i])) {
      select(i)
      items[i].row.scrollIntoView({block:'nearest'})
      $('source').focus()
      return
    }
  }
}
async function post(path,r,retry=true) {
  const headers = {'X-Studio':'local'}
  if (path==='/check' && r.ark) headers['X-Doubao']='consent'
  if (path==='/write') headers['X-Author'] = btoa(unescape(encodeURIComponent(r.author.trim())))
  const endpoint = cloud ? (path==='/check'?'./check':'../api'+path) : path
  const response = await fetch(endpoint,{method:'POST',body:r.file,headers})
  if (cloud && response.status===429 && path==='/check' && retry) {
    for (let seconds=61; seconds>0; seconds--) {
      $('queue').textContent = '已达上传频率限制，'+seconds+' 秒后自动继续'
      await new Promise(resolve=>setTimeout(resolve,1000))
    }
    return post(path,r,false)
  }
  const data = await response.json().catch(()=>({error:'服务未返回识别结果，请稍后重试'}))
  if (!response.ok || data.error) throw Error(data.error || '读取失败，请稍后重试')
  return data
}
$('write').onclick = async () => {
  const r = items[pos]
  if (!registered(r) || !r.author.trim() || !['原创自有','已获许可'].includes(r.rights)) {
    say('请先登记来源、可用授权及生成服务名称。')
    $('saved').textContent = $('info').textContent
    return
  }
  if (!confirm('确认这是获授权的 AI 生成作品或模拟测试图？仅新增副本，不改动原件。')) return
  r.writing = true
  stats()
  show()
  try {
    const data = await post('/write',r)
    const bytes = Uint8Array.from(atob(data.bytes),c=>c.charCodeAt(0))
    r.out = URL.createObjectURL(new Blob([bytes],{type:r.fmt==='PNG'?'image/png':'image/jpeg'}))
    r.outMeta = data.meta
    updateLog(rows=>rows.map(x=>x.id===r.id?{...x,written:true}:x))
    say(r.name+' · 副本回读成功，请下载并重新导入核验。')
  } catch(e) { say(e.message) }
  finally {
    r.writing = false
    if (items[pos]===r) show()
    stats()
  }
}

// Read JPEG dimensions before decoding large phone photos. Keep the original for
// fingerprinting and metadata hints. The resized pixels are never offered for download.
async function phoneInput(r) {
  if (!cloud || r.file.size>24*1024*1024) throw Error('文件超过允许大小')
  const data=await r.file.arrayBuffer()
  const v=new DataView(data)
  let w=0,h=0
  for (let p=2;p+9<data.byteLength && v.getUint8(p)===255;) {
    const type=v.getUint8(p+1), len=v.getUint16(p+2)
    if (type===218 || len<2) break
    if (type>=192 && type<=207 && ![196,200,204].includes(type)) {
      h=v.getUint16(p+5); w=v.getUint16(p+7); break
    }
    p+=len+2
  }
  if (w*h<=12000000 && r.file.size<=8388608) return r.file
  if (!w || !h || w*h>50000000) throw Error('请选用 5000 万像素以内的 JPEG')
  const image=new Image(), url=URL.createObjectURL(r.file)
  try {
    image.src=url
    await image.decode()
    const canvas=document.createElement('canvas')
    const scale=Math.min(1,3000/Math.max(image.naturalWidth,image.naturalHeight))
    canvas.width=Math.max(1,Math.round(image.naturalWidth*scale))
    canvas.height=Math.max(1,Math.round(image.naturalHeight*scale))
    canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height)
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.94))
    canvas.width=canvas.height=1
    if (!blob || blob.size>8388608) throw Error('图片过大，请选择较小的 JPEG')
    const digest=await crypto.subtle.digest('SHA-256',data)
    r.originalHash=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')
    r.scaled=true
    r.originalSize=w+' × '+h
    return blob
  } finally { URL.revokeObjectURL(url) }
}
async function add(files,demo=false,selectedBatch=false) {
  if (!files.length) return
  const ark=cloud && !$('arkChoice').hidden && $('ark').checked
  if (ark && !confirm('确认有权将所选 '+files.length+' 张图片上传本站，并向火山方舟豆包发送重新编码的画面用于鉴别？请勿提交隐私图片。')) return
  if (cloud && !ark && !demo && !confirm('将所选 '+files.length+' 个文件中的图片上传本站临时处理。请确认已获授权并同意上传。')) return
  const startIndex=items.length
  for (const file of files) {
    const r = {id:Date.now()+'-'+Math.random(),demo,ark,selectedBatch,name:file.name,file,source:'',rights:'待核实',author:'',proof:''}
    appendRow(r,items.length)
    items.push(r)
  }
  say('')
  if (!busy || startIndex===0) select(startIndex)
  if (busy) { stats(); return }
  busy = true
  stats()
  try {
    // The model endpoint receives only the file. Catalogue data is used after inference.
    for (const r of items) {
      if (r.done) continue
      const started=performance.now()
      r.active = true
      updateRow(r)
      if (items[pos]===r) show()
      try {
        if (!r.file.size) throw Error('空文件')
        const bytes = new Uint8Array(await r.file.slice(0,8).arrayBuffer())
        if (!(bytes[0]===255 && bytes[1]===216 && bytes[2]===255) &&
            ![137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n)) throw Error('请选择有效的 PNG / JPEG 图片')
        const file=cloud && bytes[0]===255 ? await phoneInput(r) : r.file
        if (file.size>maxMB*1024*1024) throw Error('文件超过 '+maxMB+' MB')
        Object.assign(r,await post('/check',{file,ark:r.ark}))
        if (r.scaled) { r.hash=r.originalHash; r.size=r.originalSize; r.meta=null }
        r.hints = await readHints(r.file,r.fmt)
        const [samples,references] = await Promise.all([catalog,sources])
        const exemplar=(await selectedCases).get(r.hash)
        r.expected=exemplar?.expected
        r.reference = references.get(r.hash) || exemplar
        restore(r,samples)
        r.url = URL.createObjectURL(r.file.slice(0,r.file.size,r.fmt==='PNG'?'image/png':'image/jpeg'))
        r.row.querySelector('img').src = r.url
      } catch(e) {
        r.err = e.message || '读取失败'
        // Count matching failures even if the server returned no fingerprint.
        if (cloud && !r.selectedBatch && r.file.size<=8388608) {
          try {
            const digest=await crypto.subtle.digest('SHA-256',await r.file.arrayBuffer())
            const fingerprint=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('')
            r.expected=(await selectedCases).get(fingerprint)?.expected
          } catch {}
        }
      }
      r.elapsed=Math.round(performance.now()-started)
      r.time=new Date().toLocaleString('zh-CN',{hour12:false})
      remember(r)
      r.done = true
      r.active = false
      updateRow(r)
      if (items[pos]===r) show()
      stats()
    }
  } finally {
    busy = false
    if (cloud && ark) refreshArk()
    stats()
  }
}
async function trial(count,mixed=false) {
  loading = true
  stats()
  try {
    const names = mixed ? [...(await sources).values()].map(x=>x.name) : [...(await catalog).values()].slice(0,count)
    if (mixed) say('正在载入对照组（约 8 MB），随后逐张识别…')
    if (names.length!==count) throw Error()
    const files = await Promise.all(names.map(async name=>{
      const res = await fetch((mixed?'mixed/':'demo/')+name)
      if (!res.ok) throw Error()
      const x=mixed?[...(await sources).values()].find(row=>row.name===name):null
      const label=x?[name.split('.')[0],x.kind,x.model||x.author,x.model && x.author==='Rapidata'?'Rapidata':'',x.title].filter(Boolean).join('-').replaceAll('/','-')+'.'+name.split('.').pop():name.slice(0,2)+'-墨检自制-Python绘图.'+name.split('.').pop()
      return new File([await res.blob()],label,{type:name.endsWith('png')?'image/png':'image/jpeg'})
    }))
    await add(files,true)
  } catch { say('样图载入失败，请下载测试包后手动选择图片。') }
  finally { loading = false; stats() }
}
$('compare').onclick = () => trial(20,true)
$('sample').onclick = () => trial(2)
$('sample20').onclick = () => trial(20)
$('upload').onclick = $('choose').onclick = () => $('files').click()
$('camera').onclick = () => $('capture').click()
$('capture').onchange = $('files').onchange = e => { add([...e.target.files]); e.target.value = '' }
document.ondragover = e => { e.preventDefault(); document.body.classList.add('dragging') }
document.ondragleave = e => { if (!e.relatedTarget) document.body.classList.remove('dragging') }
document.ondrop = e => {
  e.preventDefault()
  document.body.classList.remove('dragging')
  add([...e.dataTransfer.files])
}
$('clear').onclick = () => {
  if (!confirm('清空当前列表？未下载的副本会丢失，检测历史和来源登记仍保留。')) return
  for (const r of items) {
    if (r.url) URL.revokeObjectURL(r.url)
    if (r.out) URL.revokeObjectURL(r.out)
  }
  items = []
  $('list').replaceChildren()
  $('batch').value = ''
  say('')
  select(0)
  stats()
}
function fields(r) {
  return [r.name,r.fmt,r.hash,r.err?'读取失败':r.hit?'发现声明':'未检出',r.hit,
    r.meta?JSON.stringify(r.meta):'',r.source,r.rights,r.author,r.out?'已回读':'',r.err,
    r.proof,r.err?'无法登记':registered(r)?'已登记':'待登记',r.outMeta?JSON.stringify(r.outMeta):'',r.hints,r.reference?.kind,r.reference?.model,r.reference?.source,r.reference?.license,
    r.err?'':verdict(r), displayScore(r),r.assessment?.model,r.assessment?.reason,r.time,r.elapsed,r.scaled?'缩放初筛 · 原图隐式标识未完整检查':'']
}
$('export').onclick = () => {
  const rows = [['文件','格式','SHA256','显式判断','命中文字','原图隐式','素材来源','授权','生成服务','标识副本','错误',
    '原始链接或授权凭证','来源登记状态','副本隐式','元数据线索（未验签）','样本来源类型','样本模型','样本出处','样本许可','像素模型判断','AI 特征分（0–100）','鉴别模型','模型备注','检测时间','处理耗时（毫秒）','大图说明'],...items.map(fields)]
  downloadCSV(rows,'作品来源登记.csv')
}
function downloadCSV(rows,filename) {
  const csv = rows.map(row=>row.map(value=>{
    let s = String(value??'')
    if (/^\s*[=+@-]/.test(s)) s = "'"+s
    return '"'+s.replaceAll('"','""')+'"'
  }).join(',')).join('\r\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}))
  a.download = filename
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}

// Store result summaries only. Never persist files, object URLs, or full OCR text.
const logKey = 'mojian.history.v1'
let logRows = []
function readLog() {
  try {
    const records = JSON.parse(localStorage.getItem(logKey) || '[]')
    if (Array.isArray(records)) logRows = records.filter(r=>r && typeof r.name==='string').slice(0,100)
  } catch { storageWarning() }
  $('historyCount').textContent = logRows.length
  $('recent').hidden=!logRows.length
  $('recent').textContent=logRows.length?'最近检测　'+logLabel(logRows[0])+'　·　'+logRows[0].name+'　查看历史 ›':''
}
function updateLog(change) {
  readLog()
  logRows = change(logRows).slice(0,100)
  try { localStorage.setItem(logKey,JSON.stringify(logRows)) }
  catch { storageWarning() }
  $('historyCount').textContent = logRows.length
  $('recent').hidden=!logRows.length
  $('recent').textContent=logRows.length?'最近检测　'+logLabel(logRows[0])+'　·　'+logRows[0].name+'　查看历史 ›':''
  if ($('historyDialog').open) renderLog()
}
function remember(r) {
  const entry = {id:r.id,time:r.time,name:r.name,hash:r.hash,elapsed:r.elapsed,
    fmt:r.fmt,size:r.size,err:r.err,assessment:r.assessment,scaled:r.scaled,
    hit:String(r.hit||'').slice(0,150),meta:!!r.meta,hints:r.hints,demo:r.demo}
  for (const k of keys) entry[k] = r[k]
  updateLog(rows=>[entry,...rows])
}
function pixelComparison(r) {
  const x={assessment:r.assessment.pixel}
  const y=x.assessment.review
  return '像素模型 · '+verdict(x)+(y?'　双尺度复核 · '+verdict({assessment:y}):'')+
    (x.assessment.verdict!==r.assessment.verdict || (y && y.verdict!==r.assessment.verdict)?'。判断有分歧，请核对原图及来源。':'')
}
function reviewText(r) {
  const x={assessment:r.assessment.review}
  return '双尺度复核　'+verdict(x)+' · '+displayScore(x)+' 分'+(x.assessment.verdict!==r.assessment.verdict?'（与原判断不同）':'')
}
function logDetails(r) {
  if (r.err) return '检测失败 · '+r.err
  return [
    r.fmt+' · '+r.size+(r.scaled?' · 已缩放检测，原图隐式标识需复核':''),
    r.assessment?.reason,
    r.assessment?.pixel && pixelComparison(r),
    '模型　'+(r.assessment?.model || r.assessment?.reason || '未返回'),
    r.assessment?.review && reviewText(r),
    '显式标识　'+(r.hit||'未检出 · 需复核'),
    '隐式标识　'+(r.meta?'读到 AIGC 字段':r.hints||(r.scaled?'未完整检查':'未检出支持的字段')),
    '素材来源　'+(r.source||'待登记')+' · '+r.rights,
    r.author && '生成服务　'+r.author, r.proof && '凭证　'+r.proof,
    r.written && '已生成并回读标识副本', 'SHA-256　'+r.hash
  ].filter(Boolean).join('\n')
}
function logLabel(r) {
  return r.err?'检测失败':verdict(r)+(displayScore(r)?' · '+displayScore(r)+' 分':'')
}
function filteredRows() {
  const q = $('historySearch').value.trim().toLowerCase()
  return logRows.filter(r=>!q || [r.name,r.time,logLabel(r),logDetails(r)].join(' ').toLowerCase().includes(q))
}
function renderLog() {
  const list = $('historyRows'), results = filteredRows()
  const reviewed=results.filter(r=>r.truth)
  $('reviewStats').textContent='已复核 '+reviewed.length+' 条 · 一致 '+reviewed.filter(r=>r.truth===r.assessment?.verdict).length+' 条。人工复核仅用于对照，不参与模型判断。'
  list.replaceChildren()
  $('historyExport').disabled = !results.length
  $('erase').disabled = !logRows.length
  if (!results.length) list.textContent = logRows.length?'没有匹配的记录':'暂无检测记录，上传图片后会自动保存。'
  for (const r of results) {
    const row = document.createElement('article')
    row.className='row'
    const details=document.createElement('details'), summary=document.createElement('summary')
    const title=document.createElement('strong'), subtitle=document.createElement('small')
    title.textContent=r.name
    subtitle.textContent=(r.demo?'样图 · ':'')+r.time+' · '+(r.elapsed/1000).toFixed(2)+' 秒'
    const result=document.createElement('span')
    result.textContent=logLabel(r)
    if (r.truth) result.textContent+=r.truth===r.assessment?.verdict?' · 复核一致':' · 复核不符'
    summary.append(title,'　',result,subtitle)
    const description=document.createElement('p')
    description.textContent=logDetails(r)
    details.append(summary,description)
    if (!r.err) {
      const review=document.createElement('select')
      review.setAttribute('aria-label','人工核实来源')
      for (const [v,t] of [['','人工复核 · 未确认'],['photo','已核实为实拍'],['ai','已核实为 AI 生成']]) review.add(new Option(t,v))
      review.value=r.truth||''
      review.onchange=()=>{
        updateLog(rows=>rows.map(x=>x.id===r.id?{...x,truth:review.value}:x))
      }
      details.append(review)
    }
    const remove=document.createElement('button')
    remove.className='link'
    remove.textContent='删除'
    remove.onclick=()=>{
      if (confirm('删除这条检测历史？已登记的素材来源仍保留。')) updateLog(rows=>rows.filter(x=>x.id!==r.id))
    }
    row.append(details,remove)
    list.append(row)
  }
}
$('historyOpen').onclick=()=>{
  readLog()
  $('historySearch').value=''
  renderLog()
  $('historyDialog').showModal()
  $('historyDialog').scrollTop=0
}
$('recent').onclick=()=>$('historyOpen').click()
$('historySearch').oninput=renderLog
$('historyClose').onclick=()=>$('historyDialog').close()
$('erase').onclick=()=>{
  if (confirm('清空此浏览器的全部检测历史？此操作无法撤销，当前列表和来源登记仍保留。')) updateLog(()=>[])
}
$('historyExport').onclick=()=>downloadCSV([
  ['检测时间','文件名','方式','模型判断','AI 特征分','耗时（秒）','显式标识','隐式标识或线索','来源','授权','生成服务','凭证','缩放检测','标识副本','SHA256','错误','人工复核真值','双尺度复核','像素对照','鉴别依据'],
  ...filteredRows().map(r=>[r.time,r.name,r.demo?'样图':'上传',r.err?'失败':verdict(r),displayScore(r),(r.elapsed/1000).toFixed(3),
    r.err?'':r.hit||'未检出',r.err?'':r.meta?'发现标识':r.hints||(r.scaled?'未完整检查':'未检出'),
    r.source,r.rights,r.author,r.proof,r.scaled?'是':'',r.written?'已回读':'',r.hash,r.err,r.truth,r.assessment?.review?reviewText(r):'',r.assessment?.pixel?pixelComparison(r):'',r.assessment?.reason])
],'墨检-检测历史.csv')
window.addEventListener('storage',e=>{
  if (!e.key || e.key===logKey) { readLog(); if ($('historyDialog').open) renderLog() }
})
readLog()
$('shareOpen').onclick=()=>{
  $('qr').src='qr.png'
  $('copyLink').textContent='复制链接'
  $('share').showModal()
}
$('shareClose').onclick=()=>$('share').close()
$('copyLink').onclick=async()=>{
  try {
    await navigator.clipboard.writeText($('address').href)
    $('copyLink').textContent='已复制'
  } catch { $('copyLink').textContent='请长按网址复制' }
}

stats()
show()
