/* Original perspective illustration, drawn from geometric primitives. */
let svg = '<defs><pattern id="brick" width="20" height="10" patternUnits="userSpaceOnUse"><path d="M0 0H20M0 5H20M6 0V5M16 5V10" stroke="#562721" opacity=".28" stroke-width=".8"/></pattern><filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".64" numOctaves="3" stitchTiles="stitch"/></filter></defs>'
const line=(d,c,w=1,f="none")=>svg+='<path d="'+d+'" stroke="'+c+'" stroke-width="'+w+'" fill="'+f+'"/>'
const box=(x,y,w,h,c)=>svg+='<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+c+'"/>'
const dark='#41222a',gold='#efb675',shade='#6a2c27',wall='#bd6042'
svg+='<circle cx="405" cy="183" r="118" fill="#e8a865"/>'
for(let i=0;i<8;i++)box(250,174+12*i,310,1+i*.7,'#963e31')
for(const [x,y,s] of [[100,100,1],[143,78,.7],[175,103,.55],[368,43,.55]]){
  line('M'+x+' '+y+'q'+(10*s)+' 0 '+(16*s)+' 7q'+(5*s)+' -10 '+(14*s)+' -11',gold,1.8)
}
function arch(x,y,w,h,lit,door){
  const a='M'+x+' '+(y+h)+'v-'+(h-12)+'q0 -12 '+w/2+' -12t'+w/2+' 12v'+(h-12)
  line(a,shade,10,dark);line(a,'#da8757',4,dark);line(a,dark,1)
  box(x+4,y+14,w-8,h-17,lit?'#f1ba74':'#723b32')
  for(let j=1;j<4;j++)box(x+w*j/4-1,y+13,2,h-13,dark)
  for(let j=13;j<h;j+=18)box(x,y+j,w,2.6,dark)
  box(x-6,y+h,w+12,5,dark);box(x-5,y+h,w+10,2,gold)
  if(door)return
  box(x-9,y+h-4,w+18,5,dark)
  for(let j=-7;j<w+9;j+=5)box(x+j,y+h-24,1.8,22,dark)
  for(let j=0;j<=6;j+=4)box(x-9,y+h-25+j,w+18,2,dark)
}
function facade(x,y,skew,w,n,c,center){
  svg+='<g transform="translate('+x+' '+y+') skewY('+skew+')">'
  box(0,-14,w,410,c);box(0,-14,w,410,'url(#brick)')
  for(let j=0;j<=n;j++){
    let a=j*w/n
    box(a-6,0,12,360,shade);box(a-5,0,7,360,c)
    for(let k=3;k<350;k+=14)box(a-6,k,12,2,shade)
    box(a-10,-38,20,46,shade);box(a-7,-35,14,28,c);box(a-12,-39,24,5,dark);box(a-12,-40,24,2,gold)
  }
  for(let k=0;k<3;k++){
    const h=k*111
    for(let j=0;j<n;j++){
      const m=(j+.5)*w/n
      const size=center?58:36
      arch(m-size/2,h+17,size,76+k*3,(j+k*2)%3===0,k===2)
      if(k===0)box(m-4,8,8,12,'#da8551')
    }
    box(-3,h-6,w+6,10,dark);box(-4,h-9,w+8,4,'#f6b370')
    box(0,h-2,w,3,shade)
    if(k===0)for(let i=0;i<w;i+=9)box(i,h+2,4,5,dark)
  }
  if(center){
    box(-5,-41,w+10,23,shade);box(-8,-44,w+16,4,gold)
    svg+='<text fill="#ffda95" x="'+w/2+'" y="-23" text-anchor="middle" font-size="15" font-family="Georgia" letter-spacing="3">1910</text>'
  }
  svg+='</g>'
}
facade(-25,258,-21,310,5,'#a14936',false)
facade(375,139,24,240,4,'#874033',false)
facade(285,139,0,90,1,wall,true)
line('M275 96 Q277 57 313 43 L326 27 H334 L347 43 Q383 57 385 96 Z',dark,4,dark)
for(let i=-2;i<=2;i++)line('M330 36 Q'+(330+i*20)+' 60 '+(330+i*21)+' 94','#99513b',2)
box(328,6,4,25,dark);box(323,23,14,5,dark)
line('M254 386L282 354H378L406 386Z',dark,3,'#63272a')
for(let i=0;i<14;i++)line('M'+(282+i*7)+' 355L'+(254+i*11.5)+' 385','#b05338',2)
box(254,385,152,6,dark)
for(const x of [65,501]){
  box(x-3,339,6,161,dark)
  line('M'+(x-10)+' 340h20l4 -34h-28Z',dark,4,gold)
  line('M'+(x-17)+' 306l17 -19l17 19Z',dark,2,dark)
}
document.querySelector('#house').innerHTML=svg