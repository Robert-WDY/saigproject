const $=id=>document.getElementById(id)
const el=(tag,cls,s)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(s)n.textContent=s;return n}
const btn=(s,fn,cls)=>{const n=el('button',cls,s);n.type='button';n.onclick=fn;return n}
const audio=$('audio'), stream=$('stream'), q=$('q'), storage='jiang-an:chat-v1'
let state={en:false,turns:[],session:null}, busy=false, mic=null, speaker=null, player=null
try{const prev=JSON.parse(sessionStorage.getItem(storage));if(prev?.turns&&Date.now()-prev.time<1800000)state=prev}catch{}
function save(){try{sessionStorage.setItem(storage,JSON.stringify({...state,time:Date.now()}))}catch{}}
const tr=(a,b)=>state.en?b:a, text=(id,s)=>$(id).textContent=s
function toggleSide(show){$('room').inert=show;$('side').classList.toggle('open',show);$('shade').hidden=!show}
$('hide').onclick=$('shade').onclick=()=>toggleSide(false)
$('openList').onclick=()=>toggleSide(true)
$('share').onclick=()=>$('qr').showModal()
$('scan').onclick=$('share').onclick
document.querySelectorAll('.close').forEach(b=>b.onclick=()=>b.parentElement.close())
document.addEventListener('keydown',e=>{if(e.key==='Escape')toggleSide(false)})
function detail(title,content,ref){
 const d=$('detail');d.replaceChildren(el('h2','',title),el('p','',content))
 if(ref){
  const u=new URL(ref.url)
  if(u.protocol==='https:'&&u.hostname.endsWith('.gov.cn')){
   const link=el('a','',ref.label+' ↗');link.href=u.href;link.target='_blank';link.rel='noopener noreferrer';d.append(link)
  }
 }
 $('info').showModal()
}
function notice(s=''){text('status',s)}
function finishVoice(){
 if(speaker){const s=speaker;speaker=null;decorate(s.button,'speaker',s.label);window.speechSynthesis?.cancel()}
 audio.pause()
 if(player){player.replaceChildren(icon('play'));player.classList.remove('playing');player=null;$('now').hidden=true;updateFeature()}
}
function read(button,answer){
 const same=button===speaker?.button
 finishVoice();stopMic();notice()
 if(same)return
 if(!window.speechSynthesis)return notice(tr('此浏览器不支持朗读，可选建筑旁的播放键。','Speech unavailable. Try a recorded story.'))
 const u=new SpeechSynthesisUtterance(answer.parts.map(p=>p.text).join(' '))
 u.lang=answer.lang==='en'?'en-US':'zh-CN'
 speaker={button,label:button.textContent};button.textContent=tr('停止','Stop')
 u.onend=()=>{if(speaker?.button===button){decorate(button,'speaker',speaker.label);speaker=null}}
 u.onerror=e=>{if(speaker?.button===button){u.onend();notice(tr('请检查系统语音包，或播放预录故事。','Check system voices or play a recording.'))}}
 window.speechSynthesis.speak(u)
}
// Small line icons stay crisp on high density phones.
const glyphs={
 pin:'M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0 M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 compass:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M16 8l-2.5 5.5L8 16l2.5-5.5Z',
 book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
 city:'M2 21h20M4 21V9l8-6 8 6v12M8 10v1m4-1v1m4-1v1M8 15v1m8-1v1m-4-1v6',
 refresh:'M3 11a9 9 0 0 1 15.5-5L21 9m0-5v5h-5M21 13a9 9 0 0 1-15.5 5L3 15m0 5v-5h5',
 arrow:'M4 12h16m-6-6 6 6-6 6',
 external:'M5 19 19 5M7 5h12v12',
 play:'M6 4v16l13-8Z',pause:'M7 5v14m10-14v14',
 headphones:'M3 13v-1a9 9 0 0 1 18 0v1M3 13h4v8H5a2 2 0 0 1-2-2zM21 13h-4v8h2a2 2 0 0 0 2-2z',
 globe:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M2 12h20M12 2c-6 5-6 15 0 20 6-5 6-15 0-20',
 edit:'M12 4H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-7M9 15l1-4L19 2l3 3-9 9-4 1Z',
 keyboard:'M2 5h20v14H2zM6 9h.3M10 9h.3M14 9h.3M18 9h.3M6 12h.3M10 12h.3M14 12h.3M18 12h.3M8 15h8',
 wave:'M2 10v4m4-7v10m4-14v18m4-16v14m4-12v10m4-7v4',
 copy:'M8 8h13v13H8zM16 5V3H3v13h2',
 speaker:'M3 9h4l5-5v16l-5-5H3zM16 9q3 3 0 6M19 6q6 6 0 12',
 camera:'M2 7h5l2-3h6l2 3h5v13H2zM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
}
function icon(name){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path')
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('class','i-'+name);svg.setAttribute('aria-hidden','true')
 path.setAttribute('d',glyphs[name]);svg.append(path);return svg
}
function decorate(node,name,label){
 node.replaceChildren(icon(name),el('span','',label))
 node.setAttribute('aria-label',label)
}
const questions=[
 [['book','巴公房子的旧木门有什么故事？','Tell me about Bagong’s old door.'],
  ['pin','石柱上有条水位线，那是哪里？','Where can I find a flood mark on a pillar?'],
  ['compass','带孩子逛老街，出两道寻宝题吧','Give us two clues for a family treasure hunt.']],
 [['camera','老明信片上，哪两座教堂挨在一起？','Which two churches shared a postcard?'],
  ['city','哪家银行后来变成了图书馆？','Which bank became a library?'],
  ['book','用一句话讲讲平和打包厂的过去','Tell me about Pinghe in one sentence.']],
 [['pin','大巴公和小巴公分别靠哪条路？','Which streets face the two parts of Bagong House?'],
  ['book','武汉剧院以前演过什么？','What was once performed at Wuhan Theatre?'],
  ['city','美领馆是先有楼，还是先有领事馆？','What was the consulate building originally used for?']]
]
let group=0
function showExamples(){
 $('examples').replaceChildren(...questions[group].map(([name,zh,en])=>{
  const label=tr(zh,en),node=btn(label,()=>ask(label))
  decorate(node,name,label);node.append(icon('arrow'));return node
 }))
}
$('shuffle').onclick=()=>{group=(group+1)%questions.length;showExamples()}
$('browse').onclick=()=>toggleSide(true)
function updateFeature(){
 const active=player&&player.dataset.id==='42'&&!audio.paused
 decorate($('feature'),active?'pause':'play',active?tr('暂停','Pause'):tr('听故事','Listen'))
 $('feature').append(el('small','',tr('00:20','00:19')))
}
function clock(secs){return '0:'+String(Math.floor(secs||0)).padStart(2,'0')}
function syncPlayer(){
 updateFeature()
 if(!player)return
 const type=audio.paused?'play':'pause'
 player.replaceChildren(icon(type))
 $('pause').replaceChildren(icon(type))
 $('pause').setAttribute('aria-label',audio.paused?tr('继续','Resume'):tr('暂停','Pause'))
}
audio.onplay=audio.onpause=syncPlayer
audio.ontimeupdate=()=>{
 $('seek').value=100*audio.currentTime/audio.duration||0
 text('clock',clock(audio.currentTime))
}
$('seek').oninput=()=>{if(audio.duration)audio.currentTime=audio.duration*$('seek').value/100}
$('pause').onclick=()=>audio.paused?audio.play().catch(()=>notice(tr('请重试','Please retry'))):audio.pause()
$('dismiss').onclick=()=>finishVoice()
$('feature').onclick=()=>play(places[0],$('list').querySelector('.play'))
function tourLabels(){
 decorate($('lang'),'globe',tr('English','中文'))
 decorate($('new'),'edit',tr('新对话','New chat'))
 decorate($('browse'),'city',tr('老街十栋','Landmarks'))
 decorate($('archive'),'book',tr('史料出处','Sources'))
 decorate($('shuffle'),'refresh',tr('换一组','More ideas'))
 decorate($('all'),'book',tr('查看史料出处','View sources'))
 $('all').append(icon('external'))
 $('seek').setAttribute('aria-label',tr('播放进度','Playback progress'))
 $('dismiss').setAttribute('aria-label',tr('关闭播放器','Close player'))
 $('cover').querySelector('.kicker').prepend(icon('pin'))
 updateFeature();showExamples()
}
async function play(p,b){
 if(player===b){$('pause').click();return}
 finishVoice();stopMic();notice()
 player=b;player.classList.add('playing')
 audio.src='audio/'+p.id+tr('-zh','-en')+'.mp3'
 text('trackName',tr(p.zh+' · '+p.title,p.en+' · '+p.headline))
 $('trackName').onclick=()=>detail(tr(p.title,p.headline),tr(p.story,p.tale),{url:p.url,label:p.source})
 $('now').hidden=false
 $('seek').value=0;text('clock','0:00')
 toggleSide(false)
 try{await audio.play();if(player!==b)return;state.played=p.id;save();syncPlayer()}
 catch(e){if(player===b){finishVoice();notice(tr('音频加载失败，请重试','Could not load audio.'))}}
}
audio.onended=()=>{finishVoice();notice()}
// Record PCM locally. Dictation does not depend on Web Speech recognition.
const VoiceContext=window.AudioContext||window.webkitAudioContext
const wechat=/MicroMessenger/i.test(navigator.userAgent)
function releaseCapture(m){
 clearInterval(m.tick);clearTimeout(m.limit)
 if(m.proc)m.proc.onaudioprocess=null
 m.source?.disconnect();m.proc?.disconnect()
 m.input?.getTracks().forEach(track=>track.stop())
 if(m.ctx&&m.ctx.state!=='closed')m.ctx.close().catch(()=>{})
}
function stopMic(){
 const m=mic;mic=null;gesture=null;holdLabel()
 if(m){releaseCapture(m);m.ctrl?.abort()}
 $('voicePanel').hidden=true;$('mic').classList.remove('live')
 $('mic').setAttribute('aria-pressed','false')
 $('mic').setAttribute('aria-label',tr('语音输入','Voice input'))
 $('send').disabled=busy
}
function voicePanel(title,hint,buttons=[]){
 $('voicePanel').hidden=false
 text('voiceTitle',title);text('voiceHint',hint)
 text('cancelVoice',tr(mic?'取消':'关闭',mic?'Cancel':'Close'))
 $('voiceActions').replaceChildren(...buttons)
 $('voiceLevel').hidden=mic?.phase!=='recording'
}
function alternatives(){
 const keyboard=btn(tr('键盘语音','Dictate'),()=>{
  stopMic();mode(false);q.focus()
  notice(tr('点手机输入法里的麦克风说话，再点发送。','Use the microphone on your keyboard, then send.'))
 })
 return [keyboard,btn(tr('手机录音','Recorder'),()=>$('deviceRecord').click()),btn(tr('选录音文件','Audio file'),()=>$('voiceFile').click())]
}
function problem(title,hint){
 stopMic()
 voicePanel(title,hint+' '+tr('可选 30 秒内的录音，由本站临时转写。','Recordings up to 30s are transcribed by this site.'),alternatives())
}
function captureProblem(name){
 const open=wechat?tr('在微信右上角点“…”选择浏览器打开，或直接用键盘语音。','Use the WeChat menu to open in your browser, or dictate with the keyboard.'):tr('请换用手机系统浏览器，或使用键盘语音。','Try the system browser or keyboard dictation.')
 if(name==='NotAllowedError'||name==='SecurityError'||name==='PermissionDeniedError'){
  problem(tr('网页没有获得麦克风权限','Microphone access was not granted'),
   (wechat?tr('请在手机设置里允许微信使用麦克风。','Allow microphone access for WeChat in phone settings.'):tr('请允许浏览器和本站使用麦克风。','Allow the browser and this site to use your microphone.'))+open)
 }else if(name==='NotReadableError'||name==='AbortError'){
  problem(tr('麦克风暂时无法启动','Microphone busy'),tr('请结束通话或其他录音后重试。','End calls or other recordings and retry.'))
 }else if(name==='NotFoundError'){
  problem(tr('未检测到麦克风','No microphone detected'),open)
 }else{
  problem(tr('当前环境无法直接录音','Recording unavailable here'),open)
 }
}
function voiceStart(phase){
 finishVoice();stopMic();notice();q.blur()
 mic={phase,frames:[],length:0,peak:0}
 $('send').disabled=true
 return mic
}
async function beginRecording(pointer=null){
 const m=voiceStart('waiting')
 if(pointer){gesture=pointer;m.direct=true;holdLabel()}
 if(!navigator.mediaDevices?.getUserMedia||!VoiceContext)return captureProblem('unsupported')
 voicePanel(tr('请允许使用麦克风','Allow microphone access'),tr('录音最长 30 秒，结束后传至本站转文字，不保存音频。','Up to 30 seconds. Audio is transcribed on this server and not saved.'))
 try{
  m.ctx=new VoiceContext()
  m.ctx.resume().catch(()=>{})
  m.limit=setTimeout(()=>{if(mic===m)problem(tr('未收到录音授权','Microphone request timed out'),tr('可重新点击麦克风，或使用键盘语音。','Tap the microphone again or use keyboard dictation.'))},17000)
  const input=await navigator.mediaDevices.getUserMedia({audio:true,video:false})
  if(mic!==m){input.getTracks().forEach(t=>t.stop());return}
  clearTimeout(m.limit)
  m.input=input
  m.source=m.ctx.createMediaStreamSource(input)
  m.proc=m.ctx.createScriptProcessor(2048,1,1)
  m.rate=m.ctx.sampleRate
  m.proc.onaudioprocess=e=>{
   if(mic!==m||m.phase!=='recording')return
   const chunk=e.inputBuffer.getChannelData(0).slice()
   m.frames.push(chunk);m.length+=chunk.length
   let peak=0
   for(let i=0;i<chunk.length;i++)peak=Math.max(peak,Math.abs(chunk[i]))
   m.peak=Math.max(m.peak*.72,peak)
  }
  m.source.connect(m.proc);m.proc.connect(m.ctx.destination)
  m.ctx.resume().catch(()=>{})
  m.phase='recording';m.start=Date.now()
  $('mic').classList.add('live');$('mic').setAttribute('aria-pressed','true')
  $('mic').setAttribute('aria-label',tr('结束并识别','Stop and transcribe'))
  const title=tr('正在录音','Recording')
  if(m.direct){holdLabel();voicePanel(title,tr('松开发送，上滑取消。最长 30 秒。','Release to send, slide up to cancel. 30s max.'))}
  else voicePanel(title,tr('说完点「结束并识别」。满 30 秒自动转写，录音不保存。','Tap Finish when done. Auto-transcribes at 30s. Audio is not saved.'),[btn(tr('结束并识别','Finish'),finishRecording,'finish')])
  $('voiceLevel').firstElementChild.style.width='0%'
  m.tick=setInterval(()=>{
   const seconds=Math.floor((Date.now()-m.start)/1000)
   text('voiceTitle',title+' · 00:'+String(seconds).padStart(2,'0'))
   $('voiceLevel').firstElementChild.style.width=Math.min(100,m.peak*380)+'%'
   if(seconds>=30){if(gesture?.cancel)cancelHold();else finishRecording()}
   else if(seconds>=4&&!m.length)captureProblem('unsupported')
  },200)
  input.getAudioTracks()[0].onended=()=>{if(mic===m&&m.phase==='recording')captureProblem('NotReadableError')}
 }catch(err){if(mic===m)captureProblem(err.name)}
}
function finishRecording(){
 const m=mic
 if(!m||m.phase!=='recording')return
 gesture=null;m.phase='pending';holdLabel();releaseCapture(m)
 const data=new Float32Array(m.length)
 let offset=0
 for(const chunk of m.frames){data.set(chunk,offset);offset+=chunk.length}
 m.frames=[]
 transcribe(m,data,m.rate)
}
async function transcribe(m,data,rate){
 if(mic!==m)return
 m.phase='pending';$('mic').classList.remove('live')
 $('mic').setAttribute('aria-pressed','false')
 const n=Math.min(480000,Math.floor(data.length*16000/rate))
 if(n<6400)return problem(tr('录音太短了','Recording too short'),tr('请重新录一句完整的问题。','Please record a complete question.'))
 const pcm=new Int16Array(n)
 let peak=0
 for(let i=0;i<n;i++){
  const a=Math.floor(i*rate/16000),b=Math.max(a+1,Math.floor((i+1)*rate/16000))
  let sum=0
  for(let j=a;j<b;j++)sum+=data[j]
  pcm[i]=Math.max(-32768,Math.min(32767,32768*sum/(b-a)))
  peak=Math.max(peak,Math.abs(pcm[i]))
 }
 if(peak<55)return problem(tr('没有录到声音','No sound recorded'),tr('请靠近麦克风，确认录音时音量条有波动。','Check that the level moves while speaking.'))
 m.ctrl=new AbortController()
 const timer=setTimeout(()=>m.ctrl.abort(),20000)
 voicePanel(tr('正在识别语音…','Transcribing…'),m.direct?tr('识别完成后自动提问','Sending automatically after transcription'):tr('识别完可修改，再点发送。','Review the text before sending.'))
 try{
  const res=await fetch('./api/transcribe',{method:'POST',credentials:'omit',cache:'no-store',headers:{'Content-Type':'application/octet-stream'},body:pcm,signal:m.ctrl.signal})
  if(!res.ok)throw Error(String(res.status))
  const result=await res.json()
  if(mic!==m)return
  if(!result.text?.trim())return problem(tr('没听清说话内容','Speech not clear'),tr('请放慢一点，换个安静的地方重试。','Please try again somewhere quieter.'))
  if(m.direct){
   const phrase=result.text.trim()
   stopMic()
   if(phrase.length>450){mode(false);q.value=phrase.slice(0,450);resize();notice(tr('内容较长，请核对后发送。','Long message. Review before sending.'));return}
   return ask(phrase,true)
  }
  const full=q.value+result.text.trim()
  stopMic();q.value=full.slice(0,450);resize()
  notice(full.length>450?tr('文字超过 450 字，已截短，请核对。','Truncated to 450 characters.'):tr('已转成文字，确认后点右侧箭头发送。','Review the text and tap the arrow to send.'))
 }catch(err){
  if(mic!==m)return
  const msg=err.message==='429'?tr('语音服务繁忙','Speech service busy'):tr('录音已完成，暂时无法转写','Audio captured, transcription unavailable')
  problem(msg,tr('请检查连接后重试。','Check your connection, then retry.'))
  $('voiceActions').prepend(btn(tr('重新转写','Retry'),()=>transcribe(Object.assign(voiceStart('pending'),{direct:m.direct}),data,rate),'finish'))
 }finally{clearTimeout(timer)}
}
async function importVoice(e){
 const file=e.target.files[0];e.target.value=''
 if(!file||busy)return
 const m=voiceStart('file')
 if(file.size>10000000)return problem(tr('录音文件太大','File too large'),tr('请选择 10 MB 内的文件。','Limit: 10 MB.'))
 voicePanel(tr('正在读取录音…','Reading audio…'),'')
 try{
  m.ctx=new VoiceContext()
  const buf=await m.ctx.decodeAudioData(await file.arrayBuffer())
  if(mic!==m)return
  if(buf.duration>30.1)return problem(tr('录音超过 30 秒','Recording over 30 seconds'),tr('请选更短的录音。','Choose a shorter clip.'))
  const data=buf.getChannelData(0).slice()
  releaseCapture(m)
  await transcribe(m,data,buf.sampleRate)
 }catch{if(mic===m)problem(tr('当前浏览器无法读取该录音','Cannot read recording'),tr('请试试 MP3、WAV 或 M4A 格式。','Try MP3, WAV or M4A.'))}
}
$('voiceFile').onchange=$('deviceRecord').onchange=importVoice
$('cancelVoice').onclick=()=>{stopMic();notice()}
let gesture=null
const hold=$('hold'),form=hold.closest('form')
function mode(direct){
 form.classList.toggle('direct',direct)
 if(!direct){resize();q.focus()}
}
function holdLabel(){
 const cancel=gesture?.cancel
 hold.classList.toggle('cancel',!!cancel)
 hold.classList.toggle('pressed',!!gesture)
 text('hold',cancel?tr('松开取消','Release to cancel'):gesture?tr('松开发送 ↑ 上滑取消','Release to send · Slide up to cancel'):mic?.phase==='pending'?tr('正在识别…','Transcribing…'):tr('按住说话 · 松开发送','Hold to talk'))
 decorate($('keyboard'),'keyboard',tr('键盘','Type'));hold.prepend(icon('wave'))
}
function cancelHold(){stopMic();notice(tr('已取消，没有发送。','Cancelled. Nothing sent.'))}
mode(matchMedia('(max-width:800px), (pointer:coarse)').matches)
$('keyboard').onclick=()=>{stopMic();notice();mode(false)}
hold.oncontextmenu=e=>e.preventDefault()
hold.onpointerdown=e=>{
 if(!e.isPrimary||e.button!==0||mic||busy)return
 e.preventDefault()
 hold.setPointerCapture(e.pointerId)
 beginRecording({id:e.pointerId,y:e.clientY,cancel:false})
}
hold.onpointermove=e=>{
 if(e.pointerId!==gesture?.id)return
 const cancel=e.clientY<gesture.y-54
 if(cancel!==gesture.cancel){gesture.cancel=cancel;holdLabel()}
}
hold.onpointerup=e=>{
 if(e.pointerId!==gesture?.id)return
 if(gesture.cancel||gesture.y-e.clientY>54)return cancelHold()
 if(mic?.phase==='waiting'){stopMic();notice(tr('授权后请按住说话，松开发送。','After permission, hold to talk.'));return}
 finishRecording()
}
hold.onpointercancel=hold.onlostpointercapture=e=>{if(e.pointerId===gesture?.id)cancelHold()}
hold.onclick=e=>{if(e.detail===0&&!busy){if(!mic)beginRecording();else if(!gesture)finishRecording()}}
$('mic').onclick=()=>{
 if(matchMedia('(max-width:800px), (pointer:coarse)').matches&&!mic){mode(true);notice();return}
 if(busy)return
 if(mic?.phase==='recording')finishRecording()
 else if(!mic)beginRecording()
}
window.addEventListener('pagehide',stopMic)
window.addEventListener('resize',()=>{if(innerWidth>800&&$('side').classList.contains('open'))toggleSide(false)})
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&['recording','waiting'].includes(mic?.phase))stopMic()
})
function showTurn(turn){
 const block=el('div','exchange');block.append(el('div','bubble',turn.q))
 if(turn.voice)block.firstChild.prepend(el('span','voiceTag',tr('语音 · ','Voice · ')))
 const a=turn.answer
 if(a){
  if(a.expired)block.append(el('small','',tr('上一段对话已过期，本轮从头开始。','Previous context expired. A new conversation started.')))
  block.append(el('div','byline',tr('江岸讲解员','Jiang’an Guide')+(a.route==='memory'?tr(' · 对话记忆',' · Chat history'):a.route==='local'?tr(' · 资料直答',' · Sources'):'')))
  const message=el('div','reply')
  for(const part of a.parts){
   message.append(el('p','',part.text))
   for(const ref of part.refs){
    if(ref.memory){
     message.append(btn(ref.label+' ↗',()=>detail(ref.label,ref.text),'cite'))
     continue
    }
    const reg=ref.key.startsWith('R')
    const title=tr(reg?'名录 · 第 '+ref.id+' 项':ref.label.split('｜')[0].split(' · ')[0]+' · '+ref.zh,reg?'Register #'+ref.id:'History · '+ref.en)
    message.append(btn(title+' ↗',()=>detail(tr(ref.zh+' · 依据摘要',ref.en+' · Source notes'),ref.text,ref),'cite'))
   }
  }
  const tools=el('div','tools'),sound=btn(tr('朗读','Listen'),()=>read(sound,a))
  decorate(sound,'speaker',sound.textContent);tools.append(sound)
  const copy=btn(tr('复制','Copy'),async()=>{
   try{await navigator.clipboard.writeText(a.parts.map(p=>p.text+'\n'+p.refs.map(r=>r.label+' '+(r.url||r.text)).join('\n')).join('\n'));copy.textContent=tr('已复制','Copied')}catch{notice(tr('请长按文字复制','Select text to copy.'))}
  });decorate(copy,'copy',copy.textContent);tools.append(copy);message.append(tools);block.append(message)
 }
 $('messages').append(block);return block
}
function toggleHome(home){
 const hasChat=$('messages').childElementCount>0
 $('cover').hidden=$('welcome').hidden=!home
 $('messages').hidden=home
 $('room').classList.toggle('chatting',!home)
 $('return').hidden=!hasChat
 if(hasChat)decorate($('return'),home?'arrow':'headphones',home?tr('继续对话','Back to chat'):tr('返回导览','Guide'))
}
$('return').onclick=()=>{
 const home=$('cover').hidden
 toggleHome(home)
 if(home)stream.scrollTop=0;else scrollEnd()
}
function render(){
 holdLabel()
 document.documentElement.lang=tr('zh-CN','en')
 text('ten',tr('老街十栋','Ten landmarks'));text('openList',tr('十栋导览','Landmarks'))
 $('share').setAttribute('aria-label',tr('手机扫码','Scan QR code'))
 $('share').querySelector('span').textContent=tr('手机扫码','Scan QR')
 $('qr').querySelector('h2').textContent=tr('扫码听故事','Scan to start')
 $('qr').querySelector('p').textContent=tr('扫码后会开始独立对话','Each visitor has a separate chat.')
 $('cover').querySelector('h1').textContent=tr('巴公房子','Bagong House')
 $('cover').querySelector('p').replaceChildren(tr('一扇木门，','Three doors '),el('span','subtitle',tr('三扇门的记忆','in one')))
 $('scan').querySelector('span').textContent=tr('扫码随身听','Scan to listen')
 $('cover').querySelector('.kicker').textContent=tr('武汉 · 江岸区','HANKOU · WUHAN')
 $('welcome').querySelector('b').textContent=tr('问问讲解员','Ask your guide')
 $('mic').title=tr('语音输入','Voice input');$('mic').setAttribute('aria-label',$('mic').title)
 q.placeholder=tr('说说你看到的，或接着追问…','Ask a question or follow up…')
 $('send').setAttribute('aria-label',tr('发送','Send'))
 const ids=state.turns.at(-1)?.answer.parts.flatMap(p=>p.refs.map(x=>x.id))||[]
 $('list').replaceChildren(...places.map((p,i)=>{
  const n=el('div','entry'+(ids.includes(p.id)?' active':''))
  const button=btn(tr(p.zh,p.en),()=>{toggleSide(false);ask(tr('讲讲'+p.zh+'的故事','Tell me about '+p.en))})
  button.prepend(el('span','',String(i+1).padStart(2,'0')))
  const playBtn=btn('',()=>play(p,playBtn),'play');playBtn.append(icon('play'));playBtn.dataset.id=p.id
  playBtn.title=tr('听预录故事 · '+p.zh,'Play recording · '+p.en);playBtn.setAttribute('aria-label',playBtn.title)
  n.append(button,playBtn);return n
 }))
 tourLabels()
 $('messages').replaceChildren();state.turns.forEach(showTurn)
 toggleHome(!state.turns.length)
 const prompts=tr(['给孩子讲','一句话总结','用英文讲','出处在哪？'],['For a child','In one sentence','In Chinese','Show sources'])
 const values=tr(['给孩子讲讲刚才的内容','一句话总结刚才的回答','请用英文再讲一遍','刚才那段有什么出处？'],['Retell that for a child','Summarize that in one sentence','Please say it again in Chinese','What are the sources for that?'])
 $('more').replaceChildren(...prompts.map((s,i)=>btn(s,()=>ask(values[i]))))
 $('notice').replaceChildren(document.createTextNode(tr('AI 依据公开资料回答，点击出处核对 · ','AI guide · Check sources · ')),btn(tr('使用说明','About'),()=>detail(tr('关于听见江岸','About this guide'),tr('问题和最近 8 轮对话交由比赛模型处理，请勿输入个人隐私。服务器在内存中暂存上下文约 30 分钟，页面记录仅在此标签页。新对话会清空页面并切换会话。录音在本站服务器临时转写，不保存音频，按住说话后松开自动发送，上滑取消。点楼名提问，点播放按钮听预录故事。封面是 AI 创作的街景插画。','Your question and up to eight previous exchanges are sent to the competition model. Avoid private information. Server context expires after about 30 minutes of inactivity. Audio is transcribed on this server and not saved. Release to send or slide up to cancel. Select a building to ask, or play a recording. The cover is an AI illustration.'))))
 $('quick').scrollLeft=0
}
function resize(){q.style.height='auto';q.style.height=Math.min(q.scrollHeight,110)+'px'}
q.oninput=resize
q.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&!e.shiftKey){e.preventDefault();ask(q.value)}}
$('send').closest('form').onsubmit=e=>{e.preventDefault();ask(q.value)}
function lock(flag){
 busy=flag
 document.querySelectorAll('#return,#feature,#shuffle,#hold,#send,#new,#mic,#lang,#examples button,#more button,.entry button,.retry').forEach(b=>b.disabled=flag)
}
function scrollEnd(){stream.scrollTop=stream.scrollHeight}
async function ask(input,voice=false){
 if(busy||mic||!input.trim())return
 const query=input.trim()
 stopMic();finishVoice();notice();if(!voice&&input===q.value)q.value='';resize();q.blur()
 if(!state.turns.length)$('more').replaceChildren()
 const block=showTurn({q:query,voice});toggleHome(false)
 const pending=el('div','pending',tr('正在查阅资料…','Checking the sources…'))
 block.append(pending);lock(true);scrollEnd()
 const delay=setTimeout(()=>{pending.textContent=tr('讲解员正在回答…','Preparing your answer…')},2600)
 const slow=setTimeout(()=>{pending.textContent=tr('仍在等待回答，请稍候…','Still waiting for a response…')},10000)
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),41000)
 try{
  const response=await fetch('./api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({q:query,played:state.played,session:state.session,lang:tr('zh','en')}),signal:ctrl.signal})
  if(!response.ok)throw Error(String(response.status))
  const answer=await response.json()
  state.session=answer.session;delete answer.session;delete state.played
  const follow=stream.scrollHeight-stream.scrollTop-stream.clientHeight<50,previous=stream.scrollTop
  state.turns.push({q:query,answer,voice});state.turns=state.turns.slice(-24)
  save();render();if(!follow){stream.scrollTop=previous;return};scrollEnd()
  const last=$('messages').lastElementChild
  if(last.offsetHeight>stream.clientHeight-24)stream.scrollTop+=last.getBoundingClientRect().top-stream.getBoundingClientRect().top-12
 }catch(e){
  pending.textContent=e.message==='429'?tr('提问较多，请稍后再试。','Please try again in a minute.'):tr('暂时无法取得可靠回答。可重试或从十栋导览播放故事。','No reliable reply available. Retry or play a recorded story.')
  pending.append(btn(tr('重新提问','Retry'),()=>{block.remove();ask(query,voice)},'retry'))
  scrollEnd()
 }finally{clearTimeout(delay);clearTimeout(slow);clearTimeout(timer);lock(false)}
}
$('new').onclick=()=>{
 if(state.turns.length&&!confirm(tr('清空当前页面，重新开始？','Clear this page and start over?')))return
 stopMic();finishVoice();notice();state.turns=[];state.session=null;delete state.played;q.value='';resize();save();render();stream.scrollTop=0
}
$('lang').onclick=()=>{stopMic();finishVoice();notice();const home=!$('cover').hidden;state.en=!state.en;save();render();if(home){toggleHome(true);stream.scrollTop=0}else scrollEnd()}
render();if(state.turns.length)scrollEnd()

