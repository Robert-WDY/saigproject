'use strict'
const kitchen=location.pathname==='/kitchen'
$(kitchen?'kitchen':'store').hidden=false
document.querySelector('a[href="'+location.pathname+'"]').setAttribute('aria-current','page')
let data=[],signature='',audio=null,loading=false
$('archive').onclick=()=>{
  openSheet('全店历史订单','<div class="archiveTools"><label for="filterSeat">查看范围</label>'+
    '<select id="filterSeat"><option value="">全部订单</option><option value="0">打包</option>'+
    Array.from({length:99},(_,i)=>'<option value="'+(i+1)+'">桌'+(i+1)+'</option>').join('')+
    '</select><button id="reloadArchive">刷新</button></div><div id="archiveList"></div><button id="moreArchive" class="wide" hidden>加载更早订单</button>')
  const list=$('archiveList'), filter=$('filterSeat'), more=$('moreArchive')
  let before=0, serial=0
  async function load(reset){
    const request=++serial
    if(reset){before=0;list.innerHTML=''}
    more.hidden=false
    more.disabled=true
    more.textContent='正在查询…'
    try{
      const result=await readOrders('archive',{seat:filter.value===''?null:Number(filter.value),before})
      if(request!==serial||!list.isConnected)return
      if(!result.orders.length&&!before)list.innerHTML='<p class="empty">这里还没有订单</p>'
      list.insertAdjacentHTML('beforeend',result.orders.map(t=>historyCard(t)).join(''))
      if(result.orders.length)before=result.orders[result.orders.length-1].id
      more.hidden=!result.more
      more.textContent='加载更早订单'
    }catch(e){
      if(request===serial){more.textContent='重新加载';toast(e.message)}
    }finally{if(request===serial)more.disabled=false}
  }
  more.onclick=()=>load(false)
  filter.onchange=$('reloadArchive').onclick=()=>load(true)
  load(true)
}
$('archive').disabled=false
function beep(){
  if(!audio)return
  const osc=audio.createOscillator(),gain=audio.createGain()
  osc.connect(gain).connect(audio.destination)
  osc.frequency.value=740
  osc.frequency.setValueAtTime(980,audio.currentTime+.14)
  gain.gain.value=.18
  gain.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.6)
  osc.start()
  osc.stop(audio.currentTime+.6)
}
$('audio').onclick=async()=>{
  try{
    if(audio){await audio.close();audio=null}
    else {audio=new AudioContext();await audio.resume();beep()}
    $('audio').textContent=audio?'关闭新单提示音':'开启新单提示音'
  }catch{toast('此设备无法播放声音')}
}
function board(){
  $('columns').innerHTML=['待接单','制作中','可取餐'].map((title,state)=>{
    let ts=data.filter(t=>t.state===state)
    if(state<2)ts.reverse()
    return '<section><h2>'+title+' <span>'+ts.length+'</span></h2>'+ (ts.map(t=>
      '<article class="order"><div class="flex"><strong>'+number(t)+'</strong><b>'+label(t)+'</b></div><small>'+new Date(t.created).toLocaleDateString('zh-CN')+'　'+timeOf(t)+'</small>'+lines(t)+
      (t.note?'<p class="warn">备注　'+esc(t.note)+'</p>':'')+'<div class="flex due">应收<strong>'+money(t.total)+'</strong></div>'+
      (state===2?'':'<button class="wide '+(state?'dark':'primary')+'" data-step="'+t.id+'">'+(state?'通知取餐':'接单制作')+'</button>')+'</article>').join('')||
      '<div class="empty">暂无'+title+'订单</div>')+'</section>'
  }).join('')
}
$('columns').onclick=e=>{
  if(!e.target.dataset.step)return
  const t=data.find(x=>x.id===Number(e.target.dataset.step))
  change('step',{id:t.id,state:t.state},e.target)
}
function rows(){
  $('menuStats').textContent=data.length+' 道菜品 · '+data.filter(d=>d.sold).length+' 道售罄　保存后自动同步至顾客页'
  $('rows').innerHTML=data.map(d=>'<div class="row '+(d.sold?'out':'')+'"><img loading="lazy" src="'+artUrl(d)+'" alt="">'+
    '<div><b>'+esc(d.name)+'</b><small>'+[d.category,d.flavor,d.sold?'已售罄':''].filter(Boolean).map(esc).join(' · ')+'</small></div>'+
    '<strong>'+money(d.price)+'</strong><div class="rowActions"><button data-edit="'+d.id+'">编辑</button>'+
    '<button class="'+(d.sold?'dark':'stop')+'" data-sold="'+d.id+'">'+(d.sold?'恢复':'售罄')+'</button>'+
    '<button class="remove" data-delete="'+d.id+'">删除</button></div></div>').join('')||'<p class="empty">菜单为空，点击「新增菜品」开始添加。</p>'
}
async function change(name,obj,btn){
  btn.disabled=true
  try {
    const result=await api(name,obj)
    if($('sheet').open)$('sheet').close()
    if(name==='edit'){applyRows(result);toast(obj.delete?'菜品已删除':'菜单已保存')}
    else await refresh()
  }catch(e){toast(e.message)}
  finally{btn.disabled=false}
}
$('rows').onclick=e=>{
  const b=e.target
  const d=data.find(x=>x.id===Number(b.dataset.edit||b.dataset.sold||b.dataset.delete))
  if(!d)return
  if(b.dataset.delete){
    openSheet('删除菜品','<p class="deleteText">确定删除「<b>'+esc(d.name)+'</b>」吗？删除后无法恢复，已下单的记录会保留。暂时不卖可以标为售罄。</p>'+
      '<div class="flex"><button id="cancelDelete">取消</button><button id="confirmDelete" class="primary">确认删除</button></div>')
    $('cancelDelete').onclick=()=>$('sheet').close()
    $('confirmDelete').onclick=e=>change('edit',{id:d.id,ver:d.ver,delete:true},e.target)
  }else if(b.dataset.sold)change('edit',{...d,sold:1-d.sold},b)
  else edit(d)
}
$('add').onclick=()=>edit({id:0,name:'',category:'面食',detail:'',flavor:'',price:0,sold:0})
async function compressPhoto(file){
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>12*1024*1024)
    throw Error('请选择 12 MB 以内的 JPG、PNG 或 WebP 图片')
  const img=new Image(), url=URL.createObjectURL(file)
  try{
    img.src=url
    await img.decode()
    const canvas=document.createElement('canvas')
    const ctx=canvas.getContext('2d')
    let scale=Math.min(1,900/Math.max(img.naturalWidth,img.naturalHeight))
    for(let i=0;i<4;i++,scale*=.7){
      canvas.width=Math.max(1,Math.round(img.naturalWidth*scale))
      canvas.height=Math.max(1,Math.round(img.naturalHeight*scale))
      ctx.fillStyle='white'
      ctx.fillRect(0,0,canvas.width,canvas.height)
      ctx.drawImage(img,0,0,canvas.width,canvas.height)
      const encoded=canvas.toDataURL('image/jpeg',.84)
      if(encoded.startsWith('data:image/jpeg;base64,')&&encoded.length<580000)return encoded
    }
  }finally{URL.revokeObjectURL(url)}
  throw Error('请换一张较小的图片')
}
function edit(d){
  const choices=[...new Set([...categories,...data.map(x=>x.category)])]
  openSheet(d.id?'编辑菜品':'新增菜品','<form id="editor">'+
    '<div class="photoBox"><img id="preview" src="'+artUrl(d)+'" alt="菜品预览"><div><label class="pickPhoto">上传图片<input id="photoFile" type="file" accept="image/jpeg,image/png,image/webp"></label>'+
    '<small id="photoHint" role="status">选填 · JPG、PNG、WebP，限 12 MB</small>'+
    '<label class="check" id="removeLine" '+(hasPhoto(d)?'':'hidden')+'><input type="checkbox" id="removePhoto"> 使用默认图</label></div></div>'+
    '<label>菜名<input required maxlength="20" name="name" placeholder="填写菜品名称"></label>'+
    '<div class="editPair"><label>分类<select name="category">'+choices.map(c=>'<option value="'+esc(c)+'">'+esc(c)+'</option>').join('')+'<option value="">＋ 自定义分类</option></select></label>'+
    '<label>价格（元）<input type="number" inputmode="decimal" name="price" required min=".01" max="9999.99" step=".01" placeholder="0.00"></label></div>'+
    '<label hidden id="customLine">新分类名称<input id="customCategory" maxlength="12" placeholder="例如，砂锅菜"></label>'+
    '<label>口味（选填）<input name="flavor" maxlength="8" placeholder="例如，酱香"></label>'+
    '<label>主要配料（选填）<input name="detail" maxlength="45" placeholder="例如，面条、黄瓜丝"></label>'+
    '<label class="check"><input type="checkbox" name="sold"> 已售罄</label>'+
    '<button class="primary wide">保存菜品</button></form>')
  const form=$('editor'), fields=form.elements, save=form.querySelector('button')
  const preview=$('preview'), picker=$('photoFile'), hint=$('photoHint'), reset=$('removePhoto'), line=$('removeLine')
  for(const key of ['name','category','flavor','detail'])fields[key].value=d[key]
  fields.price.value=d.price?(d.price/100).toFixed(2):''
  fields.sold.checked=!!d.sold
  fields.category.onchange=()=>{
    $('customLine').hidden=!!fields.category.value
    $('customCategory').required=!fields.category.value
    if(!fields.category.value)$('customCategory').focus()
  }
  let encoded=''
  const fallback=()=>artUrl({art:['面食','主食'].includes(fields.category.value)?'plain':['饮品','汤羹'].includes(fields.category.value)?'cup':'side'})
  function refreshPreview(){
    preview.src=reset.checked?fallback():encoded||(d.id?artUrl(d):fallback())
    hint.textContent=reset.checked?'保存后使用默认图':encoded?'已选好，保存后生效':'选填 · JPG、PNG、WebP，限 12 MB'
  }
  reset.onchange=refreshPreview
  fields.category.addEventListener('change',refreshPreview)
  refreshPreview()
  picker.onchange=async()=>{
    const file=picker.files[0]
    if(!file)return
    save.disabled=picker.disabled=reset.disabled=true
    hint.textContent='正在处理图片…'
    try{
      encoded=await compressPhoto(file)
      reset.checked=false
      line.hidden=false
      refreshPreview()
    }catch(e){hint.textContent=e.name==='Error'?e.message:'图片无法读取，请重新选择'}
    finally{picker.value='';save.disabled=picker.disabled=reset.disabled=false}
  }
  form.onsubmit=e=>{
    e.preventDefault()
    if(save.disabled)return
    const values=Object.fromEntries(new FormData(form))
    if(!values.category)values.category=$('customCategory').value.trim()
    if(reset.checked)values.removePhoto=true
    else if(encoded)values.photo=encoded.split(',')[1]
    change('edit',{...d,...values,price:Math.round(Number(values.price)*100),sold:+fields.sold.checked},save)
  }
}
async function qr(){
  const value=$('seat').value,seat=Number(value)
  $('print').disabled=true
  $('qr').textContent=''
  $('link').removeAttribute('href')
  $('link').textContent=''
  if(!/^\d{1,2}$/.test(value))return $('qr').textContent='请输入 0 至 99 的整数'
  try{
    const {base}=await api('desk')
    const url=base+(seat?'?table='+seat:'')
    const res=await fetch('/api/qr',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({seat})})
    if(!res.ok)throw Error()
    const svg=await res.text()
    if($('seat').value!==value)return
    $('qr').innerHTML=svg
    $('desk').textContent=(seat?'桌'+seat+' · ':'')+'扫码点单'
    $('link').href=url
    $('link').textContent=url
    $('print').disabled=false
    if(base.includes('127.0.0.1')){
      $('qr').textContent='本机预览模式。连接可信 Wi-Fi 后启动现场版生成手机点单码。'
      $('print').disabled=true
    }
  }catch{$('qr').textContent='生成失败，请检查服务与二维码依赖'}
}
$('seat').oninput=qr
$('print').onclick=()=>window.print()
function applyRows(packet){
  const next=unpackMenu(packet)
  if(!next)return
  $('notice').textContent=''
  const key=JSON.stringify(next)
  if(key!==signature){signature=key;data=next;rows()}
}
async function refresh(){
  if(loading)return
  loading=true
  try{
    const next=await api(kitchen?'list':'menu')
    if(!kitchen)return applyRows(next)
    $('notice').textContent=''
    const key=JSON.stringify(next)
    if(kitchen)$('online').textContent='● 已连接　每秒收单 · 更新于 '+new Date().toLocaleTimeString('zh-CN')+'　更早记录请看历史订单'
    if(signature!==key){
      if(kitchen&&next.some(t=>t.state===0&&!data.some(a=>a.id===t.id)))beep()
      signature=key;data=next
      if(kitchen)board()
      else rows()
    }
  }catch(e){$('notice').textContent=e.message;if(kitchen)$('online').textContent='收单暂停，正在自动重连'}
  finally{loading=false}
}
if(!kitchen){qr();watchMenu(applyRows,refresh)}
else{refresh();setInterval(refresh,1000)}
