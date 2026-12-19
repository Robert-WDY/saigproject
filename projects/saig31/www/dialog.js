'use strict';
let talking=new URLSearchParams(location.search).get('mode')!=='select'&&location.protocol!=='file:',turns=[],asked=1;
const firstPrompt='从你的业务里找出先要解决的问题。查相似案例和方法，给出能执行、可核对的方案。';
const modeSwitch=()=>'<div class="mode"><button type="button" data-act="selectMode" aria-pressed="'+!talking+'">'+icon('list')+'逐项选择</button><button type="button" data-act="chatMode" aria-pressed="'+talking+'">'+icon('chat')+'对话诊断</button></div>';
const shortFields=()=>draft.slice(0,6).map((v,i)=>v===null?'':button('revise-'+i,labels[i]+' · '+esc(fmt(i,v)),'tag')).join('');
function switchMode(toChat){
 if(toChat&&location.protocol==='file:')return toast('对话需要在线服务，请使用公网入口。离线可逐项选择。');
 if(talking===toChat)return;
 talking=toChat;
 if(!talking)advance();
 else render();
}
function dialogHistory(entry){
 const rows=entry.body.dialog;
 if(!rows?.length)return '';
 return '<details><summary>回看诊断对话 · '+rows.length+' 轮</summary>'+rows.map((t,k)=>'<blockquote><b>第 '+(k+1)+' 轮</b>　'+esc(t.q)+'<br><small>'+esc(t.label)+'</small>　'+esc(t.answer)+'</blockquote>').join('')+'</details>';
}
