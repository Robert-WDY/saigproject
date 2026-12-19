// Original vector drawings for SAIG #16. All paths use local coordinates.
const svg=(w,h,body)=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`
const at=(x,y,s,b,a=0)=>`<g transform="translate(${x} ${y}) rotate(${a}) scale(${s})">${b}</g>`
const path=(d,f='none',s='none',w=2)=>`<path d="${d}" fill="${f}" stroke="${s}" stroke-width="${w}"/>`
const dot=(x,y,r,f='white',s='none',w=2)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" stroke="${s}" stroke-width="${w}"/>`
const navy='#213f67',gold='#ffb841',coral='#fc8458',blue='#62b2ff',mint='#64bf95'
const star=(x,y,s,c=gold)=>at(x,y,s,path('M0 -12Q2 -1 10 0Q1 2 0 12Q-2 2 -10 0Q-2 -1 0 -12',c))
const leaf=path('M63 29Q33 33 32 9Q58 6 63 29M63 29Q58 2 84 2Q88 22 63 29','#7bd88d',navy,3)+path('M52 22L63 29L72 15','none','#38976f',2.6)
function pup(friend=false, mood='warm'){
 const color=friend?'#ffcb72':blue, edge=navy
 const tummy=path('M19 103Q14 61 56 64C84 66 90 111 142 113Q70 160 19 103','#fffcf2')
 const eye=(x,y)=>mood=='spark'?path(`M${x-6} ${y}q6 -10 12 0`,'none',edge,4):dot(x,y,5.7,edge)+dot(x-1.5,y-2,1.7)
 return path('M112 85Q139 100 154 72Q144 50 157 45Q166 43 175 63Q195 58 200 69Q203 84 170 84Q160 117 121 124',color,edge,3.5)
 +path('M12 74C16 31 48 17 77 24C110 29 120 60 127 79Q136 100 159 99C132 134 82 149 33 124Q2 112 9 88Q3 81 12 74',color,edge,3.5)
 +path('M121 82Q126 111 155 101L163 89L147 85','#62b2ff'.replace(blue,color))
 +tummy+path('M34 123Q95 154 152 106','none',edge,3.5)
 +path('M27 52Q35 37 49 36','none','#ffffffa6',6)+dot(58,34,2.8,'#ffffffbc')
 +eye(31,77)+eye(77,74)
 +`<g fill="#ff998e"><ellipse cx="22" cy="89" rx="8" ry="4"/><ellipse cx="88" cy="85" rx="9" ry="4.8"/></g>`
 +(mood=='cool'?path('M45 90q6 5 12 0','none',edge,3)+path('M17 68h26v11q-11 16 -26 1zM64 67h27v12q-12 16 -27 0zM43 73h21','none',edge,3):path('M42 87Q52 90 63 85Q55 110 42 87','#fc8075',edge,3))
 +path('M98 95Q119 69 127 85Q132 107 103 112',color,edge,3.5)
 +path('M16 105Q-1 119 17 124Q25 125 30 117',color,edge,3)
 +(friend?path('M33 30C15 16 55 -4 80 8Q104 19 87 28Q54 23 33 30','#ff8163',edge,3.5)+path('M60 6l-2 -5','none',edge,4):leaf)
}
function avatar(v='warm',b=false){return svg(146,142,at(5,11,.89,pup(b,v)))}
const cloud=path('M0 24Q-4 15 12 14Q15 -2 32 4Q49 -9 61 13Q81 13 77 24Z','#fff')
const splash=path('M0 7Q-13 -9 -6 -11Q4 -10 0 7M7 8Q8 -5 15 -3Q19 4 7 8','#56b1ec')
function scene(v,peer='spark'){
 const tree=(x,y,s)=>at(x,y,s,path('M0 0Q-9 -22 7 -26Q13 -51 25 -30Q42 -23 35 -1','#73c99f')+path('M19 0V-23M19 -12L10 -18','none','#409e83',2))
 let skyline=path('M0 154C54 132 74 155 133 129S230 130 284 127S364 57 458 113L500 102V184H0','#a1dbe4')+path('M50 166Q172 110 250 146Q330 116 371 131T500 118V185H50','#7ecaba')
 for(let x=390;x<510;x+=20)skyline+=tree(x,159,.8+Math.sin(x)*.43)
 let waves=''
 for(let i=0;i<40;i++)waves+=path('M'+((i*97)%510)+' '+(165+(i*31)%69)+'q9 3 '+(9+i%23)+' 0','none',i%3?'white':'#48addf',2.7)
 let tower=path('M0 0H27L21 -51H6Z','#f19b62')+path('M13 -70V-51','none','#627c99',2)
 for(let i=0;i<4;i++)tower+=at(13,-8-i*14,1-i*.12,path('M-26 0L-18 -1L0 -12L18 -1L26 0L18 5H-18Z','#647fa0'))
 return svg(500,232,`<defs>
 <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#bde6ff"/><stop offset=".7" stop-color="#f6fbff"/></linearGradient>
 <linearGradient id="fade"><stop stop-color="white" stop-opacity="0"/><stop offset=".32" stop-color="white"/></linearGradient>
 <linearGradient id="bt" x2="0" y2="1"><stop offset=".82" stop-color="white"/><stop offset="1" stop-color="white" stop-opacity="0"/></linearGradient>
 <mask id="m"><path d="M0 0H500V232H0Z" fill="url(#fade)"/></mask>
 <mask id="n"><path d="M0 0H500V232H0Z" fill="url(#bt)"/></mask></defs>
 <g mask="url(#m)"><g mask="url(#n)">`+path('M0 0H500V232H0Z','url(#sky)')+dot(380,61,33,'#ffcf66')+at(30,60,1.3,cloud)+at(279,24,.9,cloud)+at(402,52,1.5,cloud)+at(105,12,.66,cloud)
 +skyline+at(421,143,.85,tower)+tree(453,160,1.3)+tree(396,160,.8)+tree(373,160,1.1)
 +path('M0 155Q91 145 212 156T500 153V232H0Z','#8ed7fa')+waves+'</g></g>'
 +at(164,128,.9,splash,-26)+at(397,133,.86,splash,38)+at(277,89,.72,pup(true,peer),-8)
 +`<g transform="translate(295 26) scale(-1 1) rotate(-12)">`+at(0,0,1.04,pup(false,v))+'</g>'
 +at(106,175,1.4,path('M0 0Q6 -10 14 0Q20 -18 33 -4Q39 -9 44 -1Q80 -7 90 4Q22 12 0 0','white'))
 +at(305,179,1.16,path('M0 0Q8 -9 25 1Q35 -10 44 -1Q63 -22 71 1Q92 -3 92 5Q34 10 0 0','white'))
 +star(95,97,1.05)+star(423,169,.75)+star(317,75,.85)+star(185,30,.62)+dot(149,141,4)+dot(409,143,3)
 +path('M285 58Q277 43 267 51Q258 60 285 76Q311 56 300 49Q292 44 285 58','#ff8d7e','white',2))
}
function tile(i){
 let b=[
 dot(15,38,10,'#fffcf1',navy,3)+dot(49,38,10,'#fffcf1',navy,3)+path('M15 38L25 21L33 38H15M33 38L43 23H26M49 38L41 14H48M20 20H28','none','#ed8148',3)+path('M19 19H28M39 14H48','none',navy,3)+path('M47 21h13l-2 7h-10Z',gold,navy),
 path('M11 32Q14 57 42 52Q51 48 54 32Z','#fff',navy,3)+path('M13 34Q6 23 21 22Q27 14 42 22Q51 19 53 34Z','#ffd05f',navy,2.5)+path('M17 30q7 -11 14 0q5 -13 14 -2M32 26L53 6M37 26L60 10','none','#b56c39',2.6)+path('M9 33h46','none',navy,3)+path('M25 38q6 9 13 0',coral,navy),
 path('M7 18L32 24L57 14V48L32 54L7 48Z','#88afff',navy,2.8)+path('M10 12Q19 10 32 18Q40 11 54 10V41Q39 42 32 48Q23 42 10 42Z','#fffdf5',navy,2.6)+path('M32 18v29M15 22l10 3M15 29l10 3M38 31l9 -3','none','#6194db')+path('M38 15l7 -3v13l-4 -2l-3 4Z',coral)
 ][i]
 return svg(66,64,at(1,0,1,b,-2)+star(10,9,.48,'#f1a52e')+star(57,51,.44))
}

