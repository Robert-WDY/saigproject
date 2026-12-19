from pathlib import Path
from playwright.sync_api import sync_playwright
import hashlib,json
home='https://projects.wuduoyi.cn/saig33/'
with sync_playwright() as p:
 b=p.chromium.launch()
 t=b.new_page()
 content=t.goto(home,timeout=60000).body()
 assert content==Path('index.html').read_bytes()
 t.set_default_timeout(23000)
 t.route("**/api/picture",lambda r:r.abort())
 requests=[]
 t.on('request',lambda r:requests.append(r.post_data_json['style']) if r.url.endswith('/letter') else None)
 t.fill('#answer','今晚想在家做一碗葱油面。')
 t.press('#answer','Enter')
 t.wait_for_function('()=>!pendingReply')
 out=[t.inner_text('#question')]
 for button in ['#swap','#detail']:
    t.click(button)
    t.wait_for_function('()=>!pendingReply')
    assert not t.is_visible('#retryReply'),(button,t.inner_text('#error'))
    out.append(t.inner_text('#question'))
 print(out,flush=True)
 t.evaluate("""()=>{
  window.results=[];
  let start=0,el=document.getElementById('spark');
  document.getElementById('inspire').addEventListener('click',()=>{start=performance.now()},true)
  new MutationObserver(()=>{if(!el.hidden)requestAnimationFrame(()=>results.push([el.textContent,Math.round((performance.now()-start)*10)/10]))}).observe(el,{childList:true})
 }""")
 for i in range(4):
    t.click('#inspire')
    t.wait_for_function("n=>results.length>n",arg=i)
    if i==0:t.click('#spark')
    assert t.input_value('#answer')==t.inner_text('#spark')
 results=t.evaluate('results')
 print(results,requests,flush=True)
 assert requests==['reply','rephrase','direction','hint'] and len(set(x[0] for x in results))==4
 Path('提示实测.json').write_text(json.dumps(dict(SHA256=hashlib.sha256(content).hexdigest(),范围='虚构输入，真实网关。提示切换计时从点击事件到文案更新后的动画帧，非独立推理耗时。',追问换问法换方向=out,提示和耗时毫秒=results,请求=requests),indent=2,ensure_ascii=False),encoding='utf8')
 b.close()
