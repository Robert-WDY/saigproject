const recentKey='saig22-recent',isHistory=location.hash==='#history'
const validID=id=>typeof id==='string'&&/^[a-f0-9]{32}$/.test(id)
const sampleByID=id=>samples.find(t=>t.id===id)
const styleName=t=>['旅行水粉','木刻版画','钢笔淡彩'][Math.max(0,['Layered','Elegant','Luminous'].findIndex(s=>t?.startsWith(s)))]
const formatTime=v=>new Date(v).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false})
let favoritesOnly=false,removed=null
function readList(){
 try{
  const all=JSON.parse(localStorage.getItem(recentKey)||'[]')
  return Array.isArray(all)?all.filter(t=>t&&validID(t.id)&&typeof t.title==='string').slice(0,100):[]
 }catch{return []}
}
function storeList(list){
 try{localStorage.setItem(recentKey,JSON.stringify(list.slice(0,100)))}
 catch{notice('浏览器阻止了历史存储，请保存作品链接。')}
 updateCount()
}
function updateCount(){
 const list=readList()
 el('#count').textContent=list.length
 if(job)el('#star').textContent=list.some(t=>t.id===job.id&&t.favorite)?'★ 已收藏':'☆ 收藏这组'
}
function record(value,old){
 const index=value.cards[value.redraw]?.status==='done'?value.redraw:value.cards.findIndex(c=>c.status==='done')
 const preview=value.cards[index]?.preview
 const examplePreview=samples.some(s=>s.cards.some(c=>c.preview===preview))?preview:null
 return {id:value.id,title:value.input,start:value.start,stage:value.stage,style:styleName(value.style),
  redraw:value.redraw,examplePreview,
  titles:value.cards.map(c=>c.title).join(' · '),cover:index,favorite:!!old?.favorite,note:old?.note||''}
}
function remember(value){
 const all=readList()
 const old=all.find(t=>t.id===value.id)
 storeList([record(value,old),...all.filter(t=>t.id!==value.id)])
}
function go(hash=''){
 if(exporting||pending)return
 if(messages.some(Boolean)&&!confirm('本页寄语不会写入历史。确认离开吗？'))return
 location.hash=hash
 location.reload()
}
function control(label,act){
 const btn=node('button',label)
 btn.onclick=act
 return btn
}
function changeItem(id,fn){
 const list=readList(),row=list.find(t=>t.id===id)
 if(row){fn(row);storeList(list);if(isHistory)paintList()}
}
function toggleFavorite(t){changeItem(t.id,r=>r.favorite=!r.favorite)}
function target(t){
 const a=node('a','','tileLink')
 a.href='#'+t.id
 a.onclick=e=>{if(!e.ctrlKey&&!e.metaKey){e.preventDefault();go(t.id)}}
 return a
}
function picture(src,title){
 const img=node('img')
 img.alt=title
 img.src=src
 img.loading='lazy'
 img.onerror=()=>img.replaceWith(node('div','缩略图暂不可用','noPic'))
 return img
}
function showCases(){
 for(const [i,t] of samples.entries()){
  const box=target(t),card=t.cards[t.cover]
  const line=node('div','','row')
  const heading=node('h3')
  heading.append(node('small','0'+(i+1)),document.createTextNode(t.place.replace(/^武汉/,'')))
  line.append(heading,node('span','查看整组 ↗'))
  box.append(picture(card.preview,card.title),line,node('p',t.cards.map(c=>c.title).join(' · ')))
  el('#cases').append(box)
 }
}
function expired(t){return !sampleByID(t.id)&&(t.stage==='expired'||Date.now()-Date.parse(t.start)>30*86400000)}
function removeHistory(id){
 const all=readList()
 if(!all.length)return
 if(!confirm(id?'从当前浏览器移除这条历史？已分享的作品链接不受影响。':'清空这个浏览器的全部历史和收藏？云端作品仍按原期限保存。'))return
 removed=all
 storeList(id?all.filter(r=>r.id!==id):[])
 paintList()
}
function paintList(){
 const needle=el('#findWork').value.toLowerCase().trim()
 const all=readList(),list=all.filter(t=>(!favoritesOnly||t.favorite)&&[t.title,t.titles,t.note,t.style].join(' ').toLowerCase().includes(needle))
 el('#matches').textContent='显示 '+list.length+' / '+all.length+' 组'
 el('#undo').hidden=!removed
 el('#clearList').disabled=!all.length
 const records=el('#records')
 records.replaceChildren()
 if(!list.length)records.append(node('p',all.length?'没有符合条件的作品。':'还没有记录。打开街景案例或生成一组作品，就会出现在这里。'))
 for(const t of list){
  const sample=sampleByID(t.id),gone=expired(t)
  const label=gone?'已过期':sample?'案例':({queued:'排队中',drawing:'绘制中',search:'取材中',done:'已完成',partial:'部分完成',error:'生成失败'})[t.stage]||'查看进度'
  const box=node('article','','tile'),a=gone?node('div','','tileLink'):target(t)
  const idx=[0,1,2].includes(t.cover)?t.cover:0
  if(!gone&&(sample||t.cover>=0||t.stage==='done'))a.append(picture(sample?sample.cards[sample.cover].preview:t.examplePreview||'api/runs/'+t.id+'/'+idx+'.jpg',t.title))
  else a.append(node('div',label,'noPic'))
  a.append(node('p',label+'　'+formatTime(t.start)+'　'+(t.style||'')),node('h3',t.note||t.title))
  if(Number.isInteger(t.redraw))a.append(node('strong','单独重绘 · 第 '+(t.redraw+1)+' 张','variation'))
  if(t.note)a.append(node('p',t.title))
  if(t.titles)a.append(node('p',t.titles))
  const tools=node('div','','historyTools')
  tools.append(control(t.favorite?'★ 已收藏':'☆ 收藏',()=>toggleFavorite(t)),
    control('备注',()=>{const v=prompt('给这组作品加备注（限 30 字）',t.note||'');if(v!==null)changeItem(t.id,r=>r.note=v.trim().slice(0,30))}),
    control('移除',()=>removeHistory(t.id)))
  if(!gone)tools.append(control('打开 →',()=>go(t.id)))
  box.append(a,tools);records.append(box)
 }
}
async function syncPending(){
 const outstanding=readList().filter(t=>!expired(t)&&!sampleByID(t.id)&&(!t.style||['queued','search','drawing'].includes(t.stage)))
 for(const t of outstanding.slice(0,10)){
  try{
   const res=await fetch('api/runs/'+t.id+'/data.json')
   if(res.status===404)changeItem(t.id,v=>v.stage='expired')
   else if(res.ok){
    const value=await res.json()
    if(value.id===t.id&&value.stage!==t.stage||value.id===t.id&&!t.style)changeItem(t.id,v=>Object.assign(v,record(value,v)))
   }
  }catch{}
 }
 if(outstanding.length)setTimeout(syncPending,12000)
}
el('#backHome').onclick=()=>go()
el('#home').onclick=()=>go()
el('#openLibrary').onclick=()=>go('history')
el('#star').onclick=()=>{if(job){if(!readList().some(t=>t.id===job.id))remember(job);toggleFavorite(job)}}
el('#findWork').oninput=paintList
el('#liked').onclick=()=>{favoritesOnly=!favoritesOnly;el('#liked').setAttribute('aria-pressed',favoritesOnly);el('#liked').textContent=favoritesOnly?'★ 只看收藏':'☆ 只看收藏';paintList()}
el('#clearList').onclick=()=>removeHistory()
el('#undo').onclick=()=>{if(removed)storeList(removed);removed=null;paintList()}
window.addEventListener('storage',e=>{if(e.key===recentKey){updateCount();if(isHistory)paintList()}})
updateCount()
el('#library').hidden=!isHistory
el('#hero').hidden=isHistory
el('#showcase').hidden=isHistory||!!location.hash
if(isHistory){paintList();syncPending()}else showCases()

