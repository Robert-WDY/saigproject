'use strict'
const $=id=>document.getElementById(id)
const channel=new URLSearchParams(location.search).get('channel')
const presets={
  patrol:['现场上报','巡查员对点位情况作简短说明，提交总台核实。','巡查说明','03','P04','步道旁有倒地姿态，请值班员优先核实。'],
  hotline:['来电登记','将模拟来电整理为提示，无需记录来电人信息。','来电摘要','02','P02','有来电反映路口通行拥挤，请核对两轮车通行情况。'],
  sensor:['点位模拟','模拟点位设备上报，类型和级别由演练人员指定。','点位说明','01','P01','入口客流变化较快，请人工核对现场通行空间。']
}
const relay=window.BroadcastChannel?new BroadcastChannel('jiang-an-changes'):null
let cfg,version='',loading=false,again=false,sending=false,online=false,lastSent=null
const serial=id=>'J'+String(id).padStart(4,'0')
const statusName={pending:'待人工复核',confirmed:'已确认 · 待处置',resolved:'已处置',false:'已标记误报'}
function element(tag,content,cls=''){
  const el=document.createElement(tag)
  el.textContent=content
  el.className=cls
  return el
}
async function request(path,body){
  const response=await fetch(path,{headers:{'X-Desk-Token':cfg?.token||'','Content-Type':'application/json'},
    method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(6500)})
  const data=await response.json()
  if(!response.ok)throw Error(data.error)
  return data
}
function draw(events){
  const last=events.find(e=>e.id===lastSent)
  if(last&&!sending)$('feedback').textContent=serial(last.id)+' · '+statusName[last.status]
  const open=new Set([...document.querySelectorAll('#receipts details[open]')].map(el=>el.dataset.id))
  const counts=Object.keys(statusName).map(key=>events.filter(e=>e.status===key).length)
  $('tally').replaceChildren(...['待复核','待处置','已处置','误报'].map((title,i)=>{
    const box=element('span',title);box.append(element('b',counts[i]));return box
  }))
  $('receipts').replaceChildren()
  if(!events.length)$('receipts').textContent='暂无回执，发送后可在这里查看进度。'
  for(const e of events){
    const item=document.createElement('details')
    item.dataset.id=e.id;item.dataset.status=e.status;item.open=open.has(String(e.id))
    const summary=element('summary','')
    const head=element('div','')
    head.append(element('b',serial(e.id)+' · '+e.title),element('span',statusName[e.status],'badge '+e.status))
    const sub=element('small',cfg.cameras[e.camera]+' · '+e.created.slice(5).replace('T',' ')+' · '+e.origin)
    if(e.urgent)sub.prepend(element('em','重要'))
    const log=e.logs.at(-1)
    summary.append(head,sub,element('p',(e.revision===1?'上报内容':'最新回执')+'　'+log.note),
      element('small',log.operator+' · '+log.at.slice(11)+'　查看 '+e.revision+' 条记录','recMeta'))
    item.append(summary)
    for(const r of e.logs){
      item.append(element('small',r.at.replace('T',' ')+'　'+r.operator+' · '+cfg.actions[r.action]),element('p',r.note))
    }
    $('receipts').append(item)
  }
}
async function sync(){
  if(loading){again=true;return}
  loading=true
  try{
    const data=await request('/api/channel/'+channel)
    const latest=data.events.map(e=>e.revision).join(',')
    if(latest!==version||!online){draw(data.events);version=latest}
    $('type').querySelector('[value="08"]').disabled=!data.special.until
    $('live').textContent='已同步 · '+data.now.slice(11)
    online=true
  }catch(error){
    online=false;$('live').textContent='同步中断，请检查服务或刷新'
  }finally{
    $('send').disabled=!online||sending;loading=false
    if(again){again=false;sync()}
  }
}
async function start(){
  if(!Object.hasOwn(presets,channel))throw Error('请从总台选择来源平台')
  cfg=await request('/api/session')
  const [title,intro,field,source,place,message]=presets[channel]
  document.body.dataset.kind=channel
  document.title=cfg.channels[channel]+' · 江岸演练'
  $('name').textContent=cfg.channels[channel];$('symbol').innerHTML=icon(channel,25)
  $('composeTitle').textContent=title;$('intro').textContent=intro;$('field').textContent=field
  for(const [id,topic] of Object.entries(cfg.topics))$('type').add(new Option('#'+id+'  '+topic[0],id))
  for(const [id,name] of Object.entries(cfg.cameras))$('place').add(new Option(id+'  '+name,id))
  $('type').value=source;$('place').value=place;$('message').value=message;$('important').checked=channel==='patrol'
  $('sendForm').onsubmit=async ev=>{
    ev.preventDefault()
    if(sending||!online)return
    const msg=$('message').value.trim()
    if(!msg){$('feedback').textContent='请填写演练说明';return}
    sending=true;$('send').disabled=true;$('feedback').textContent='发送中…'
    try{
      const event=await request('/api/events',{channel,source:$('type').value,camera:$('place').value,
        urgent:$('important').checked,message:msg})
      relay?.postMessage('changed')
      lastSent=event.id
      $('feedback').textContent=serial(event.id)+' 已送达总台'
      $('message').value=''
    }catch(error){lastSent=null;$('feedback').textContent=error.name==='Error'?error.message:'请先核对回执，避免重复发送'}
    finally{sending=false;await sync()}
  }
  if(relay)relay.onmessage=sync
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()})
  await sync()
  setInterval(sync,1200)
}
start().catch(()=>{$('live').textContent='请从电脑总台打开模拟平台'})
