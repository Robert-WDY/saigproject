// Private local drafts. Only a reviewed excerpt is eligible for the optional cloud service.
let versions=[], current=0, sourceKey='';
function wrapLetter(body){
  return '十年后的我：\n\n'+body.trim()+'\n\n'+date[0]+' 年 '+date[1]+' 月 '+date[2]+' 日的我'
}
function exactLetter(values=answers){
  return '写给 '+destination+' 年的我：\n\n'+values.join('\n\n')+'\n\n'+day+' 的我'
}
function prepareDrafts(){
  const key=turnKey();
  if(key!==sourceKey){
    stopComposition();composeNote='';forgetPainting();
    const original=exactLetter();
    versions=[{id:'original',name:'原话 · 一字不改',value:original,initial:original}];
    current=0;sourceKey=key
  }
  letter=versions[current].value
}
function originalIndex(){return versions.findIndex(v=>v.id==='original'||v.name.startsWith('原话'))}
function discardDrafts(){
  stopComposition();composeNote='';
  versions=[];sourceKey='';current=0
}
function populateVersions(selector){
  selector.replaceChildren();
  const shown=new Set();
  versions.map((v,i)=>({v,i})).sort((a,b)=>Number(!!b.v.generated)-Number(!!a.v.generated))
    .forEach(({v,i})=>{
      const option=new Option(v.name,String(i));
      // Keep each slot for draft restoration, but don't offer several identical letters.
      option.hidden=shown.has(v.value)&&i!==current&&i!==originalIndex()&&v.value===v.initial&&!v.gallery;
      shown.add(v.value);selector.add(option)
    });
  selector.value=String(current)
}
function postmark(){
  return `<svg aria-hidden="true" class="postmark" viewBox="0 0 130 82" fill="none" stroke="currentColor">
    <g transform="rotate(-10 88 40)"><circle cx="88" cy="41" r="37"/><circle cx="88" cy="41" r="33" stroke-dasharray="1.6 1.9"/>
    <path d="M55 31H121M55 51H121M78 19H98M81 61h14"/>
    <g stroke="none" fill="currentColor" text-anchor="middle" font-family="Georgia,serif">
    <text x="88" y="27" font-size="8" letter-spacing="1">MARK</text><text x="88" y="47" font-size="17" letter-spacing="1">${destination}</text>
    <text x="88" y="59" font-size="7">+ 10 Y</text></g></g>
    <path d="M2 34q10 -5 21 0t21 0t17 0M2 41q10 -5 21 0t21 0t17 0M2 48q10 -5 21 0t21 0t17 0M2 55q10 -5 21 0t21 0t17 0"/></svg>`
}
function edit(){
  stopReply();
  render(2,`<div class="postalTitle"><div><span>寄信日　${date.join(' . ')}</span><h2 tabindex="-1" id="label">写给 ${destination} 年的我</h2></div>${postmark()}</div>
  <div class="draftbar"><select id="version" aria-label="选择信件版本"></select>
  <button id="originalToggle" type="button">用我的原话</button></div>
  <p id="writerNote" role="status" hidden></p>
  <div class="row draftNote"><p class="hint" id="draftInfo"></p><button id="openExample">成信示例</button></div>
  <div class="write paper"><textarea id="letter" maxlength="1500" aria-labelledby="label" autocomplete="off" spellcheck="false"></textarea>
  <div class="inputbar"><button id="compare" class="subtle" aria-expanded="false">对照原话</button><button id="restore" class="subtle" hidden>还原</button><span id="length"></span></div></div>
  <div class="original" id="source" hidden></div>${errorBox}
  <div id="artBadge" role="status" class="eyebrow"></div>
  <div class="actions"><button id="back">继续聊聊</button>${button('finish','去封存')}</div>`,'下载的信件只包含选中稿和配图');
  bindExample();draftControl();
  $('artForm').hidden=false;
  $('savePic').hidden=true;
  const field=$('letter'),selector=$('version');
  function pick(i){
    current=i;populateVersions(selector);field.value=versions[i].value;
    artNight=document.documentElement.dataset.dark==='true';
    ensureGallery(versions[i]);
    $('draftInfo').textContent=i===originalIndex()?'按发送顺序保留原句。':versions[i].generated?'模型整理 · 核对一下，像你自己说的吗？':'已保存的旧稿';
    $('originalToggle').hidden=versions.length<2||originalIndex()<0;
    $('originalToggle').textContent=i===originalIndex()?'回到上一稿':'用我的原话';
    field.oninput();field.scrollTop=0;
    syncCard(versions[i]);recordDraft()
  }
  field.oninput=()=>{
    const active=versions[current];
    if(active.value!==field.value){

      if(!active.pending&&!active.customBrief)delete active.description;

      
      active.notice=active.choice?'信稿有改动，请检查配图是否仍合适。':'';
      clearTimeout(cardTimer);
      cardTimer=setTimeout(()=>{if(field.isConnected&&active===activeArt())syncCard(active)},250)
    }
    pictureButton();
    letter=active.value=field.value;
    $('restore').hidden=letter===active.initial;
    $('length').textContent=letter.length+' / 1500';$('error').textContent='';
    field.style.height='auto';field.style.height=Math.max(230,field.scrollHeight+8)+'px'
  };
  const raw=originalIndex();let previous=current===raw?versions.findIndex((v,i)=>i!==raw):current;
  $('originalToggle').onclick=()=>{
    if(current!==raw){previous=current;pick(raw)}else pick(previous);
    field.focus({preventScroll:true})
  };
  selector.onchange=()=>{

    pick(Number(selector.value))
  };
  $('restore').onclick=()=>{if(confirm('还原这个版本，放弃对它的手动修改？')){versions[current].value=versions[current].initial;pick(current)}};
  pick(current);autoBackground();
  $('compare').onclick=()=>{
    $('source').hidden=!$('source').hidden;$('source').textContent=answers.join('\n');
    $('compare').setAttribute('aria-expanded',String(!$('source').hidden));
    $('compare').textContent=$('source').hidden?'对照原话':'收起原话';
    if(!$('source').hidden)$('source').scrollIntoView({block:'nearest'})
  };
  $('writerNote').hidden=!composeNote;$('writerNote').textContent=composeNote;
  $('back').onclick=()=>{
    if(versions.some(v=>v.initial!==v.value)&&!confirm('如果改动对话，再次整理将重建所有草稿。确定继续聊天吗？'))return;
    stopComposition();composeNote='';chat()
  };
  $('finish').onclick=()=>{
    if(!letter.trim())return notify('信件还是空的，请先补上内容。');
    stopComposition();composeNote='';revealCard()
  }
}
