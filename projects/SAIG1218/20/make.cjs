const fs=require('fs'),src='saig20/可编辑/'
const [bowl,lift,roe]=['536f','bd29','6750'].map(i=>'data:image/png;base64,'+fs.readFileSync('../../saig20/.build/'+i+'.png').toString('base64'))
const R='#bb2116',C='#fff2d4',N='#152e51',Y='#ffca55',B='#21170f',W='#fff9ec'
const H=1080*594/420
function rect(x,y,w,h,c,r=0){return '<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+c+'" rx="'+r+'"/>'}
function dot(x,y,r,c){return '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>'}
function path(d,c,sw=0,f='none'){return '<path d="'+d+'" stroke="'+c+'" stroke-width="'+sw+'" stroke-linecap="round" stroke-linejoin="round" fill="'+f+'"/>'}
function line(x,y,X,Y,c,sw=2){return path('M'+x+' '+y+'L'+X+' '+Y,c,sw)}
function g(s,str){return '<g transform="'+s+'">'+str+'</g>'}
function t(x,y,str,sz,c,wt=700,font='sans',a='start',ls=0,id=''){return '<text '+(id?'id="'+id+'" ':'')+'x="'+x+'" y="'+y+'" text-anchor="'+a+'" font-family="'+(font==='s'?'Noto Serif SC, Songti SC, SimSun, serif':'Noto Sans SC, Microsoft YaHei, sans-serif')+'" font-size="'+sz+'" font-weight="'+wt+'" letter-spacing="'+ls+'" fill="'+c+'">'+str+'</text>'}
const mid=(x,y,str,sz,c,wt=900,ls=0)=>t(x,y,str,sz,c,wt,'s','middle',ls)
function pic(p,x,y,w,h,clip=''){return '<image x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" preserveAspectRatio="xMidYMid slice" xlink:href="'+p+'" '+clip+'/>'}
function plate(x,y,r){return '<clipPath id="round"><circle cx="'+x+'" cy="'+y+'" r="'+r+'"/></clipPath>'+pic(bowl,x-r*1.041,y-r*1.04,2.133*r,2.133*r,'clip-path="url(#round)"')}
function fish(x,y,k,c,b){return g('translate('+x+' '+y+') scale('+k+')',path('M0 26 Q28 -11 74 26 Q28 63 0 26 M67 26 L92 6 Q86 24 92 45 Z',c,2,c)+path('M26 8 Q35 26 26 44',b,3)+dot(15,24,3.2,b)+[0,1,2].map(i=>dot(38+i*9,26,2.5,b)).join('')+dot(-9,15,3.6,c)+dot(-18,5,2.5,c))}
function brand(x,y,c,b,k=1){return g('translate('+x+' '+y+') scale('+k+')',fish(12,-35,.86,c,b)+t(108,0,'陶仙居',44,c,900,'s','start',4))}
function seal(x,y,str,fc=Y,bc=R){return g('translate('+x+' '+y+') rotate(-9)',dot(0,0,85,fc)+'<circle r="75" stroke="'+bc+'" fill="none" stroke-width="2.5"/>'+mid(0,-6,str.slice(0,2),47,bc)+mid(0,48,str.slice(2),47,bc))}
function ai(x,y,c,sz=25){return t(x,y,'AI 生成示意图',sz,c,550,'sans','end',1)}
function waves(x,y,n,c,k=1){return g('translate('+x+' '+y+') scale('+k+')',[0,1,2].map(i=>path('M0 '+(i*12)+' '+('q15 -12 30 0 t30 0 ').repeat(n),c,3)).join(''))}
function write(name,art,w=420,h=594){
 let ww=w===1080,ht=ww?1440:1080*h/w,unit=ww?'':'mm',bleed=ww?0:3*1080/w
 const svg=(b)=>'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="'+(w+2*b*w/1080)+unit+'" height="'+(h+2*b*w/1080)+unit+'" viewBox="'+[-b,-b,1080+b*2,ht+b*2].join(' ')+'"><title>陶仙居 · '+name+' · AI 生成示意图</title>\n'+art+'</svg>'
 fs.writeFileSync(src+name+'.svg',svg(0))
 if(!ww)fs.writeFileSync(src+name+'-bleed.svg',svg(bleed))
}
function social(i,name,art,bg=C,ink=N){
 let key=String(i).padStart(2,'0')
 let head=(i===4&&name!=='正文'?rect(805,44,232,85,B):"")+brand(65,103,ink,bg,.94)+t(1010,103,key+'  /  06',35,ink,650,'sans','end',2)
 let foot=line(68,1316,1012,1316,ink,2)+t(68,1384,'武汉过早   ·   鱼籽炸酱面',32,ink,650,'sans','start',2)+ai(1012,1384,ink,32)
 write(key+'-'+name,rect(0,0,1080,1440,bg)+art+head+foot,1080,1440)
}
social(1,'封面',mid(540,307,'武汉过早',147,C,900,8)+mid(540,468,'面里藏着小金粒',113,Y,900,2)+waves(-10,884,19,Y)+plate(540,901,377)+seal(900,649,'鱼籽炸酱'),R,C)
social(2,'看鱼籽',mid(540,306,'小金粒是鱼籽',122,R,900,1)+pic(roe,0,376,1080,681)+t(65,1161,'凑近这一勺，看得更清楚。',52,N,800,'s')+t(65,1243,'细细的鱼籽挤在一起，裹着油亮的酱。',43,N,500))
let ill=path('M160 705 H920 Q874 1001 540 1001 Q206 1001 160 705 Z',N,10,W)+path('M178 766 H902 M384 976 v45 h312 v-45',N,10)
ill+=fish(478,817,1.35,R,W)+waves(263,843,3,N,.85)+waves(668,843,3,N,.85)
for(let i=0;i<8;i++){ill+=path('M'+(246+i*42)+' 699 q-55 -104 35 -142 t73 142',N,17)+path('M'+(246+i*42)+' 699 q-55 -104 35 -142 t73 142',Y,8)}
ill+=path('M580 690 L820 370 L838 386 L592 690 Z M662 690 L912 424 L932 443 L675 690 Z',R,4,R)
ill+=path('M340 460 C144 440 59 581 166 640 M104 633 L171 645 L174 582',R,13)
for(let i=0;i<10;i++)ill+=dot(283+i*45,664-24*(i%3),12,R)
social(3,'从底下拌',mid(540,303,'筷子往碗底走',123,N)+ill+mid(540,1152,'往上一挑，再翻回来。',67,R,850)+t(540,1243,'把底下的面跟上头的酱拌到一起。',43,N,500,'sans','middle'))
social(4,'挂住酱',pic(lift,0,0,1080,1440)+rect(0,1297,1080,143,B)+[...'裹满酱'].map((v,i)=>mid(196,313+i*174,v,163,C)).join('')+t(76,766,'挑起一筷子，',46,Y,700,'s')+t(76,836,'鱼籽跟着走。',46,Y,700,'s'),B,C)
social(5,'怎么吃',mid(540,310,'你先尝哪一口',126,C)+pic(roe,64,400,455,504)+pic(lift,561,400,455,504)+mid(292,1025,'先尝酱',77,Y)+mid(788,1025,'先拌面',77,Y)+mid(292,1122,'舀一点，尝尝鲜。',43,C,650)+mid(788,1122,'一筷子，面裹酱。',43,C,650)+waves(391,1225,5,Y),N,C)
social(6,'点单',mid(540,305,'老板，来一碗',119,N)+mid(540,493,'鱼籽炸酱面！',140,R)+plate(540,845,305)+seal(833,709,'趁热拌开',R,C)+mid(540,1251,'在武汉，吃早饭叫「过早」。',53,N,750))
const photo='data:image/png;base64,'+fs.readFileSync('noodle.png').toString('base64')
const tail=(ink)=>line(68,1402,1012,1402,ink,3)+t(68,1475,'武汉   /   陶仙居',31,ink)+ai(1012,1475,ink,31)
const banner=(ink,bg,txt)=>brand(70,110,ink,bg)+t(1010,110,txt,38,ink,900,'s','end',4)+line(70,154,1010,154,ink,3)
const sun=()=>{
 let a=dot(540,900,436,C)+dot(540,900,414,N)+dot(540,900,397,C)+dot(540,900,380,Y)
 for(let i=0;i<19;i++){
 let y=570+i*36,x=Math.sqrt(360**2-(y-900)**2)-6
 let d='M'+(540-x)+' '+y+' q'+x/4+' -22 '+x/2+' 0 t'+x/2+' 0 t'+x/2+' 0 t'+x/2+' 0'
 a+=path(d,N,27)+path(d,C,16)}
 a+=dot(540,890,241,'#7B2617')
 for(let i=0;i<70;i++){
 let e=2*Math.PI*i*.618,r=25*Math.sqrt(i),x=540+r*Math.cos(e),y=890+r*Math.sin(e)
 a+=dot(x,y,19,R)+dot(x,y,16,i%3?Y:'#EE8826')+dot(x-6,y-6,5,C)}
 return a
}
write('A2-01-满碗金粒',rect(-24,-24,1130,1600,R)+banner(C,R,'武汉过早')+mid(540,382,'鱼籽炸酱面',186,C)+waves(-24,838,20,Y)+waves(-24,900,20,Y)+sun()+seal(896,610,'满碗金粒')+tail(C))
let steam=''
for(let i=0;i<6;i++){
 let x=530+i*35
 let d='M'+x+' '+(440+i*9)+' q-90 100 -30 200 t-30 200'
 steam+=path(d,C,27)+path(d,Y,15)}
let hero=steam+path('M460 425L1024 202 M552 480L1034 296',C,24)
for(let j=0;j<24;j++)hero+=dot(525+Math.sin(j*7)*157,542+Math.cos(j*1.8)*85,7+j%8,'#ff772b')
write('A2-02-挑一筷子',rect(-24,-24,1130,1600,N)+banner(C,N,'鱼籽炸酱面')+mid(259,405,'挑起',160,Y)+mid(242,590,'来！',155,C)+hero+g('translate(-100 25) scale(1.19)',ill.split('M580 690')[0].split('<path').slice(0,-1).join('<path'))+mid(540,1331,'往下一兜，往上一翻。',59,Y)+tail(C))
let menu=rect(-24,-24,1130,1600,C)+banner(N,C,'单品菜单')+mid(540,395,'鱼籽炸酱面',179,R)+waves(390,473,5,R)
menu+=pic(photo,67,583,338,422)+t(465,675,'一碗面，两种吃法',58,N,900,'s')+t(469,797,'先尝一小口酱，',48,R)+t(469,879,'或直接从碗底翻拌。',48,N)
menu+=line(68,1072,1012,1072,N,4)+t(69,1190,'按碗点单',62,R,900,'s')+t(1012,1190,'价格见店内当日价目表',43,N,700,'sans','end')+t(68,1302,'配料及供应请向店员确认。图片仅作示意。',38,N)+tail(N)
write('A3-单品菜单',menu,297,420)
const cards=[
 ['过早吃点啥','从碗底挑起一筷子','让上面的鱼籽和酱，跟着面走。',photo],
 ['一勺里的颜色','橙亮的是鱼籽','深褐色的是酱，拌开再尝。',bowl],
 ['让面翻个身','沿着碗边伸下筷子','把底下的面提起，再轻轻放回去。',lift],
 ['这一筷的秘密','多翻两下再挑面','看看酱和鱼籽都落在哪一根上。',roe],
 ['给同桌出道题','分成两口，换着尝','一口先蘸酱，一口拌匀了再吃。',photo],
 ['今天就点这个','陶仙居 · 鱼籽炸酱面','想问配料和当日价格，直接问店员。',bowl]]
for(let j=0;j<6;j++){
 let [title,sub,cap,p]=cards[j],bg=[C,N,Y,C,R,N][j],ink=[R,C,N,N,C,C][j]
 let a=mid(540,305,title,112,ink)+pic(p,67,378,946,607)+t(67,1114,sub,73,ink,900,'s')+t(67,1220,cap,45,ink)
 social(j+1,'正文',a,bg,ink)
}

