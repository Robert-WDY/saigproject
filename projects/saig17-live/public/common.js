'use strict'
const $ = id => document.getElementById(id)
const esc = x => String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;")
const money = n => '¥' + (n/100).toFixed(2).replace(/\.00$/,'')
const number = t => '#' + String(t.id).padStart(3,'0')
const label = t => t.mode==='打包'?'打包':'堂食 · '+(t.seat?'桌'+t.seat:t.id?'桌2（默认）':'待选桌号')
const states = ['等待接单','制作中','可取餐']
const timeOf = t => new Date(t.created).toLocaleTimeString('zh-CN',{hour12:false})
const categories = ['面食','主食','炒菜','热菜','凉菜','小菜','汤羹','小吃','甜品','饮品']
const hasPhoto = d => /^[a-f0-9]{64}$/.test(d.art)
const artUrl = d => hasPhoto(d)?apiBase+'photo/'+d.art:'./'+(/^[a-z0-9_-]+$/.test(d.art)?d.art:'side')+'.svg'
const logo = '<svg viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.7" stroke-linecap="round"><path d="M7 23h34q-4 15-17 15T7 23ZM17 41h14M14 18Q11 10 19 10h6M20 18q0-5 5-4M27 18l9-14M32 19l10-11M13 28h22"/></svg>'
document.querySelector('.logo').innerHTML=logo
const apiBase=location.pathname.startsWith('/saig17/')?'/saig17/api/':'/api/'
async function api(name, body){
  const ctrl=new AbortController(), timer=setTimeout(()=>ctrl.abort(),body?.photo?25000:6500)
  try {
    let res=await fetch(apiBase+(name==='menu'?'menu?v=2':name),{signal:ctrl.signal,...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})})
    let data=await res.json()
    if(!res.ok) throw Object.assign(Error(data.error),{status:res.status})
    return data
  } catch(e){
    if(e.status)throw e
    throw Error('连接中断，请检查网络后重试')
  } finally {clearTimeout(timer)}
}
let toastTimer
function toast(text){
  let el=$('toast')
  ;($('sheet').open?$('sheet'):document.body).append(el)
  el.textContent=text
  el.hidden=false
  clearTimeout(toastTimer)
  toastTimer=setTimeout(()=>el.hidden=true,3600)
}
function openSheet(title,html){
  $('title').textContent=title
  $('body').innerHTML=html
  if(!$('sheet').open)$('sheet').showModal()
  $('sheet').scrollTop=0
}
document.querySelector('.close')?.addEventListener('click',()=>$('sheet').close())
function lines(t){
  return t.items.map(i=>'<div class="line"><b>'+esc(i.name)+'<small>'+money(i.price)+' / 份</small></b><span>'+i.qty+' 份</span><strong>'+money(i.price*i.qty)+'</strong></div>').join('')
}

async function readOrders(endpoint, body){
  try{return await api(endpoint,body)}
  catch(e){
    if(!navigator.onLine||e.status&&e.status<500)throw e
    await new Promise(resolve=>setTimeout(resolve,350))
    return api(endpoint,body)
  }
}
function historyCard(t, index=null){
  const when=new Date(t.created).toLocaleString('zh-CN',{hour12:false})
  const action=index===null?'':'<button class="wide dark" data-receipt="'+index+'">查看订单进度</button>'
  return '<details class="historyCard"><summary><div class="flex"><b>'+number(t)+'　'+label(t)+'</b><span class="statusMark">'+states[t.state]+'</span></div>'+
    '<small>'+when+'</small><div class="flex"><span class="brief">'+t.items.map(i=>esc(i.name)+' '+i.qty+' 份').join('、')+'</span><strong>'+money(t.total)+'</strong></div></summary>'+
    '<div class="breakdown">'+lines(t)+(t.note?'<p>备注　'+esc(t.note)+'</p>':'')+action+'</div></details>'
}

// A single revision orders both full snapshots and deletions across SSE and polling.
let lastMenuRevision=-1
function unpackMenu(packet){
  if(Array.isArray(packet))return lastMenuRevision<0?packet:null
  if(!packet||!Array.isArray(packet.menu)||!Number.isInteger(packet.revision)||packet.revision<lastMenuRevision)return null
  lastMenuRevision=packet.revision
  return packet.menu
}
function watchMenu(apply,refresh,initial=false){
  let stream=null,live=false,lastCheck=Date.now(),failures=0
  function stop(){
    stream?.close()
    stream=null
    live=false
  }
  function connect(){
    if(!window.EventSource || stream || !navigator.onLine)return
    stream=new EventSource(apiBase+'menu-stream?v=2')
    stream.onmessage=e=>{
      const next=JSON.parse(e.data)
      apply(next)
      live=true
      failures=0
      lastCheck=Date.now()
    }
    stream.onerror=()=>{
      live=false
      if(stream?.readyState===EventSource.CLOSED)stop()
    }
  }
  function resume(){
    if(document.hidden || !navigator.onLine)return
    failures=0
    connect()
    refresh()
  }
  function offline(){
    stop()
    if($('notice')){
      $('notice').dataset.offline='1'
      $('notice').textContent='网络已断开，选菜已保留。联网后自动更新。'
    }
  }
  if(navigator.onLine){connect();if(!initial)refresh()}
  else offline()
  setInterval(()=>{
    if(document.hidden || !navigator.onLine)return
    const delay=live?8000:Math.min(8000,1000*2**failures)
    if(Date.now()-lastCheck<delay)return
    lastCheck=Date.now()
    if(!live && !stream)connect()
    refresh()
    if(!live && $('notice')?.dataset.offline)failures=Math.min(3,failures+1)
  },1000)
  window.addEventListener('offline',offline)
  window.addEventListener('online',resume)
  window.addEventListener('pagehide',stop)
  window.addEventListener('pageshow',e=>{if(e.persisted)resume()})
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)resume()})
}
