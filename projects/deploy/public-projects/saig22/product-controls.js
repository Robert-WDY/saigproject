function syncControls(i,j){
 el('#shapes').hidden=j!==2
 el('#toteInfo').hidden=j!==1
 el('#knife').hidden=j!==2
 syncStudio(i,j)
 syncCrop(i)
 el('#dieOptions').querySelectorAll('button').forEach((btn,k)=>btn.setAttribute('aria-pressed',String(choices[i]===k)))
}
for(const [k,[name,w,h,d]] of dies.entries()){
 const btn=node('button')
 btn.innerHTML='<svg aria-hidden="true" width="36" height="30" viewBox="-2 -2 '+(w+4)+' '+(h+4)+'"><path d="'+d+'" fill="currentColor"/></svg>'+name
 btn.onclick=()=>{if(!exporting){choices[selected]=k;preview(2)}}
 el('#dieOptions').append(btn)
}
const cropFields={pan:'x',panY:'y',zoom:'zoom'}
function syncCrop(i){
 for(const [id,key] of Object.entries(cropFields)){
  const slider=el('#'+id),val=crops[i][key]
  slider.value=val
  slider.nextElementSibling.value=key==='zoom'?val+'%':val===50?'居中':(key==='x'?(val<50?'左':'右'):(val<50?'上':'下'))+Math.abs(val-50)
 }
}
function adjustCrop(id,val){
 if(exporting||pending)return
 const i=selected,field=cropFields[id],crop=crops[i],im=pics[i]
 crop[field]=val
 const [,,w,h]=spec(i,2)
 const {w:width,h:height}=placement(im,i,2)
 const tightX=width-w<.1,tightY=height-h<.1
 if(field==='zoom'){
  if(tightX)crop.x=50
  if(tightY)crop.y=50
 }else if(val!==50&&(field==='x'?tightX:tightY)){
  crop.zoom=Math.max(crop.zoom,115)
 }
 syncCrop(i)
 updateArt(i,2,false)
 if(!im.dataset.preview)el('#measure').textContent=el('#measure').textContent.split(' · 原图')[0]+' · 原图约 '+placement(im,i,2).ppi+' ppi'
}
for(const id of Object.keys(cropFields))el('#'+id).oninput=e=>adjustCrop(id,+e.target.value)
el('#centerCrop').onclick=()=>{crops[selected]=centeredCrop();preview(2)}
el('#knife').onclick=()=>save(knife(selected),knifeName(selected))
async function originalImage(i){
 if(!pics[i].dataset.preview)return
 const im=new Image;im.src=job.cards[i].image;await im.decode()
 im.dataset.key=job.cards[i].sha256;pics[i]=im
}

