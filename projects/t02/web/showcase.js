"use strict";
const cards=[...document.querySelectorAll("article")], tabs=[...document.querySelectorAll("nav a")];
function go(n) {
  if(n>=0 && n<cards.length) {
    history.replaceState(null,"","#"+cards[n].id);
    display();
  }
}
let current;
function display(){
  current=Math.max(0,cards.findIndex(x=>"#"+x.id===location.hash));
  cards.forEach((x,i)=>{
    x.hidden=i!==current;
    if(i===current) tabs[i].setAttribute("aria-current","step");
    else tabs[i].removeAttribute("aria-current");
  });
  document.querySelector("#prev").disabled=current===0;
  document.querySelector("#next").textContent=current===cards.length-1?"从头回看 ↺":"下一幕 →";
  document.querySelector("#number").textContent=(current+1)+" / "+cards.length;
  window.scrollTo(0,0);
}
tabs.forEach((t,i)=>t.onclick=ev=>{ev.preventDefault();go(i)});
document.querySelector("#prev").onclick=()=>go(current-1);
document.querySelector("#next").onclick=()=>go((current+1)%cards.length);
window.addEventListener("hashchange",display);
window.addEventListener("keydown",ev=>{
  if (ev.shiftKey||ev.metaKey||ev.altKey||ev.ctrlKey||ev.target.closest("pre")) return;
  if(ev.key==="ArrowLeft")go(current-1);
  if(ev.key==="ArrowRight")go(current+1);
});
display();
