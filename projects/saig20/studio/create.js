'use strict'
const $=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s))
const profiles=__REFS__,kinds=['poster','menu'],titles={poster:'海报',menu:'菜单'},refs=['bowl','lift','roe','shop'],fonts=['自动识别画风','自然食摄','手绘水彩','复古版画','国风水墨','扁平插画','黏土微缩']
const samples={poster:[['复古招贴','做一张竖版复古版画海报。标题写「趁热拌」，红色与米白色，筷子从右上角挑起鱼籽炸酱面，画面有武汉早晨的烟火气。'],['雨天门头','做一张手绘水彩竖版海报，雨后清晨的陶仙居门头，屋檐滴水，青石路有倒影，标题写「进屋过早」。'],['鱼籽特写','做一张自然食摄的海报，用白瓷勺盛着鱼籽酱的近景，极简留白，标题「一勺鱼籽香」。']],menu:[['青花早餐','生成一张米白底青花蓝的过早菜单，配一碗水彩鱼籽面。面食有鱼籽炸酱面18元一碗、牛肉炸酱面20元一碗；小吃有财鱼烧梅12元一份，豆浆3元一杯。'],['朱红招牌','做一张老武汉复古版画风早餐菜单，红底金字，标题「早上吃什么」，列出鱼籽炸酱面、猪肉炸酱面和财鱼烧梅，不写价格。'],['墨绿夜市','深绿底、暖黄字，做一份晚市菜单。面食：鱼籽炸酱面 18 元/碗、牛肉面 20 元/碗。饮品：豆浆 3 元/杯。']]}
let user='',epoch=0,timer=0,working=false,submitting=false,loginAction=null,active='',tracking='',newest=[],tick=0
const state={},brief=k=>$('#'+k+' textarea'),part=(k,s)=>$('#'+k+' '+s)
function msg(text){$('#toast').textContent=text;clearTimeout(tick);tick=setTimeout(()=>$('#toast').textContent='',3400)}
function zoom(src,full){const im=$('#large img');im.src=src;$('#large').showModal();if(full){const next=new Image();next.onload=()=>{if(im.src===src)im.src=next.src};next.src=full}}
$('#large').onclick=()=>$('#large').close()
function sampleImg(k){return k+'-demo.webp'}
function reference(k){
 const s=state[k],v=part(k,'.source').value
 if(s.parent)return s.parent.ref
 if(v)return v
 const t=brief(k).value
 return ['shop','lift','roe','bowl'].find(id=>new RegExp(profiles.find(p=>p.id===id).tags).test(t))||'bowl'
}
function hint(k){
 const s=state[k],r=profiles.find(x=>x.id===reference(k))
 part(k,'.hint').textContent=(s.parent?'参考已选历史作品':'参考「'+r.name+'」')+'，只提取外观特征，重新构图。'
 part(k,'.unref').hidden=!s.parent
}
function htmlOptions(opts){return opts.map((x,i)=>'<option value="'+(i-1)+'">'+x+'</option>').join('')}
for(const k of kinds){
 const poster=k==='poster'
 state[k]={pages:[],page:0,seq:0,parent:null}
 $('#'+k).innerHTML='<div><div class="over">陶仙居　/　'+(poster?'A2 竖版海报':'A3 竖版菜单')+'</div><h1>'+(poster?'想做一张什么海报？':'今天的菜单怎么做？')+'</h1><small>'+(poster?'说说主打菜、标题和气氛，AI 一次生成含文字和画面的完整海报。':'用一句话说清菜品、单价和风格，也能直接粘贴多行价目表。可指定招牌、双栏、夜市或极简版式，系统自动配图、排字和分页。')+'</small><label for="'+k+'brief">生成要求</label><textarea class="brief" id="'+k+'brief" maxlength="'+(poster?420:1300)+'"></textarea><div class="row examples"></div><div class="fields"><label>画风<select class="style">'+htmlOptions(fonts)+'</select></label><label>参考素材<select class="source"><option value="">自动匹配</option>'+profiles.map(x=>'<option value="'+x.id+'">'+x.name+'</option>').join('')+'</select></label></div><small class="hint"></small><button class="textlink unref" hidden>取消历史参考</button><button class="go red">生成'+titles[k]+'图片</button><small>'+(poster?'每次生成一张新海报，请在印刷前核对中文和画面。':'示例价格仅作演示，请按当日售价修改需求。未提供的价格留空。')+' 生成需店主码，切换顶部栏目不影响进度。</small><div class="status" role="status"></div></div><div class="art"><div class="spread"><b class="caption">样稿预览</b><span class="page"></span></div><img alt="'+titles[k]+'预览" loading="lazy"><div class="controls row" hidden><button class="back">上一页</button><button class="next">下一页</button><button class="blue save">下载 PNG</button><button class="print">打印 / PDF</button></div><small class="foot" style="margin-top:10px">这是已有样稿，提交需求后在此显示新作品。</small></div>'
 const input=brief(k)
 input.value=samples[k][0][1]
 part(k,'.art img').src=sampleImg(k)
 part(k,'.art img').onclick=e=>zoom(e.target.src,null)
 input.oninput=()=>hint(k)
 part(k,'.source').onchange=()=>{state[k].parent=null;hint(k)}
 part(k,'.unref').onclick=()=>{state[k].parent=null;hint(k)}
 for(const [label,value] of samples[k]){
  let b=document.createElement('button');b.textContent=label;b.onclick=()=>{input.value=value;part(k,'.source').value='';part(k,'.style').value='-1';state[k].parent=null;hint(k)}
  part(k,'.examples').append(b)
 }
 part(k,'.go').onclick=()=>{if(!input.value.trim())return input.focus();if(user)submit(k);else login(()=>submit(k))}
 part(k,'.back').onclick=()=>{state[k].page--;draw(k)}
 part(k,'.next').onclick=()=>{state[k].page++;draw(k)}
 part(k,'.save').onclick=()=>{const a=document.createElement('a');a.download='陶仙居-'+titles[k]+'-'+(state[k].page+1)+'.png';a.href=state[k].pages[state[k].page];a.click()}
 part(k,'.print').onclick=()=>printPages(k)
 hint(k)
}
function navigate(){
 const aliases={'studio.html':'poster','menu.html':'menu'}
 const k=location.hash.slice(1)||aliases[location.pathname.split('/').pop()]||'poster'
 active=[...kinds,'history','social','gallery'].includes(k)?k:'poster'
 all('main>section').forEach(e=>e.hidden=e.id!==active)
 all('nav a').forEach(e=>e.classList.toggle('on',e.hash==='#'+active))
 scrollTo(0,0)
 if(active==='history'&&!user)$('#jobs').textContent='请点击「读取作品」，用店主码查看生成记录。'
 if(active==='history'&&user&&!working)sync().catch(e=>msg(e.message))
}
function jump(k){if(location.hash==='#'+k)navigate();else location.hash=k}
window.onhashchange=navigate
all('nav a').forEach(a=>a.onclick=e=>{e.preventDefault();jump(a.hash.slice(1))})
for(let i=0;i<4;i++){
 let f=document.createElement('figure'),im=document.createElement('img'),a=document.createElement('a')
 im.loading='lazy';im.src=i===0?'view0.jpg':i===1?'view1.jpg':'thumb'+i+'.webp'
 im.alt=['红底海报','挑面海报','填价菜单','推荐菜单'][i];im.onclick=()=>zoom(im.src,'view'+i+'.jpg')
 a.href='print'+(i+1)+'.pdf';a.textContent=im.alt+' PDF';a.target='_blank';f.append(im,a);$('#prints').append(f)
}
all('.six img').forEach(e=>e.onclick=()=>zoom(e.src,e.dataset.full))
async function copyText(id){try{await navigator.clipboard.writeText(document.getElementById(id).textContent);msg('已复制')}catch{msg('请长按文字复制')}}
async function printPages(k){
 const w=k==='menu'?297:420,h=k==='menu'?420:594
 $('#printsize').textContent='@page{size:'+w+'mm '+h+'mm;margin:0}@media print{#paper img{width:'+(w-.3)+'mm;height:'+(h-.3)+'mm}}'
 const pages=state[k].pages.map(src=>{let img=new Image();img.src=src;return img})
 $('#paper').replaceChildren(...pages)
 await Promise.all(pages.map(im=>im.decode()));window.print();$('#paper').replaceChildren()
}
function sheet(j,img){
 const poster=j.kind==='poster',w=1800,h=2546,c=document.createElement('canvas');c.width=w;c.height=h
 const g=c.getContext('2d')
 function box(x,y,width,height,col){g.fillStyle=col;g.fillRect(x,y,width,height)}
 function line(s,x,y,size,col,align='left',max=1580,serif=true){
  g.font=(serif?'900 ':'600 ')+size+'px '+(serif?'"Noto Serif SC",SimSun,serif':'"Noto Sans SC","Microsoft YaHei",sans-serif');g.fillStyle=col;g.textAlign=align;g.fillText(s,x,y,max)
 }
 function photo(x,y,width,height){
  const scale=Math.max(width/img.width,height/img.height)
  g.drawImage(img,(img.width-width/scale)/2,(img.height-height/scale)/2,width/scale,height/scale,x,y,width,height)
 }
 if(poster){
  box(0,0,w,h,'#231f19')
  const scale=Math.min(w/img.width,(h-82)/img.height),iw=img.width*scale,ih=img.height*scale
  g.drawImage(img,(w-iw)/2,(h-82-ih)/2,iw,ih)
  line('陶仙居    /    武汉',62,h-24,36,'#fff4db','left',700,false)
  line('AI 生成示意图',w-62,h-24,36,'#fff4db','right',550,false)
  return [c.toDataURL()]
 }
 const m=j.menu,fg=m.tone,bg=m.paper,cols=m.layout==='columns'?2:1,plain=m.layout==='plain',night=m.layout==='night'
 const top=plain?770:1060,capacity=plain?13:cols===2?13:10
 const blocks=[[]];let last=''
 for(const [group,name,price,unit] of m.items){
  let b=blocks.at(-1)
  if(b.length+1+(group&&last!==group?1:0)>capacity){b=[];blocks.push(b);last=''}
  if(group&&group!==last)b.push({group})
  b.push({name,amt:price?price+'元'+(unit?'/'+unit:''):''});last=group
 }
 if(cols===2&&blocks.length===1&&blocks[0].length>=4){
  const b=blocks[0],half=Math.ceil(b.length/2)
  let cut=b.findIndex((r,i)=>i>=half-1&&r.group)
  if(cut<0)cut=half
  const rest=b.splice(cut)
  if(!rest[0].group){const old=b.filter(x=>x.group).at(-1);if(old)rest.unshift(old)}
  blocks.push(rest)
 }
 let count=Math.ceil(blocks.length/cols),result=[]
 for(let n=0;n<count;n++){
  box(0,0,w,h,bg)
  if(plain){
   line('陶仙居   /   武汉',98,147,59,fg,'left',760,false);line(m.title,1700,150,92,fg,'right',880)
   photo(96,224,1608,462)
  }else{
   if(m.layout==='seal')box(0,0,w,262,fg)
   const head=m.layout==='seal'?bg:fg
   line('陶仙居',100,177,94,head,'left',490);line(m.title,1700,173,103,head,'right',1020)
   photo(0,262,w,680)
  }
  box(95,top-36,1610,5,fg)
  const groups=blocks.slice(n*cols,(n+1)*cols)
  const step=Math.min(242,Math.floor((2370-top)/Math.max(...groups.map(b=>b.length))))
  groups.forEach((block,ix)=>{
   const x=98+ix*843,bw=groups.length===2?761:1602
   block.forEach((r,i)=>{
    const y=top+step*i,base=y+step*.68
    if(r.group){
     if(plain){line(r.group,x,base,53,fg,'left',bw)}
     else{box(x,y+12,bw,step-20,fg);line(r.group,x+22,base,Math.min(64,step*.51),bg,'left',bw-44)}
    }else{
     const amt=groups.length===2?238:485
     const size=groups.length===2?54:Math.min(84,step*.52)
     line(r.name,x,base,size,fg,'left',bw-(r.amt?amt+20:0),!plain)
     line(r.amt,x+bw,base,size*.87,fg,'right',amt,false)
     g.globalAlpha=.37;box(x,y+step-2,bw,2,fg);g.globalAlpha=1
    }
   })
  })
  box(95,2408,1610,4,fg)
  line('陶仙居    /    AI 生成示意图',98,2490,42,fg,'left',1100,false)
  line((n+1)+'  /  '+count,1700,2490,42,fg,'right',280,false)
  result.push(c.toDataURL())
 }
 return result
}
function draw(k){
 const s=state[k],many=s.pages.length>1
 part(k,'.art img').src=s.pages[s.page];part(k,'.controls').hidden=false
 part(k,'.back').hidden=part(k,'.next').hidden=!many
 part(k,'.back').disabled=s.page===0;part(k,'.next').disabled=s.page+1===s.pages.length
 part(k,'.caption').textContent='已生成 · '+titles[k];part(k,'.page').textContent=(s.page+1)+' / '+s.pages.length
 part(k,'.foot').textContent='1800 × 2546 px　·　请核对文字、价格与实物后再发布。'
}

