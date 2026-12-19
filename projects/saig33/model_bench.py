from playwright.sync_api import sync_playwright
from pathlib import Path
import time,hashlib,json,statistics
home='https://projects.wuduoyi.cn/saig33/'
phrases=['钓鱼','最近我在考虑换工作，又怕收入变少。','我现在不开心，我未来想赚1个亿','今天和老同学在路边吃了碗面，还是老味道。','想换工作，又怕少挣点儿。算了哈哈，我还没想好。']
with sync_playwright() as p:
 b=p.chromium.launch();rows=[];letters=[]
 t=b.new_page()
 t.set_default_timeout(24000)
 t.route('**/api/picture',lambda r:r.abort())
 res=t.goto(home,timeout=60000)
 sha=hashlib.sha256(res.body()).hexdigest()
 assert res.body()==Path('index.html').read_bytes()
 t.evaluate("""()=>{
    window.timer={};
    const original=window.fetch;
    window.fetch=async function(url,options){
      const r=await original.apply(this,arguments);
      if(String(url).endsWith('/api/letter'))window.streamBody=r.clone().text();
      return r
    };
    document.addEventListener('keydown',e=>{if(e.key==='Enter')window.timer={start:performance.now()}},true)
    document.addEventListener('click',e=>{if(e.target.closest('#arrange'))window.timer={start:performance.now()}},true)
    new MutationObserver(()=>{
      const q=document.querySelector('#question'),d=document.querySelector('#liveDraft');
      const elapsed=Number(((performance.now()-timer.start)/1000).toFixed(3));
      if((q?.classList.contains('writing')||d?.textContent)&&!timer.first)timer.first=elapsed;
      if((q&&promptState.model&&!pendingReply||document.querySelector('#letter,#retryDraft,#retryReply'))&&!timer.end)timer.end=elapsed
    }).observe(document.body,{subtree:true,childList:true,attributes:true});
 }""")
 for i,answer in enumerate(phrases):
  if i:t.evaluate('()=>{clearChat();chat()}')
  t.fill('#answer',answer)
  with t.expect_response('**/api/letter') as req:
   t.press('#answer','Enter')
   t.wait_for_function("()=>timer.end!==undefined")
  timing=t.evaluate("timer")
  response=req.value
  events=[json.loads(line[5:]) for line in t.evaluate('streamBody').splitlines() if line.startswith("data:")]
  result=events[-1].get('result',{})
  text=t.inner_text('#question')
  success=result.get('replies')==[text] and bool(text)
  rows.append(dict(输入=answer,模型完整问句秒=timing.get('end'),首段秒=timing.get('first',timing['end']),模型返回=result.get('replies'),界面内容=text,匹配=success,流片段=len(events)-1))
  print(rows[-1],flush=True)
  if i in (3,4):
   t.click('#arrange');t.wait_for_selector('#letter,#retryDraft',timeout=60000)
   timing=t.evaluate("timer")
   letters.append(dict(序号=i,完整秒=timing.get('end'),首段秒=timing.get('first'),稿数=t.evaluate("versions.filter(v=>v.generated).length"),原声=t.evaluate("versions.find(v=>v.generated)?.value")))
 print(letters)
 before=json.loads(Path('模型测速前.json').read_text(encoding='utf8'))
 med=statistics.median
 pre=med(x['模型完整问句秒'] for x in before['追问'])
 after=med(x['模型完整问句秒'] for x in rows if x['匹配'])
 first=med(x['首段秒'] for x in rows if x['匹配'] and x['首段秒'])
 ratios=dict(旧版完整秒=pre,新版完整秒=after,新版首段秒=first,完整提速倍数=round(pre/after,2),旧成信秒=med(x[1] for x in before['成信']),新成信秒=med(x['完整秒'] for x in letters))
 print(ratios)
 Path('模型测速后.json').write_text(json.dumps(dict(文件SHA256=sha,追问=rows,成信=letters,中位数=ratios,范围='公网 Chromium，同组虚构输入，5 次真实追问和 2 次三稿生成。拦截生图以隔离文字性能。旧版记录按键前至 API 完成，新版记录按键事件至模型回包显示，含网络波动。'),ensure_ascii=False,indent=2),encoding='utf8')
 b.close()
 assert all(x['匹配'] for x in rows) and all(x['稿数']==3 for x in letters)

