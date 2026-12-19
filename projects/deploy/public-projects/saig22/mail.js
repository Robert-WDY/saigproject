const mailFields=['recipient','postcode','address']
const emptyMail=()=>({recipient:'',postcode:'',address:''})
const mailing=Array.from({length:3},emptyMail)
function hasNotes(){return messages.some(Boolean)||mailing.some(m=>Object.values(m).some(Boolean))}
function mailProblem(m){
 if(!Object.values(m).some(Boolean))return null
 if(m.postcode&&!/^[0-9]{6}$/.test(m.postcode))return ['postcode','邮编必须是 6 位数字，例如 010000。']
 if(!m.recipient.trim()||m.recipient.length>16||!/[一-龥\p{L}\p{N}]/u.test(m.recipient))return ['recipient','请填写收件人姓名，最多 16 字。']
 if(!m.postcode)return ['postcode','请填写 6 位数字邮编。']
 if(!/[\p{L}\p{N}]/u.test(m.address)||m.address.length>48)return ['address','请填写收件地址，最多 48 字。']
 return null
}
function showMailError(problem){
 el('#mailError').textContent=problem?.[1]||''
 mailFields.forEach(k=>el('#'+k).setAttribute('aria-invalid',String(problem?.[0]===k)))
}
function syncMail(j){
 el('#mail').hidden=j!==0
 for(const k of mailFields){
  const field=el('#'+k)
  if(field.value!==mailing[selected][k])field.value=mailing[selected][k]
 }
 showMailError(mailProblem(mailing[selected]))
}
function checkMail(targets){
 for(const i of targets){
  const problem=mailProblem(mailing[i])
  if(!problem)continue
  selected=i
  el('#edit').hidden=false
  preview(0,true)
  const field=el('#'+problem[0])
  field.focus({preventScroll:true})
  field.scrollIntoView({block:'center'})
  notice('第 '+(i+1)+' 张 · '+problem[1])
  return false
 }
 return true
}
function drawMail(i,label){
 const m=mailing[i]
 if(/^[0-9]{6}$/.test(m.postcode)){
  Array.from(m.postcode).forEach((s,k)=>label(s,83.6+k*6.35,16.25,4.5,4.2,'#283e45','center',1))
 }
 const address=Array.from(m.address.trim().replace(/\s+/gu,' '))
 for(let row=0;row<3;row++){
  label(address.slice(row*16,row*16+16).join(''),81,45+row*9,3.85,60,'#283e45','left',2)
 }
 label(m.recipient.trim(),81,83,4.5,60,'#283e45','left',2)
}
mailFields.forEach(k=>{
 el('#'+k).oninput=e=>{
  notice('')
  mailing[selected][k]=e.target.value
  preview(0,true)
 }
})
el('#clearMail').onclick=()=>{
 notice('')
 mailing[selected]=emptyMail()
 preview(0,true)
}
let reviseIndex=null,previousHint=''
function askRevision(i){
 if(active()||exporting)return
 notice('')
 reviseIndex=i
 el('#reviseTitle').textContent='第 '+(i+1)+' 张 · '+job.cards[i].title
 el('#changes').value=job.redraw===i&&job.stage==='error'?previousHint:''
 el('#changes').oninput()
 el('#revise').showModal()
}
el('#changes').oninput=()=>el('#letterCount').textContent=el('#changes').value.length+' / 200'
el('#cancelRevision').onclick=()=>el('#revise').close()
el('#sendRevision').onclick=()=>{
 if(!el('#revise').open||reviseIndex===null)return
 const text=el('#changes').value.trim()
 el('#revise').close()
 submit(true,reviseIndex,text)
}

