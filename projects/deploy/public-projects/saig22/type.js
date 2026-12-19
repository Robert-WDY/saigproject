// Font assets ship with the site. Names and addresses never enter a font request.
const typeChoices=['LongCang','LongCang','LongCang'],typeLoads=new Map(),typeReady=new Set()
function typeface(i){return typeChoices[i]}
function useFace(name){
 if(typeLoads.has(name))return typeLoads.get(name)
 const face=new FontFace(name,'url("'+name+'.woff2") format("woff2")')
 const promise=face.load().then(loaded=>{
  document.fonts.add(loaded)
  typeReady.add(name)
  document.querySelectorAll('#grid .media').forEach((btn,i)=>{
   if(typeface(i)===name&&job?.cards[i]?.status==='done'&&pics[i])btn.replaceChildren(draw(i,0))
  })
  if(job&&!el('#edit').hidden&&product===0&&typeface(selected)===name){
   el('#typeStatus').textContent=''
   updateArt(selected,0,reverse)
  }
 }).catch(err=>{
  typeLoads.delete(name)
  if(typeface(selected)===name)el('#typeStatus').textContent='字体暂未加载，点击字体可重试。'
  throw err
 })
 typeLoads.set(name,promise)
 return promise
}
function prepareFaces(targets){
 return Promise.all([...new Set(targets.map(typeface))].map(useFace))
}
function syncType(i,j){
 el('#lettering').hidden=j!==0
 if(j!==0)return
 for(const btn of document.querySelectorAll('#lettering button'))btn.setAttribute('aria-pressed',String(btn.value===typeface(i)))
 el('#typeStatus').textContent=typeReady.has(typeface(i))?'':'正在加载字体…'
 useFace(typeface(i)).catch(()=>{})
}
document.querySelectorAll('#lettering button').forEach(btn=>{
 btn.onclick=()=>{
  if(pending||exporting)return
  typeChoices[selected]=btn.value
  syncType(selected,0)
  if(typeReady.has(btn.value)){
   document.querySelectorAll('#grid .media')[selected]?.replaceChildren(draw(selected,0))
   updateArt(selected,0,reverse)
  }
 }
})
