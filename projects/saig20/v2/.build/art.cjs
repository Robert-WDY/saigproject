const fs=require('fs')
const out='交付包/', dirs=['01_门店印刷','02_小红书','03_可编辑源文件','04_演示','04_演示/关键截图','01_门店印刷/印厂出血版']
dirs.forEach(k=>fs.mkdirSync(out+k,{recursive:true}))
const [print,xhs,src,demo]=dirs.map(k=>out+k+'/')
const [bowl,lift,roe,shop]=['bowl','lift','roe','shop'].map(i=>'data:image/jpeg;base64,'+fs.readFileSync('.build/'+i+'.jpg').toString('base64'))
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
function plate(x,y,r){return '<clipPath id="round"><circle cx="'+x+'" cy="'+y+'" r="'+r+'"/></clipPath>'+pic(bowl,x-r*1.025,y-r*1.025,2.09*r,2.09*r,'clip-path="url(#round)"')}
function fish(x,y,k,c,b){return g('translate('+x+' '+y+') scale('+k+')',path('M0 26 Q28 -11 74 26 Q28 63 0 26 M67 26 L92 6 Q86 24 92 45 Z',c,2,c)+path('M26 8 Q35 26 26 44',b,3)+dot(15,24,3.2,b)+[0,1,2].map(i=>dot(38+i*9,26,2.5,b)).join('')+dot(-9,15,3.6,c)+dot(-18,5,2.5,c))}
function brand(x,y,c,b,k=1){return g('translate('+x+' '+y+') scale('+k+')',fish(12,-35,.86,c,b)+t(108,0,'陶仙居',44,c,900,'s','start',4))}
function seal(x,y,str,fc=Y,bc=R){return g('translate('+x+' '+y+') rotate(-9)',dot(0,0,85,fc)+'<circle r="75" stroke="'+bc+'" fill="none" stroke-width="2.5"/>'+mid(0,-6,str.slice(0,2),47,bc)+mid(0,48,str.slice(2),47,bc))}
function ai(x,y,c,sz=25){return t(x,y,'AI 生成示意图',sz,c,550,'sans','end',1)}
function waves(x,y,n,c,k=1){return g('translate('+x+' '+y+') scale('+k+')',[0,1,2].map(i=>path('M0 '+(i*12)+' '+('q15 -12 30 0 t30 0 ').repeat(n),c,3)).join(''))}
function write(name,art,w=420,h=594){
 let ww=w===1080,ht=ww?1440:1080*h/w,unit=ww?'':'mm',bleed=ww?0:3*1080/w
 const svg=(b)=>'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="'+(w+2*b*w/1080)+unit+'" height="'+(h+2*b*w/1080)+unit+'" viewBox="'+[-b,-b,1080+b*2,ht+b*2].join(' ')+'"><title>陶仙居 · '+name+' · AI 生成示意图</title>\n'+art+'</svg>'
 fs.writeFileSync(src+name+'.svg',svg(0))
 if(!ww)fs.writeFileSync('.build/'+name+'-bleed.svg',svg(bleed))
}
let a=rect(-25,-25,1130,1600,R)+brand(67,104,C,R)+t(1015,99,'武 汉 过 早',34,C,650,'sans','end',4)+line(69,143,1011,143,C,3)
a+=mid(540,345,'鱼籽炸酱面',188,C,900,-2)+mid(540,443,'一拌，满碗都是小金粒。',46,Y,700,5)
a+=waves(-40,821,20,Y,1.1)+waves(-40,880,20,Y,1.1)+dot(540,942,449,C)+dot(540,942,445,R)+plate(540,942,431)+seal(900,600,'趁热拌开')
a+=line(69,1426,1011,1426,C,2)+t(68,1482,'陶仙居   /   武汉',29,C,650,'sans','start',2)+ai(1013,1482,C)
write('A2-01-满碗小金粒',a)
const shade='<defs><linearGradient id="shade"><stop stop-color="#130c07" stop-opacity=".92"/><stop offset="1" stop-color="#130c07" stop-opacity="0"/></linearGradient></defs>'+rect(-20,-20,550,1600,'url(#shade)');let b=pic(lift,-14,-14,1108,H+28)+shade+brand(70,112,C,B)
b+=mid(194,371,'趁',208,C)+mid(194,596,'热',208,C)+mid(194,821,'拌',208,Y)
b+=t(366,338,'鱼籽炸酱面',51,C,800,'s','start',0).replace('x="366"','writing-mode="vertical-rl" x="366"').replace('spacing="0"','spacing="13"')
b+=waves(347,703,1,Y,.7)+t(74,910,'挑起面，兜住酱。',43,C,700,'s','start',2)
b+=rect(798,1432,236,63,B,2)+ai(1011,1473,C,26)
write('A2-02-趁热拌',b)
let m=rect(-24,-24,1130,1590,C)+rect(-24,-24,1130,214,R)+brand(66,117,C,R,1.22)+t(1010,119,'过早菜单',64,C,900,'s','end',4)
m+=pic(roe,-15,190,1110,398)+rect(785,511,249,57,B)+ai(1013,550,C,27)
m+=t(68,682,'炸酱面',39,R,900,'s','start',4)+t(1011,680,'元 / 碗',30,N,600,'sans','end',1)+line(68,707,1012,707,R,4)
function item(i,y,name,main=false){
 let c=main?R:N
 return t(66,y,name,main?77:58,c,main?900:750,'s','start',2,'dish'+i)+line(635,y-16,773,y-16,c,3).replace('d="','stroke-dasharray="2 13" d="')+line(806,y+9,1010,y+9,c,2)+t(910,y,'',57,c,800,'sans','middle',0,'price'+i)
}
m+=item(0,806,'鱼籽炸酱面',true)+item(1,923,'牛肉炸酱面')+item(2,1033,'猪肉炸酱面')
m+=t(68,1143,'烧梅',39,R,900,'s','start',4)+t(1011,1140,'元 / 份',30,N,600,'sans','end',1)+line(68,1168,1012,1168,R,4)
m+=item(3,1256,'财鱼烧梅')+item(4,1360,'香菇烧梅')
m+=line(68,1414,1012,1414,R,3)+t(65,1480,'供应以当日门店为准',31,N,550,'sans','start',3)+fish(913,1440,1,R,C)
write('A3-03-过早菜单',m,297,420)
function social(i,name,art,bg=C,ink=N){
 let key=String(i).padStart(2,'0')
 let head=(i===4?rect(805,44,232,85,B):"")+brand(65,103,ink,bg,.94)+t(1010,103,key+'  /  06',35,ink,650,'sans','end',2)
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
social(4,'挂住酱',pic(lift,0,0,1080,1440)+shade+rect(0,1297,1080,143,B)+[...'裹满酱'].map((v,i)=>mid(196,313+i*174,v,163,C)).join('')+t(76,766,'挑起一筷子，',46,Y,700,'s')+t(76,836,'鱼籽跟着走。',46,Y,700,'s'),B,C)
social(5,'怎么吃',mid(540,310,'你先尝哪一口',126,C)+pic(roe,64,400,455,504)+pic(lift,561,400,455,504)+mid(292,1025,'先尝酱',77,Y)+mid(788,1025,'先拌面',77,Y)+mid(292,1122,'舀一点，尝尝鲜。',43,C,650)+mid(788,1122,'一筷子，面裹酱。',43,C,650)+waves(391,1225,5,Y),N,C)
social(6,'点单',mid(540,305,'老板，来一碗',119,N)+mid(540,493,'鱼籽炸酱面！',140,R)+pic(shop,0,541,1080,622)+mid(540,1261,'认准「陶仙居」这三个字。',53,N,750))
fs.copyFileSync('.build/prompts.txt',src+'内置图像生成提示词.txt')


let board=rect(-24,-24,1130,1590,C)+rect(-24,-24,1130,210,R)+brand(66,117,C,R,1.22)+t(1010,119,'过早菜单',64,C,900,'s','end',4)
board+=pic(roe,-16,186,1112,503)+rect(782,612,252,58,B)+ai(1013,652,C,27)
board+=t(68,851,'鱼籽炸酱面',108,R,900,'s')+seal(905,810,'本店招牌',R,C)
board+=t(72,946,'趁热拌开，让面条裹上细细的鱼籽。',41,N,550)+line(68,1010,1012,1010,R,4)
board+=t(68,1110,'炸酱面',47,R,800,'s')+t(570,1110,'烧梅',47,R,800,'s')+line(518,1060,518,1330,R,2)
board+=t(68,1210,'牛肉炸酱面',61,N,800,'s')+t(68,1320,'猪肉炸酱面',61,N,800,'s')+t(570,1210,'财鱼烧梅',61,N,800,'s')+t(570,1320,'香菇烧梅',61,N,800,'s')
board+=line(68,1392,1012,1392,R,3)+t(68,1471,'价格及供应请看店内当日价目表',33,N,550,'sans','start',2)+fish(913,1430,1,R,C)
write('A3-04-点单推荐',board,297,420)

