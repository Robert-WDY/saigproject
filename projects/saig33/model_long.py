from pathlib import Path
from playwright.sync_api import sync_playwright
import time,json,hashlib
home='https://projects.wuduoyi.cn/saig33/'
lines=['小时候每逢周末，我跟我爸总爱骑车去江边。他那辆旧单车叮当响，隔着老远我就能听出来。后来我去外地上学，回来得少，车也落了灰。今天说好下午五点出发，结果我才到楼下就看见他早早在那里等。车筐里装了两瓶水，还是小时候那只掉漆的蓝水壶。骑到第一个路口，他笑我骑得太快，喊了一声慢点儿。哈哈，以前总是他在前面等我。','沿着堤坝骑了一阵，原来卖烤红薯的小摊已经搬了，倒是那家小面馆一直在。我们把车锁好，进去一人点了碗面，他照旧把我不吃的葱花挑走。其实我现在已经吃葱了，我没说。老板问我们是不是经常过来，我说以前常来，现在隔好几年才有这么一次。我也不知道下一次是什么时候。之前一直觉得换份工作就能有空，现在又有点怕少挣点儿，算了哈哈，还没想好。','我想留住的是回去时他骑在前面哼歌的那一小段。天还没黑，路边有两只麻雀，看见我们就飞起来，绕一圈又落在路边。我爸没看到，问我乐什么。其实也没什么，就是觉得这样真好。十年后我希望我俩还能一起骑车，慢点儿也行，不用骑到哪儿，也不用专门挑个周末。那辆老车要是还能骑，记得把刹车修一修。']
with sync_playwright() as p:
 b=p.chromium.launch();t=b.new_page()
 t.route('**/api/picture',lambda r:r.abort())
 src=t.goto(home,timeout=60000).body()
 assert src==Path('index.html').read_bytes()
 for i,s in enumerate(lines):
    t.fill('#answer',s)
    assert t.input_value('#answer')==s
    if i<2:
        t.press('#answer','Enter')
        t.wait_for_function("()=>!pendingReply")
        assert not t.is_visible('#retryReply')
 start=time.monotonic()
 t.click('#arrange');t.wait_for_selector('#liveDraft:not(:empty),#letter,#retryDraft',timeout=60000)
 first=time.monotonic()-start
 t.wait_for_selector('#letter,#retryDraft',timeout=60000)
 total=time.monotonic()-start
 assert t.is_visible('#letter'),t.inner_text('#screen')
 vals=t.evaluate('versions.filter(v=>v.generated).map(v=>v.value)')
 assert len(vals)==3
 result=dict(SHA256=hashlib.sha256(src).hexdigest(),范围='公网长文虚构写信，拦截绘图，实际模型三版结果供核对',原文=lines,输入字数=len(''.join(lines)),首段秒=round(first,3),完成秒=round(total,3),长度=list(map(len,vals)),三稿=vals)
 print({k:v for k,v in result.items() if k not in ['原文','三稿']})
 Path('长文模型实测.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8')
 b.close()
