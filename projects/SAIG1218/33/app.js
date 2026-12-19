let ask=['今天，你想怎样介绍自己？','最近最想留住的一个瞬间？','十年后，你想提醒自己什么？'],texts=[],step=0,letter='',theme=0,sealed=false
const stamp=new Date(),year=stamp.getFullYear()+10
function art(i){let [sky,sun,land]=[['#fed8ac','#fff7cf','#405771'],['#222843','#e8e0ff','#7664a4'],['#b8e9df','#ff9468','#19615e']][i]
return '<svg viewBox="0 0 600 300" role="img" aria-label="远山与一轮圆月" style="width:100%;border-radius:15px"><rect width="600" height="300" fill="'+sky+'"/><circle cx="'+(165+i*120)+'" cy="120" r="74" fill="'+sun+'"/><path fill="'+land+'" d="M0 240 Q165 95 380 220 T600 180V300H0Z"/><path fill="#0a213a" opacity=".6" d="M0 170Q120 300 350 206 T600 175 V300H0Z"/><path d="M277 86l14 7 21-12m12-11 10 6 14-8" stroke="#594337" fill="none" stroke-width="4"/></svg>'}
function next(){let s=v('response');if(!s||s.length>220)return say('请写下 1 至 220 个字。');texts[step++]=s;sealed=false;letter='写给 '+year+' 年的我：\n\n'+texts.join('\n\n')+'\n\n'+stamp.toLocaleDateString('zh-CN')+' 的我';go(step===3?2:1)}
const enc=b=>btoa(String.fromCharCode(...b)),decode=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0))
async function derive(pass,salt){let material=await crypto.subtle.importKey('raw',new TextEncoder().encode(pass),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
async function encrypt(text,pass){let salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),key=await derive(pass,salt);let bytes=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(text));return [enc(salt),enc(iv),enc(new Uint8Array(bytes))]}
async function unlock(data,password){let [s,i,c]=data.map(decode);return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:i},await derive(password,s),c))}
function card(data){return '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>十年信笺</title><body style="max-width:620px;margin:6vh auto;padding:24px;color:#413764;background:#f6f2ed;font:18px/1.9 system-ui">'+art(theme)+'<h1>寄往 '+year+' 年</h1><input type="password" id="pwd" placeholder="私人解锁口令" autocomplete="off"><button id="read">打开信件</button><button onclick="location.reload()">合上</button><p id="story" style="white-space:pre-wrap;overflow-wrap:anywhere"></p><script>const decode='+decode.toString()+';\n'+derive.toString()+'\n'+unlock.toString()+'\ndocument.getElementById("read").onclick=async()=>{let s=document.getElementById("story"),p=document.getElementById("pwd");try{s.textContent=await unlock('+JSON.stringify(data)+',p.value)}catch{s.textContent="口令不正确或文件损坏"}p.value=""}<\/script>'}
function allowed(){return step===3&&letter.trim()&&$('consent').checked&&$('pw').value.trim().length>=12&&$('pw').value===$('pw2').value}
let sealedPage=''
async function seal(){if(!allowed())return say('请完成三问并校对，勾选本人确认，输入两次一致的至少12位口令')
if(!crypto.subtle)return say('请使用本机 Chrome 或 HTTPS 安全页面')
let raw=letter,pw=$('pw').value,sel=theme;try{let data=await encrypt(raw,pw);if(page!==4||sel!==theme||letter!==raw||!allowed()||$('pw').value!==pw)return
sealedPage=card(data);save('我的十年信.html',sealedPage,'text/html');sealed=true;go(5,'已生成加密文件。请先在本机试开并保管口令。')}catch{say('生成失败，请检查浏览器支持')}}
function valid(s){try{let u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password&&!u.hash}catch{return false}}
async function confirmPage(url){
 if(!sealed||!valid(url)||!sealedPage)return false
 const res=await fetch(url,{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',signal:AbortSignal.timeout(10000)})
 if(!res.ok||!res.headers.get('content-type')?.includes('text/html'))return false
 return (await res.text())===sealedPage
}
async function writeCard(){if(!sealed||!$('ok').checked||!valid(v('url')))return say('请先确认封存，再输入私人 HTTPS 地址并确认写卡。');if(!window.NDEFReader)return say('本设备不支持 Web NFC，请用外部写入器写入该 URL。')
try{let link=v('url');if(!await confirmPage(link)||page!==5||!sealed||!$('ok').checked||link!==v('url'))return say('未核实到同一份加密页面，禁止写卡。请确认 HTML 原文与跨域读取权限。')
await new NDEFReader().write({records:[{recordType:'url',data:link}]});say('地址已写入')}catch{say('未完成核对或写卡，请检查地址、跨域读取权限、授权或卡片容量')}}
function view(i){
if(i===1)return '<div class="cols">'+box('今天 · '+stamp.toLocaleDateString(),art(theme)+texts.map((s,k)=>line(e(s)+' '+btn('再写一次','step='+k+';sealed=false;go(1)'))).join(''))+box('信使 · '+Math.min(step+1,3)+' / 3',step<3?'<p>'+ask[step]+'</p><textarea placeholder="只写你自己的话…" id="response" maxlength="220">'+e(texts[step])+'</textarea>'+btn('下一步','next()','primary'):btn('到校对页','go(2)'))+'</div>'
if(i===2)return box('只整理你的原话','<textarea style="min-height:285px" oninput="letter=this.value;sealed=false" maxlength="1500">'+e(letter)+'</textarea><p>可逐字修改。返回重答会按原回答重新排版。</p>'+btn('选一张画','go(3)','primary'))
if(i===3)return '<div class="cols">'+['日出','月见','青山'].map((v,k)=>box(v,art(k)+btn('选这张','theme='+k+';sealed=false;go(4)','primary'))).join('')+'</div>'
if(i===4)return '<div class="cols">'+box('封存前再看一眼',art(theme)+'<p style="white-space:pre-wrap">'+e(letter)+'</p>')+box('独立口令','<p>口令无法找回。信件以加密文件下载，不会发布到网络。</p><input type="password" id="pw" placeholder="至少12位" autocomplete="new-password"><input type="password" id="pw2" placeholder="再输入一次" autocomplete="new-password"><label><input type="checkbox" style="width:auto" id="consent"> 本人确认信件内容并同意保存到本机</label>'+btn('确认并下载信件','seal()','primary'))+'</div>'
return box('Mark印 · 卡片预览',art(theme)+'<p>卡片只写入加密页面地址，绝不写口令。先自行托管加密文件并验证访问权限。无卡时可直接离线双击文件。</p>'+field('私人页面 HTTPS 地址','url')+'<label><input type="checkbox" style="width:auto" id="ok"> 同意先读取此私人 HTTPS 地址核对密文，再写入我的空白卡</label>'+btn('将地址写入 NFC','writeCard()','primary')+btn('清除当前草稿','location.reload()'))}
