// 沿街散步 / 本单绘制的 Canvas 母版。坐标按成品短边 1000 等分。
const items=[
 ['明信片','PC',148,100,3,'300 g 白卡 · 单面彩印'],
 ['帆布袋','BG',240,260,5,'本色帆布 · 热转印花区'],
 ['冰箱贴','MG',65,65,3,'方形软磁 · 覆膜'],
 ['图案','ART',160,160,0,'方形母版']
]
const names=['窗台来信','梧桐花砖','渡口余晖']
const notes=['砖拱框住一片天，猫在窗台等风。','把一枚梧桐叶，折进老街的地砖里。','最后一班渡船，载着落日靠岸。']
const schemes=[
 ['#fae7bf #a53524 #163c3e #eba332 #75ae9b','#123f39 #f3ddaa #e57243 #9ab889 #f5b346','#102f42 #ffe4ac #ec6043 #5eaca7 #ecad53'],
 ['#f4dfb9 #8f2922 #392431 #e37236 #cf9670','#802d25 #ffdfb4 #f39b40 #91b6a2 #e86b47','#392738 #ffe7bd #e85b38 #a2c0ad #ec9d55'],
 ['#f7ecd0 #1f6672 #132d43 #e1643c #64afa6','#193950 #fbe1a1 #eb7844 #80b7ae #ebac63','#0d3746 #f7eac2 #f27d43 #64c0bc #f9b43f'],
 ['#f5e9c7 #6c7438 #233d32 #df6937 #b6b462','#454b28 #f6e1ae #d96432 #c3b84e #f9a830','#293b33 #ffe6b5 #eb7832 #98ae71 #f1bc55']
]
function variant(theme){
 let seed=71
 for(const c of theme) seed=(Math.imul(seed,31)+c.charCodeAt(0))>>>0
 let group=/巴公|公寓|砖|红墙|老宅/.test(theme)?1:/码头|江|轮渡|港|水|河|渡口/.test(theme)?2:/树|秋|叶|梧桐|花|园/.test(theme)?3:theme==='黎黄陂路'?0:seed%4
 return {seed,group}
}
function draw(theme,k,j,dpi=105,proof=false){
 const [,,w,h,b]=items[j],pad=proof?b:0, W=w+pad*2,H=h+pad*2,S=Math.min(w,h)
 const img=document.createElement('canvas')
 img.width=Math.ceil(W*dpi/25.4);img.height=Math.ceil(H*dpi/25.4)
 const c=img.getContext('2d',{alpha:false}),{seed,group}=variant(theme)
 const [bg,a,t,g,v]=schemes[group][k].split(' ')
 c.fillStyle=bg;c.fillRect(0,0,img.width,img.height)
 c.scale(img.width/W,img.height/H);c.translate(W/2,H/2);c.scale(S/1000,S/1000)
 const X=w*500/S,Y=h*500/S,pi=Math.PI
 c.lineJoin=c.lineCap='round'
 function path(d,f,s,l=3){const p=new Path2D(d);if(f){c.fillStyle=f;c.fill(p)}if(s){c.strokeStyle=s;c.lineWidth=l;c.stroke(p)}}
 function box(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
 function line(x,y,u,z,s,l){path('M'+x+' '+y+'L'+u+' '+z,null,s,l)}
 function disc(x,y,r,f,s,l=3){c.beginPath();c.arc(x,y,r,0,pi*2);if(f){c.fillStyle=f;c.fill()}if(s){c.strokeStyle=s;c.lineWidth=l;c.stroke()}}
 function patch(x,y,o,m,fn,flip=1){c.save();c.translate(x,y);c.rotate(o);c.scale(m*flip,m);fn();c.restore()}
 function star(x,y,r,col){patch(x,y,0,r/20,()=>path('M0 -24 Q2 -2 18 0 Q2 2 0 24 Q-2 2 -18 0 Q-2 -2 0 -24',col))}
 function bird(x,y,s,col){patch(x,y,-.15,s,()=>path('M-32 -12 Q-5 -9 0 2 Q14 -13 32 -10 Q9 -5 0 14 Q-9 -4 -32 -12',col))}
 function text(label,x,y,size,ink,align='center',cn=false){
  c.font=(cn?'900 ':'bold ')+size+'px '+(cn?'"Noto Serif SC","SimSun",serif':'Arial,"Microsoft YaHei",sans-serif')
  c.textAlign=align;c.fillStyle=ink;c.fillText(label,x,y)
 }
 const ink=k?a:t
 if(j===0){
  for(const side of [-1,1]){
   let x=side*552
   line(x,-300,x,-65,ink,3);line(x,65,x,300,ink,3)
   for(const y of [-320,320])disc(x,y,6,ink)
   star(x,0,32,k===1?g:k===0?a:t)
  }
 }
 const L=X-67,U=Y-74
 text('H A N K O U    /    0'+(k+1),-L,-U+22,24,ink,'left')
 text('AI 生成',L,-U+22,30,ink,'right')
 const size=Math.min(65,(X*2-138)/(theme.length+5.6))
 text(theme+'  ·  '+names[k],0,U,size,ink,'center',true)
 if(k===0){
  // 砖拱与窗内远景
  patch(0,-17,0,1,()=>{
   const arch='M-247 291V-58 A247 247 0 0 1 247 -58V291Z'
   path(arch,v)
   c.save();c.clip(new Path2D(arch))
   const sun=(seed%3-1)*69
   disc(sun,-116,108,g)
   for(let n=0;n<6;n++)line(-235+n%3*85,-140+n*28,-140+n%3*85,-140+n*28,bg,7)
   for(let n=0;n<12;n++){
    let x=-270+n*47,y=53-((n*83+seed)%90)
    box(x,y,51,190,a);path('M'+x+' '+y+'l26 -24 25 24Z',a)
    for(let p=0;p<2;p++)box(x+8+p*19,y+9,9,19,bg)
   }
   box(-250,115,500,188,v)
   for(let n=0;n<8;n++)line(-250,130+n*20,250,130+n*20,t,5)
   c.restore()
   for(let i=0;i<17;i++)patch(0,-58,-pi/2+pi*(i+.5)/17,1,()=>path('M-23 -266L-29 -327H29L23 -266Z',a))
   for(const s of [-1,1]){
    for(let n=0;n<7;n++)box(s*296-30,-57+n*50,60,44,a)
    if(group===1){
     for(let row=0;row<7;row++){
      box(s*376-(row%2?34:24),row*50-57,row%2?68:48,42,a)
      if(row%2)star(s*376,row*50-36,12,bg)
     }
    }else for(let n=0;n<3;n++)patch(s*(380+n*7),-60+n*95,.56*s,.8,()=>path('M0 0 Q-64 -30 -22 -94 Q32 -46 0 0',n===1?a:t),s)
   }
   path(arch,null,t,15)
   if(group===2){
    bird(-159,-146,.9,bg);bird(132,-176,.75,bg)
    path('M-245 -58 A245 245 0 0 1 245 -58',null,t,14)
   }else for(let i=-2;i<=2;i++)line(0,-58,Math.sin(i*pi/6)*247,-58-Math.cos(i*pi/6)*247,t,10)
   line(-245,-58,245,-58,t,15)
   for(let n of [-1,1])line(n*140,-55,n*140,285,t,13)
   // 窗台猫与花盆
   patch(0,0,0,1,()=>{
    path('M-64 260 Q-175 297 -188 231 Q-193 196 -167 206',null,t,30)
    path('M-115 292Q-128 225 -80 155 Q-120 127 -99 53L-59 80 Q-42 75 -23 80L8 51 Q30 132 -7 156 Q46 236 31 292Z',t,v,4)
    path('M-75 170Q-40 181 -14 168',null,g,9);disc(-44,183,9,g)
    path('M99 227h76l-13 60h-50Z',a);box(94,217,86,14,g)
    for(let n=-1;n<=1;n++)patch(137,217,n*.48,1,()=>{line(0,0,0,-76,t,5);disc(0,-80,17,g);disc(0,-80,6,a)})
   },seed%2?1:-1)
   box(-356,291,712,20,a);box(-333,320,666,8,t)
   star(-381,-214,24,g);star(372,-232,32,g);star(328,-298,13,a)
  })
 }else if(k===1){
  patch(0,-24,0,1,()=>{
   const n=[8,6,10,8][group]
   disc(0,0,349,null,a,4);disc(0,0,333,null,v,3)
   for(let i=0;i<4;i++)patch(0,0,pi*i/2,1,()=>{
    path('M-353 -139V-350H-143 M-337 -193V-334H-186',null,a,5)
    path('M-306 -190 Q-232 -226 -191 -307 Q-299 -319 -306 -190',v)
    path('M-283 -217Q-252 -242 -213 -287',null,bg,5)
    star(-303,-302,18,g)
   })
   for(let i=0;i<n;i++)patch(0,0,i*pi*2/n+seed%7*.06,1,()=>{
    const col=i%2?t:a
    path('M0 -63 Q-88 -135 -44 -216Q-5 -272 0 -312 Q8 -263 44 -216 Q88 -135 0 -63',null,v,4)
    path('M0 -81L-18 -126L-68 -150L-48 -164L-78 -221L-31 -200L-35 -242L-18 -234L0 -300L18 -234L35 -242L31 -200L78 -221L48 -164L68 -150L18 -126Z',col,bg,5)
    path('M0 -86V-257 M-51 -195L0 -158L51 -195 M-20 -220L0 -193L20 -220',null,bg,5)
    patch(0,0,pi/n,1,()=>{
     disc(0,-290,10,a);star(0,-245,20,v)
     path('M0 -205 Q-32 -168 0 -140 Q32 -168 0 -205',g)
    })
   })
   disc(0,0,100,bg,a,5)
   for(let i=0;i<12;i++)patch(0,0,i*pi/6,1,()=>path('M0 -25 Q-31 -71 0 -89 Q31 -71 0 -25',i%2?g:v))
   disc(0,0,34,t,bg,5);star(0,0,20,a)
   if(group===1){
    disc(0,0,93,bg)
    path('M-48 51V0 A48 48 0 0 1 48 0 V51Z M-48 0H48 M0 51V-48 M-34 -34L0 0 34 -34',null,a,9)
    for(let n=0;n<9;n++)patch(0,0,(n-4)*pi/9,1,()=>box(-10,-80,20,18,t))
   }
  })
 }else{
  patch(0,-25,0,1,()=>{
   const sun=(seed%7-3)*33
   c.save()
   c.beginPath();c.arc(0,0,354,0,pi*2);c.clip()
   box(-355,-355,710,710,g)
   for(let y=-324;y<50;y+=18)box(-355,y,710,7,bg)
   disc(sun,-69,204,t)
   for(let n=0;n<6;n++)box(sun-202,-41+n*20,404,3+n,g)
   for(let n=0;n<5;n++){
    let x=n%2?-257:209,y=-161+n*26
    line(x-85,y,x+70,y,a,5)
   }
   if(group===1){
    for(let i=-4;i<=4;i++){
     let x=i*64-30,y=(i%2)*13-26
     box(x,y,64,120,bg)
     for(let a1=0;a1<2;a1++){
      const u=x+17+a1*29
      disc(u,y+21,8,t);box(u-8,y+21,16,19,t)
     }
    }
   }
   path('M-390 67L-284 -12L-201 36L-123 2L40 81L234 -25L299 3L377 -33V400H-390Z',bg)
   box(-360,88,720,285,bg)
   for(let n=0;n<17;n++){
    let y=97+n*15
    for(let i=0;i<9;i++){
     let x=-432+i*99+(n*29)%89
     line(x,y,x+44+(n*i%31),y,Math.abs(x+29-sun)<(310-y)*.6?t:g,n%3?4:6)
    }
   }
   c.restore()
   disc(0,0,364,null,a,4)
   bird(184,-239,.97,a);bird(270,-195,.71,a);bird(293,-258,.51,a)
   patch(-6,15,0,1,()=>{
    path('M-295 35H293L240 102H-239Z',a,bg,6)
    path('M-254 81H252L241 97H-239Z',t)
    box(-206,-41,393,74,a);box(-130,-86,228,45,a)
    for(let n=0;n<11;n++)box(-193+n*35,-26,23,38,bg)
    for(let n=0;n<6;n++)box(-117+n*35,-78,25,25,bg)
    line(-218,-39,200,-39,bg,8);line(-145,-90,115,-90,a,10)
    box(-64,-136,35,42,bg);box(-64,-132,35,12,a)
    line(43,-92,43,-175,bg,6);path('M46 -175L111 -158L46 -143Z',bg)
    for(let n=0;n<3;n++){disc(-128+94*n,28,13,t);disc(-128+94*n,28,6,a)}
   },seed%2?1:-1)
  })
 }
 return img
}
