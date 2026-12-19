// Only these fictional replies enter the example. Never borrow the writer's draft.
function openExample(){
  const dialog=$('letterExample');
  $('sampleBody').textContent=wrapLetter(modelExample.body);
  $('sampleQA').replaceChildren();
  modelExample.qa.forEach(([question,answer])=>{
    const q=document.createElement('dt'),a=document.createElement('dd');
    q.textContent=question;a.textContent=answer;
    $('sampleQA').append(q,a)
  });
  $('returnToDraft').textContent=stage===2?'继续校对':turns.length||draft?'继续写信':'开始写我的信';
  dialog.showModal();dialog.scrollTop=0
}
function bindExample(){
  $('openExample').onclick=openExample;
  $('closeExample').innerHTML=icon('close');
  $('closeExample').onclick=$('returnToDraft').onclick=()=>$('letterExample').close()
}
