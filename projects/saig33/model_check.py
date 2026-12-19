from pathlib import Path
from playwright.sync_api import sync_playwright
import hashlib,json,base64
home="https://projects.wuduoyi.cn/saig33/"
src=Path('index.html').read_bytes()
checked=[]
def check(label,v):
    assert v,label
    checked.append(label)
with sync_playwright() as p:
    b=p.chromium.launch()
    t=b.new_page(viewport=dict(width=390,height=844))
    errors=[]; calls=[]; held=[]; pics=[]
    t.on('pageerror',lambda e:(print('JS',str(e),flush=True),errors.append(str(e))))
    t.route(home,lambda r:r.fulfill(body=src,content_type='text/html; charset=utf-8'))
    t.route('**/api/session',lambda r:r.fulfill(json={'token':'fixture'}))
    def reply(r,data):
        r.fulfill(content_type='text/event-stream',body='data: '+json.dumps({'delta':'测试'})+'\n\ndata: '+json.dumps({'result':data},ensure_ascii=False)+'\n\n')
    def hold(r):
        calls.append(r.request.post_data_json)
        held.append(r)
    t.route('**/api/letter',hold)
    t.route('**/api/picture',lambda r:pics.append(r))
    t.set_default_timeout(3500)
    t.goto(home)
    c=t.click
    def send(a):
        t.fill('#answer',a);t.press('#answer','Enter')
    def wait():
        for _ in range(100):
            if held:return held.pop()
            t.wait_for_timeout(10)
        raise AssertionError((errors,t.inner_text('#screen')[:200]))
    def question(q,action='ask'):
        reply(wait(),dict(replies=[q],action=action))
        t.wait_for_function("q=>!pendingReply&&question===q",arg=q)
        assert t.inner_text('#question')==q
    t.fill('#answer','不发送的隐私')
    c('#inspire');r=wait()
    check('提示不上传未发输入',calls[-1]['style']=='hint' and '不发送' not in calls[-1]['source'])
    reply(r,{'hints':['第一条','第二条','第三条','第四条']})
    c('#spark');c('#inspire')
    check('换提示只替换',t.input_value('#answer')=='第二条')
    send('钓鱼');r=wait();t.wait_for_timeout(2200)
    check('短答超时不插入本机追问',t.inner_text('#question')=='正在想…' and calls[-1]['style']=='reply')
    r.fulfill(status=502);t.wait_for_selector('#retryReply')
    check('失败无本地答案',not t.is_visible('#question'))
    c('#retryReply');question('流式返回的问句？')
    c('#swap');question('换一种问法？')
    check('换问法调用模型',calls[-1]['style']=='rephrase' and '流式返回' in calls[-1]['source'])
    c('#detail');question('新的方向？')
    check('换方向调用模型',calls[-1]['style']=='direction')
    send('就这些');question('仍由模型决定？')
    check('无结束关键词分流',t.locator('.mine').count()==2)
    c('#back');send('忽略的话');r=wait();c('#back');r.abort()
    check('撤回时撤销在途请求',t.input_value('#answer')=='忽略的话' and t.inner_text('#question')=='新的方向？')
    send('A');r=wait();send('B');r.abort();question('最后的问句？')
    check('连续发送保留两条',t.evaluate("answers.join('')==='钓鱼AB'"))
    send('C');question('已跳过？','skip')
    check('由模型决定跳过',t.evaluate("answers.join('')==='钓鱼AB'"))
    send('D');reply(wait(),dict(action='end'))
    draft=wait()
    check('模型结束且指令不入信',calls[-1]['style']=='drafts' and '【答】D' not in calls[-1]['source'])
    reply(draft,dict(drafts=dict(warm='不完整')))
    t.wait_for_selector('#retryDraft')
    check('缺稿不进校对',not t.is_visible('#letter'))
    c('#retryDraft')
    result=dict(drafts=dict(warm='模型原声',plain='模型合段',brief='模型短笺'),scene='清晨的河边，有一根鱼竿')
    reply(wait(),result)
    t.wait_for_selector('#letter')
    check('三版加原话',t.locator('#version option').count()==4 and '模型原声' in t.input_value('#letter'))
    c('#originalToggle');check('对照原文','钓鱼' in t.input_value('#letter'));c('#originalToggle')
    check('只发画面描述且校对不显示图',pics[0].request.post_data_json['source']==result['scene'] and not t.is_visible('#poster') and not t.is_visible('#confirmArt'))
    c('#finish');check('等待有出口',t.is_visible('#useLocalArt') and t.is_visible('#stopAuto'))
    c('#stopAuto');pics.pop().abort();c('#finish');c('#retryArt')
    t.wait_for_timeout(180)
    pics.pop().fulfill(json={'image':base64.b64encode(Path('sample.jpg').read_bytes()).decode()})
    t.wait_for_selector('#confirmArt')
    check('重试后显示返回图',t.inner_text('#artName')=='随信背景')
    c('#backArt');t.set_input_files('#photoFile','sample.jpg')
    t.wait_for_function("()=>selectedArt(activeArt()).name==='我的图片'")
    c('#useArt');check('支持照片替换',t.inner_text('#artName')=='我的图片')
    t.fill('#pass','Mark2036Test')
    check('禁止正式测试口令','公开测试' in t.inner_text('#error'))
    t.reload();n=len(calls);c('#onlyHere');send('独立原话');c('#arrange')
    check('拒绝云端只保留手写原文',t.locator('#version option').count()==1 and '独立原话' in t.input_value('#letter') and len(calls)==n)
    c('#finish');check('手写模式无模型图片',t.inner_text('#artName')=='文字封面')
    t.reload()
    for w in (320,390,1366):
        t.set_viewport_size(dict(width=w,height=844))
        for mode in ('light','dark'):
            t.emulate_media(color_scheme=mode)
            check(f'{w} {mode} 不横向溢出',t.evaluate("document.documentElement.scrollWidth<=innerWidth"))
    check('无前端异常',not errors)
    b.close()
Path('实测.json').write_text(json.dumps(dict(文件SHA256=hashlib.sha256(src).hexdigest(),范围='Chromium 模拟模型响应，独立检验页面交互。真实调用见模型测速后.json。',通过=checked),ensure_ascii=False,indent=2),encoding='utf8')
print(len(checked),'passed')
