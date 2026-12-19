const $=id=>document.getElementById(id), txt=(id,s)=>$(id).textContent=s, audio=$('audio')
let active=places[0], english=false, rec=null, speaking=false
const tr=(a,b)=>pair(english,a,b)
const icon=d=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.8" aria-hidden="true"><path d="'+d+'"/></svg>'
const num=n=>String(n).padStart(2,'0')
const link=(url,s)=>'<a href="'+url+'" target="_blank" rel="noopener noreferrer">'+s+' ↗</a>'
function refs(p,ref,en=english){
 const reg=link(register,pair(en,'区文保名录 · 第 '+p.id+' 项','District register · No. '+p.id))
 const name=pair(en,['武汉市政府 · 巴公房子复活记','武汉市政府 · 平和打包厂报道','武汉文史资料 · 美领馆','武汉市发改委 · 中山大道','文史资料 · 武汉图书馆','武汉文史资料 · 老明信片','武汉市政府 · 老汉口建筑','武汉文史资料 · 洋行考证','武汉文史资料 · 洋行考证','湖北省文旅厅 · 武汉剧院'][places.indexOf(p)],['Wuhan City · Restoration','Wuhan City · Industrial heritage','Wuhan historical journal · Consulate','Wuhan DRC · Metro Line 6','Local history · Wuhan Library','Wuhan historical journal · Postcard','Wuhan City · Historic buildings','Han Shaobin · Trading houses','Han Shaobin · Trading houses','Hubei Culture & Tourism · Theatre'][places.indexOf(p)])
 return (ref==='reg'||ref==='both'?reg:'')+(ref==='story'||ref==='both'?link(p.url,name):'')
}
function playLabel(){
 $('listen').innerHTML=audio.paused?icon('M6 4L20 12L6 20Z')+(audio.currentTime&&!audio.ended?tr('继续播放','Resume'):tr('听故事','Play story')):icon('M8 5V19M16 5V19')+tr('暂停','Pause')
}
function stopVoice(){
 if(speaking)window.speechSynthesis?.cancel()
 speaking=false
 if($('read'))txt('read',tr('朗读回答','Read aloud'))
}
function stopMic(){if(rec){rec.onresult=rec.onerror=rec.onend=null;rec.abort();rec=null}}
function render(){
 stopMic();stopVoice();audio.pause();audio.removeAttribute('src');audio.load();playLabel()
 txt('status','');txt('answer','');$('q').value=''
 const p=active,idx=places.indexOf(p)
 document.documentElement.lang=tr('zh-CN','en')
 txt('lang',tr('English','简体中文'));txt('refs',tr('出处清单','Sources'))
 txt('counter',num(idx+1)+' / 10');txt('directory',tr('老街十栋','Ten landmarks'))
 $('places').replaceChildren(...places.map((item,j)=>{
  const b=document.createElement('button')
  b.className='item'
  b.innerHTML='<span class="num">'+num(j+1)+'</span><span>'+tr(item.zh,item.en)+'</span>'+(p===item?icon('M3 10v4m4-8v12m5-15v18m5-15v12m4-8v4'):'')
  b.setAttribute('aria-current',String(item===p))
  b.onclick=()=>{active=item;render();if(innerWidth<=920)scrollTo(0,0)}
  return b
 }))
 const selected=$('places').children[idx]
 if(innerWidth<=920)$('places').scrollLeft=selected.offsetLeft-$('places').offsetLeft-12
 txt('tag','HANKOU  /  '+num(idx+1)+'   ·   '+tr('名录年代 ','REGISTER ')+p.date)
 txt('place',tr(p.zh,p.en));txt('pin',tr(p.addr,p.address))
 txt('title',tr(p.title,p.headline));txt('copy',tr(p.story,p.tale))
 $('citations').innerHTML=refs(p,'both')
 $('q').placeholder=tr('问问这栋楼，或输入另一栋楼名…','Ask about this or another landmark…')
 $('q').setAttribute('aria-label',tr('输入问题','Your question'))
 for(const [id,label,path] of [['mic',tr('语音提问','Voice input'),'M9 6a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 11v1a7 7 0 0 0 14 0v-1M12 19v3'],['send',tr('发送问题','Ask'),'M12 20V4m-7 7 7-7 7 7']]){
  $(id).title=label;$(id).setAttribute('aria-label',label);$(id).innerHTML=icon(path)
 }
 const custom=[
 ['谁建的？','Who built it?'],['原来打包什么？','What was packed here?'],['何时迁入？','When did it move in?'],['这里修了几号线地铁？','Which metro line?'],['何时迁入图书馆？','When did the library move in?'],['谁是邻居？','Who was its neighbour?'],['外观有什么特色？','What color is it?'],['有什么争议？','What is disputed?'],['门牌有争议吗？','Which street number?'],['演出过什么？','What was performed here?']]
 $('pills').replaceChildren(...[custom[idx],['哪年建成？','When was it built?'],['文保级别','Protection level'],['在哪儿？','Where is it?']].map(([a,b])=>{
  const btn=document.createElement('button');btn.textContent=tr(a,b);btn.onclick=()=>ask(btn.textContent);return btn
 }))
 txt('note',tr('名录年代与竣工时间可能不同。街景插画为装饰示意。点击麦克风使用浏览器语音服务，可能联网。','Register dates can differ from completion dates. Decorative street illustration. Voice input may use an online browser service.'))
}
function ask(q){
 if(!q.trim())return
 const {p,en,parts}=reply(q,active,english)
 if(p)active=p
 english=en;render()
 const box=$('answer'),read=document.createElement('button'),label=document.createElement('small')
 read.id='read';read.textContent=tr('朗读回答','Read aloud');label.textContent=q
 box.append(read,label)
 for(const {body,ref} of parts){
  const a=document.createElement('p');a.textContent=body;box.append(a)
  if(ref){const links=document.createElement('div');links.className='links';links.innerHTML=refs(p,ref);box.append(links)}
 }
 read.onclick=()=>{
  if(speaking)return stopVoice()
  if(!window.speechSynthesis)return txt('status',tr('浏览器不支持朗读，可点击听故事。','Speech unavailable. Try Play story.'))
  audio.pause()
  const u=new SpeechSynthesisUtterance(parts.map(x=>x.body).join(' '))
  u.lang=tr('zh-CN','en-US')
  u.onend=()=>{if(read===$('read')){speaking=false;txt('read',tr('朗读回答','Read aloud'))}}
  u.onerror=()=>{if(speaking&&read===$('read')){u.onend();txt('status',tr('缺少可用语音，请播放上方故事。','Voice unavailable. Try Play story.'))}}
  speaking=true;txt('read',tr('停止','Stop'));speechSynthesis.speak(u)
 }
 if(box.getBoundingClientRect().bottom>innerHeight-75||box.getBoundingClientRect().top<0)box.scrollIntoView({block:'center'})
}
$('form').onsubmit=e=>{e.preventDefault();ask($('q').value)}
$('lang').onclick=()=>{english=!english;render()}
$('refs').onclick=()=>{
 txt('catalog',tr('出处清单','Reading room'))
 $('sources').innerHTML='<p>'+tr('地址、年代、级别与公布年份取自江岸区文化和旅游局《江岸区文物保护单位名录》。下列故事另附政府网站刊载的报道或文史研究，考证观点归原作者。','Addresses, dates and protection details come from the Jiang’an district register. Articles and studies below support each narrative. English names are guide translations.')+'</p>'+places.map(p=>'<section><h3>'+tr(p.zh,p.en)+'</h3><p>'+Object.values(record(p,english)).join(' ')+'</p><div class="links">'+refs(p,'reg')+link(p.url,p.source)+'</div></section>').join('')
 $('modal').showModal()
}
$('close').onclick=()=>$('modal').close()
audio.onplay=audio.onpause=audio.onended=playLabel
audio.ontimeupdate=()=>$('progress').style.width=(audio.currentTime/audio.duration*100||0)+'%'
$('listen').onclick=async()=>{
 stopMic();stopVoice();txt('status','')
 if(!audio.paused)return audio.pause()
 const file=active.id+tr('-zh','-en')
 if(!audio.hasAttribute('src'))audio.src=window.tracks?.[file]||'audio/'+file+'.mp3'
 try{await audio.play()}catch(e){if(e.name!=='AbortError')txt('status',tr('音频无法播放，请检查交付包是否完整。','Audio unavailable. Check the extracted files.'))}
}
$('mic').onclick=()=>{
 if(rec){stopMic();txt('status','');return}
 const R=window.SpeechRecognition||window.webkitSpeechRecognition
 if(!R)return txt('status',tr('当前浏览器不支持语音输入，请打字或点选。','Voice input unavailable. Please type or tap.'))
 stopVoice();audio.pause()
 try{
  rec=new R();rec.lang=tr('zh-CN','en-US')
  const hint=tr('请说出问题，再点麦克风可取消。','Listening… Tap the mic to cancel.')
  rec.onresult=e=>ask(e.results[0][0].transcript)
  rec.onerror=()=>txt('status',tr('未能识别，请检查麦克风权限与网络，或改用文字。','Check microphone access and network, or type instead.'))
  rec.onend=()=>{rec=null;if($('status').textContent===hint)txt('status','')}
  rec.start();txt('status',hint)
 }catch{rec=null;txt('status',tr('请检查麦克风权限，或改用文字。','Check microphone access or type instead.'))}
}
render()
