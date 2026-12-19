// Three original prints, drawn with a repeatable seed. Coordinates use a 900-unit paper height.
function paint(canvas, style, dark, wide, variation=0, plan=null) {
  const W=wide?1740:840, H=900, scale=wide?1:1.65;
  canvas.width=W*scale; canvas.height=H*scale;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.scale(scale,scale);
  let seed=3388+style+variation;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const tone=(v,a=1)=>'rgba('+[v,v,v,a].join(',')+')';
  function rect(x,y,w,h,v,a){ctx.fillStyle=tone(v,a);ctx.fillRect(x,y,w,h)}
  function path(points,v,width=0,a=1){
    ctx.beginPath(); for(const [x,y] of points)ctx.lineTo(x,y);
    if(width){ctx.strokeStyle=tone(v,a);ctx.lineWidth=width;ctx.stroke()}
    else{ctx.fillStyle=tone(v,a);ctx.fill()}
  }
  function circle(x,y,r,v,a=1,line=0){
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);
    if(line){ctx.lineWidth=line;ctx.strokeStyle=tone(v,a);ctx.stroke()}
    else{ctx.fillStyle=tone(v,a);ctx.fill()}
  }
  function wash(y,h,...values){
    let grad=ctx.createLinearGradient(0,y,0,y+h);
    values.forEach((s,i)=>grad.addColorStop(i/(values.length-1),Array.isArray(s)?tone(...s):tone(s)));
    ctx.fillStyle=grad;ctx.fillRect(0,y,W,h)
  }
  function noise(size=1024){
    const data=Array.from({length:size},()=>rand()-.5);
    return x=>{let i=Math.floor(x);return data[i%size]*(1-x+i)+data[(i+1)%size]*(x-i)}
  }
  const halfway=wide ? .825 : .685, sunX=W*halfway, sunY=wide?370:445;
  const aspect=canvas.clientHeight?(W/H)/(canvas.clientWidth/canvas.clientHeight):1;
  const light=dark?230:32;
  if(dark) wash(0,H,19,26,61,142,24);
  else wash(0,H,248,241,212,237,116);
  if(dark||style===1)for(let j=0;j<730;j++)circle(rand()*W,rand()*660,rand()**4*1.35+.3,light,rand()*.63);
  ctx.save();ctx.translate(sunX,sunY);
  const correction=wide?Math.min(1,1/aspect):Math.min(1.05,1.28/aspect);
  ctx.scale(aspect*correction,correction);
  ctx.translate(-sunX,-sunY);
  // A dry ink disc in a luminous sky.
  const radius=style===1?103:style===0?74:62;
  circle(sunX,sunY,radius,dark?241:254);
  if(style===1){
    for(const r of [138,149,209,303,415,421]){
      circle(sunX,sunY,r,light,.55,.85);
      for(let i=0;i<48;i++){
        let angle=i*Math.PI/24;
        let pt=s=>[sunX+Math.sin(angle)*s,sunY+Math.cos(angle)*s];
        path([pt(r),pt(r+(i%4?3:9))],light,1,.7)
      }
    }
    circle(sunX+29,sunY-22,radius*.97,dark?42:40);
    for(let [x,y,r] of [[-175,-115,10],[131,-69,5],[-89,105,6],[278,-120,13],[-280,115,17],[149,0,4]])circle(sunX+x,sunY+y,r,light);
    for(let i=0;i<20;i++){
      let x=rand()*W,y=250+rand()*410,r=3+rand()*9;
      path([[x,y-r],[x+1,y-1],[x+r*.7,y],[x+1,y+1],[x,y+r],[x-1,y+1],[x-r*.7,y],[x-1,y-1]],light,.0,.85)
    }
  }
  function pine(x,y,h,v){
    let t=rand()*.14-.07;
    path([[x-1,y+3],[x+t*h,y-h],[x+1,y+3]],v);
    for(let j=0;j<16;j++){
      let a=j/19, l=(.045+a*.19)*h*(.5+rand()*.6);
      let cx=x+(1-a)*t*h, cy=y-(1-a)*h,side=j%2?-1:1;
      path([[cx,cy-h*.085],[cx+l*side,cy+l*.54],[cx+l*side*.58,cy+l*.48],[cx+l*side*.89,cy+l*.78],[cx,cy+h*.092]],v,0,.84);
    }
  }
  function ridge(heights,rough,v,trees=0,base=H){
    const n=noise(),pts=[];
    for(let x=0;x<=W;x++){
      const u=x/W*(heights.length-1),i=Math.min(Math.floor(u),heights.length-2);
      let y=heights[i]+(heights[i+1]-heights[i])*(u-i);
      for(let f=1;f<=128;f*=2)y+=rough*n(x*f/130+f*5)/f**.8;
      y=Math.min(y,base); pts.push([x,y]);
      if(trees&&y<base-1&&rand()<.29)pine(x,y+2,rand()**3*trees+2,v);
    }
    path([...pts,[W,base],[0,base]],v);
  }
  ctx.restore();
  let water=style===0?680:633;
  if(style!==2){
    ridge([435,507,478,562,492,573,524,562,480,437],86,dark?78:183,0,water);
    wash(470,water-470,[225,0],[dark?173:246,.92]);
    ridge([498,547,527,590,605,570,603,580,499],62,dark?51:133,style?0:9,water);
    wash(535,water-535,[215,0],[dark?165:253,.95]);
    ridge([555,569,599,644,661,690,660,593,550],49,dark?32:86,style?0:22,water);
    wash(572,water-572,[215,0],[dark?165:248,.85]);
  }
  wash(water,H-water,...(dark?[106,46,16]:[221,184,66]));
  for(let j=0;j<3400;j++){
    const a=rand(),x=rand()*W,y=water+a*(H-water);
    rect(x,y,(a+.2)*rand()*67,rand()*(a+1.3),rand()<.6?26:250,rand()*.29);
    if(j%4===0)rect(sunX+(rand()-.5)*(36+215*a),y,rand()*32,.3+rand()*1.8,255,rand()*.85)
  }
  if(style===0){
    ridge([598,638,656,682,704,720,689,653,617],29,dark?29:52,38,680);
    // A single boat with a standing ferryman and a long pole.
    ctx.save();ctx.translate(W*.55,739);
    path([[-47,-9],[-31,-5],[20,-5],[49,-11],[29,0],[-33,0]],18);
    path([[-22,-6],[-17,-17],[2,-16],[8,-5]],23);
    circle(17,-23,3.5,18);path([[13,-6],[16,-22],[20,-21],[23,-6]],15);
    path([[10,-24],[17,-29],[24,-24]],17);
    path([[11,-21],[45,4]],20,1.4);
    for(let i=0;i<42;i++)rect(rand()*76-40,rand()*11+1,rand()*14,1,29,rand()*.5);
    ctx.restore()
  }
  if(style===2){
    ctx.save();ctx.translate(sunX-104,686);
    const beam=dark?241:255;
    path([[0,-190],[-605,-263],[-605,-105]],beam,0,.35);
    path([[-28,0],[-14,-168],[14,-168],[27,0]],21);
    path([[-23,-5],[-12,-160],[1,-160],[-6,-5]],227);
    rect(-23,-173,46,10,18);rect(-15,-201,30,30,18);
    rect(-11,-198,22,21,246);rect(-1,-198,3,22,25);
    path([[-24,-200],[0,-221],[24,-200]],18);rect(-1,-237,2,21,18);
    for(let i=0;i<3;i++)rect(-6,-130+i*44,6,14,17);
    rect(25,-43,67,42,230);path([[15,-43],[57,-74],[102,-43]],20);rect(51,-31,16,31,21);
    ctx.restore();
    ridge([782,766,737,727,674,654,652,645,675],36,32);
    for(let i=0;i<200;i++)rect(rand()*W,734+rand()*82,rand()*105,rand()*2,230,rand()*.6);
  }
  if(style===0)for(const [dx,dy,s] of [[-225,8,1.2],[-187,-25,.88],[-150,-4,.58],[-129,-31,.91],[-271,1,.55],[-111,-54,.48]]){
    ctx.save();ctx.translate(sunX+dx,sunY+dy+(wide?64:0));ctx.rotate(rand()*.75-.45);ctx.scale(s,s);
    path([[-15,-5],[-5,-4],[0,0],[6,-5],[16,-7],[7,-3],[0,3],[-6,-2]],light);
    ctx.restore();
  }
  if(style===0)ridge([663,745,797,830,873,860,818,785,703],37,19,107);
  else if(style===1)ridge([697,730,777,814,850,839,784,704],52,17,0);
  else ridge([751,780,814,831,861,803,770],55,17);
  wash(wide?672:730,wide?228:170,[12,0],[12,.96]);

  // Grain is part of the printed illustration.
  const print=ctx.getImageData(0,0,canvas.width,canvas.height),pixels=print.data;
  for(let i=0;i<pixels.length;i+=4){
    const value=pixels[i]+(rand()+rand()-1)*(pixels[i]<70?13:19);
    pixels[i]=pixels[i+1]=pixels[i+2]=value
  }
  ctx.putImageData(print,0,0)
}

