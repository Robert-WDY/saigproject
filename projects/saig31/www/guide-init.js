'use strict';
let left=300000,end=0;
const button=document.querySelector('#start');
function update(){
 if(end)left=Math.max(0,end-Date.now());
 const s=Math.ceil(left/1000);
 document.querySelector('time').textContent=String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');
 if(!s){end=0;button.textContent='重新计时'}
}
if(button){
 button.onclick=()=>{if(end){update();end=0;button.textContent='继续'}else{if(!left)left=300000;end=Date.now()+left;button.textContent='暂停'}update()};
}
const resetBtn=document.querySelector('#reset');
if(resetBtn){
 resetBtn.onclick=()=>{left=300000;end=0;if(button)button.textContent='开始计时';update()};
}
setInterval(update,200);
