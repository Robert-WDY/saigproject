// Original paper-cut illustrations. All SVG shapes are static or selected by category.
const palettes=[
 ['#f6e4cc','#c95132','#42645b'],['#f6ded9','#cb4c37','#4e7952'],['#efdfc5','#965135','#37574f'],
 ['#dce8e5','#375e81','#738a71'],['#e3e6f4','#48548c','#c66540'],['#ebecd4','#637136','#b15131']]
const repeat=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('')
const g=(t,b)=>'<g transform="'+t+'">'+b+'</g>'
const rect=(x,y,w,h,c,r=0)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+c+'" rx="'+r+'"/>'
const dot=(x,y,r,c)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>'
const path=(d,c)=>'<path d="'+d+'" fill="'+c+'"/>'
const line=(d,c,w=2)=>'<path d="'+d+'" stroke="'+c+'" fill="none" stroke-width="'+w+'" stroke-linecap="round"/>'
const ink='#2f392e',white='#fff9e8',red='#ce472b',leaf='#42624b',gold='#f1b84a'
const star=path('M0 -10 Q1 0 8 0 Q0 1 0 10 Q-1 0 -8 0 Q-1 0 0 -10',gold)
const sprig=(c)=>line('M0 0Q-4 -27 5 -57',c)+repeat(5,i=>g('translate('+(i-2)+' '+(-i*9-9)+') scale('+(i%2?1:-1)+' 1)',path('M0 0Q-17 -3 -16 -17Q-3 -16 0 0',c)))
const blossom=(c)=>repeat(8,i=>g('rotate('+45*i+')',dot(0,9,5,c)))+dot(0,0,6,gold)
function category(n){
 const index=[/纸|片|插画|书|画|笔|贴|手账|文具|印章|卡片|信封|相册/,/花|菊|玫瑰|盆栽|绿植|多肉|向日葵/,/咖啡|拿铁|茶|饮|美式|柠檬|果汁|奶|豆浆|可可/,/瓷|陶|碗|杯|碟|瓶|壶/,/包|布|袋|衣|发圈|巾|帽|织|绳|饰/].findIndex(r=>r.test(n))
 return index===-1?5:index
}
function object(n){
 let k=category(n),[,a,b]=palettes[k]
 if(k===0){
  if(/签/.test(n))return g('rotate(14)',rect(-21,-47,42,96,a,3)+dot(0,-37,4,white)+line('M0 -37q6 -22 20 -17',ink)+g('translate(0 15) scale(.9)',blossom(white)))
  if(/本|手账/.test(n))return g('rotate(9)',rect(-37,-42,74,88,b,5)+rect(-35,-45,70,86,white,4)+rect(-38,-47,74,86,a,4)+rect(-33,-47,4,86,ink)+rect(-16,-26,39,22,white)+line('M-10 -18h27M-10 -12h17',ink,1))
  return g('rotate(-12)',rect(-53,-36,106,76,b,2))+g('rotate(8)',rect(-55,-37,110,76,white,2)+rect(-48,-30,96,56,'#a9ccc3')+dot(26,-14,11,gold)+path('M-48 15V-2L-29 -19L-11 -5V16',a)+rect(-12,-6,23,22,'#e48252')+repeat(4,i=>rect(-43+i*13,1,6,10,white))+path('M-48 12Q-24 20 48 6V26H-48',b)+line('M8 15h27M-30 21h34',white,1))
 }
 if(k===1)return g('translate(0 13) rotate(9)',g('rotate(-34)',sprig(b))+g('rotate(36)',sprig('#72945c'))+g('translate(2 -16)',sprig(b))+repeat(7,i=>g('translate('+[-32,28,5,-16,37,-3,15][i]+' '+[-34,-45,-58,-51,-19,-26,-17][i]+') scale('+(i===2?1.28:1)+')',blossom(/向日葵/.test(n)?'#ffb123':/雏菊/.test(n)?white:[a,white,'#ee7f55'][i%3])))+path('M-43 -20L-9 41H9L40 -22L0 -9',white)+path('M-40 -19L15 7L-9 41','#e6bc84')+line('M-15 14l30 -3M-1 13l-18 16M-1 13l15 21',a,4))
 if(k===2)return g('rotate(-8)',path('M-38 -31L-28 49H28L38 -31',white)+path('M-36 -8L-31 31H31L36 -8',/桂花|茶/.test(n)?b:a)+rect(-43,-36,86,10,ink,3)+rect(-37,-44,74,11,ink,4)+dot(0,11,15,white)+g('translate(0 11) rotate(31) scale(.7 1.15)',dot(0,0,10,a)+line('M0 -10Q7 -2 0 0T0 10',white,1.7))+line('M-12 -52q-9 -6 0 -13M6 -52q-7 -8 1 -15',a))
 if(k===3){
  if(/碟|碗/.test(n))return dot(0,0,51,a)+dot(0,0,48,white)+dot(0,0,38,a)+dot(0,0,36,white)+g('scale(1.6)',blossom(a))
  return (/瓶/.test(n)?g('translate(0 -20)',sprig(b))+rect(-16,-37,32,44,a,2):line('M18 -12Q66 -31 50 8Q45 23 27 23',a,10))+path('M-40 -27Q-44 43 -20 43H14Q36 43 35 -27',a)+path('M-40 -15Q-2 -5 35 -17L34 22Q0 35 -38 20',white)+g('translate(-3 5)',blossom(a))+'<ellipse cx="-2" cy="-27" rx="38" ry="6" fill="#273e54"/>'
 }
 if(k===4)return g('rotate(-9)',line('M-22 -16C-27 -71 22 -71 22 -16',a,8)+rect(-45,-21,90,69,a,6)+rect(-37,-14,74,55,'#7683ad',3)+line('M-22 -19v15M22 -19v15',a,8)+g('translate(0 13) scale(1.2)',blossom(white)))
 return g('rotate(-8)',rect(-44,-26,88,73,a,5)+rect(-49,-31,98,16,b,4)+rect(-7,-31,14,78,white)+line('M0 -31C-52 -30 -22 -75 0 -31C36 -72 46 -35 0 -31',b,6))
}
function art(n){
 let k=category(n)
 return '<svg aria-hidden="true" viewBox="-100 -71 200 142" style="background:'+palettes[k][0]+'">'+
 '<ellipse cx="0" cy="48" rx="60" ry="7" fill="#392005" opacity=".09"/>'+g('translate(-65 -25)',star)+g('translate(63 3) scale(.7)',star)+g('translate(0 -1) scale(.92)',object(n))+'</svg>'
}
function scene(k=0){
 const a=palettes[k][1],b=palettes[k][2],brown='#805335',tan='#c08855'
 const house=rect(0,0,135,228,'#e8aa77')+rect(0,5,135,7,white)+rect(0,108,135,5,white)+path('M-5 0L13 -19H121L140 0',brown)+repeat(6,i=>g('translate('+(12+i%3*40)+' '+(30+Math.floor(i/3)*98)+')',path('M0 60V14A14 14 0 0 1 28 14V60',white)+path('M4 58V14A10 10 0 0 1 24 14V58','#847763')+line('M14 4v53M4 24h19M-3 62h34',white,3)))
 const cat=path('M-32 3Q-37 -7 -31 -34L-12 -20Q0 -24 13 -20L31 -34Q36 -13 33 1Q38 31 0 31Q-36 31 -32 3',white)+path('M-30 -30L-13 -19L-18 -4L-33 0',tan)+path('M31 -31L16 -19L24 -7H33',tan)+dot(-13,4,2.7,ink)+dot(13,4,2.7,ink)+line('M-6 10q3 6 6 0q3 6 6 0M-21 9l-16 -2M-21 13l-14 2M21 9l16 -2M21 13l14 2',ink,1.7)+dot(0,8,2,red)
 const pot=path('M-20 0H20L15 37H-15',tan)+rect(-23,-3,46,8,brown,2)
 const tree=rect(-4,0,8,145,brown)+repeat(8,i=>dot([0,-35,38,-22,16,0,-41,35][i],[-42,13,18,30,-22,22,-12,-14][i],32,[leaf,'#829555','#a9ab50'][i%3]))+line('M0 68l-24 -29M0 66l30 -36',brown,5)
 return '<svg viewBox="0 0 570 430" aria-hidden="true">'+
 dot(301,206,190,'#f9dfae')+dot(396,90,49,'#ef9956')+path('M47 137Q49 126 70 127C77 88 125 94 131 121Q159 117 163 137 M361 96Q377 81 393 86Q407 51 444 84Q474 75 490 96',white)+
 g('translate(70 199) scale(.73)',house)+g('translate(388 151) scale(.96)',house)+
 line('M157 76q10 -3 17 8q5 -13 15 -13M212 48q7 -2 11 5q2 -9 12 -9M310 67q9 -4 15 4q2 -10 12 -10',brown,3)+
 g('translate(88 241) scale(.84)',tree)+g('translate(500 245) scale(.85)',tree)+
 '<ellipse cx="291" cy="374" rx="244" ry="18" fill="#dac7a3"/>'+
 line('M65 393h58M408 399h77M128 406h30M309 404h62M21 370h36',tan,2)+
 rect(148,165,286,193,brown)+rect(156,177,270,158,'#a46b40')+rect(161,186,260,108,ink)+
 rect(179,219,11,60,brown)+rect(367,219,11,60,brown)+
 repeat(8,i=>g('translate('+(189+i*29)+' 208)',line('M0 0v16',white,1)+dot(0,16,4,gold)))+
 rect(139,286,301,83,tan,4)+repeat(14,i=>rect(146+i*21,297,2,70,'#ac7246'))+rect(131,283,317,12,brown,3)+rect(139,360,301,8,brown)+
 g('translate(284 261)',cat)+dot(264,285,7,white)+dot(303,285,7,white)+
 rect(213,307,152,39,white,4)+'<text x="289" y="334" fill="'+ink+'" text-anchor="middle" style="font: bold 20px serif;letter-spacing:4px">巷口市集</text>'+
 g('translate(191 263) scale(.56)',object('明信片'))+g('translate(392 255) scale(.7)',object('花束'))+
 repeat(9,i=>path('M'+(159+i*29)+' 117h29L'+(119+(i+1)*38)+' 188H'+(119+i*38)+'Z',i%2?white:a)+g('translate('+(119+i*38)+' 187)',path('M0 0H38V7A19 19 0 0 1 0 7Z',i%2?'#ffecca':a)))+
 rect(156,112,268,8,brown,4)+line('M121 188h338','#88472b',1)+
 g('translate(122 344)',g('rotate(-28)',sprig(leaf))+g('rotate(29)',sprig('#86954c'))+sprig(b)+pot)+
 g('translate(456 336) scale(1.35)',sprig(leaf)+g('rotate(24)',sprig(b))+g('rotate(-19)',sprig('#83974e'))+pot)+
 g('translate(180 319) rotate(-8)',path('M29 0L49 70H40L27 37',brown)+rect(-20,0,53,72,brown,2)+rect(-15,5,43,55,ink)+g('translate(7 22) scale(.75)',blossom(white))+line('M-6 41h24M-4 48h18',white,2))+
 g('translate(62 85)',star)+g('translate(503 122) scale(1.3)',star)+'</svg>'
}
