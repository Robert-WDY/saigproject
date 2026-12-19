"""#21 本地回归。启动独立 HTTP 端口和临时库，不写演示库。"""
import collections
from contextlib import closing
import concurrent.futures
import datetime
import hashlib
import json
from pathlib import Path
import sqlite3
import tempfile
import threading
from urllib.request import urlopen, Request
from urllib.error import HTTPError
from playwright.sync_api import sync_playwright
import app

root=Path(__file__).resolve().parent
results=[]
shots=root/'screens'
shots.mkdir(exist_ok=True)
def check(case, actual, expected):
    ok=actual==expected
    results.append(dict(case=case,actual=actual,expected=expected,passed=ok))
    print("PASS" if ok else "FAIL",case,str(actual)[:120],flush=True)
    if not ok:
        raise AssertionError((case,actual,expected))

def post(action,token='',**params):
    req=Request(base+'/api/'+action,data=json.dumps(params).encode(),headers={'Content-Type':'application/json','Authorization':token})
    try:
        with urlopen(req,timeout=8) as r:
            return r.status,json.load(r)
    except HTTPError as e:
        return e.code,json.load(e)

def ok(a,t='',**p):
    code,data=post(a,t,**p)
    if code!=200: raise AssertionError((a,code,data))
    return data

def state(t):
    return ok('state',t)

def verify_counts(owner,tag):
    with closing(sqlite3.connect(app.DB)) as c, c:
        all_orders=c.execute("SELECT uid,created FROM orders").fetchall()
    today=datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=8))).date()
    for n in (7,30,90):
        counts=collections.Counter(u for u,s in all_orders if 0<=(today-datetime.date.fromisoformat(s[:10])).days<n)
        dates=collections.defaultdict(set)
        for u,s in all_orders:
            if 0<=(today-datetime.date.fromisoformat(s[:10])).days<n:
                dates[u].add(s[:10])
        r=sum(len(x)>1 for x in dates.values())
        d=ok('state',owner,days=n)
        check(f'{tag} / {n} 天 [复购人数,消费人数,百分比]',[d['repeat'],d['buyers'],d['rate']],
              [r,len(counts),format(100*r/len(counts),'.1f') if counts else None])
        check(f'{tag} / {n} 天逐人核账',all(counts[u['id']]==u['purchases'] and len(dates[u['id']])==u['visits'] for u in d['people']),True)

def backend():
    o=ok('login',kind='owner')['token']
    g=ok('login',kind='guest')['token']
    main=ok('login',kind='regular')['token']
    uid=state(g)['user']['id']
    check('缺少会话 / 顾客收银 / 顾客发信 / 老板替顾客授权',
          [post('state')[0],post('pay',g)[0],
           post('send',g)[0],post('subscribe',o,channel='站内信')[0]],[401,403,403,403])
    check('伪造角色和会员号不返回他人数据',ok('state',g,role='owner',uid=app.MAIN)['user']['id'],uid)
    check('未入会不能授权或生成码',[post('subscribe',g,channel='站内信')[0],post('code',g,points=0)[0]],[403,403])
    ok('join',g);ok('join',g)
    check('重复加入只发一张见面券且不代为订阅',[len(state(g)['coupons']),state(g)['user']['channel'],state(g)['messages']],[1,'',[]])
    def send(ch):
        u=next(u for u in state(o)['people'] if u['id']==uid)
        return post('send',o,uid=uid,channel=ch,consent_id=u['consent_id'],preview=u.get('preview'))[0]
    check('未授权、伪造空渠道均拒绝',[send('站内信'),send(''),len(state(g)['messages'])],[403,403,0])
    ok('subscribe',g,channel='站内信')
    check('缺少授权版本拒发',post('send',o,uid=uid,channel='站内信')[0],403)
    check('异渠道拒绝',send('模拟短信'),403)
    ok('subscribe',g,channel='模拟短信')
    check('改渠道，旧授权失效',[send('站内信'),len(state(g)['messages'])],[403,0])
    check('模拟短信按新渠道送达，每日限一次',[send('模拟短信'),send('模拟短信'),[m['channel'] for m in state(g)['messages']]],[200,409,['模拟短信']])
    ok('subscribe',g,channel='')
    check('退订后拒发，历史不变',[send('模拟短信'),len(state(g)['messages'])],[403,1])
    check('非法生日',post('birth',g,birth='02-30')[0],400)
    other_month=(int(app.date()[5:7])%12)+1
    ok('birth',g,birth=f'{other_month:02}-01')
    check('非当月不发 / 不可改生日反复领取',[len(state(g)['coupons']),post('birth',g,birth=app.date()[5:])[0]],[1,400])
    check('余额不足、非整数、负数、超限、非十倍',[post('code',t,points=x)[0] for t,x in [(g,10),(main,1.5),(main,-10),(main,60),(main,1)]],[400]*5)
    cid=state(g)['coupons'][0]['id']
    check('跨顾客用券拦截',post('code',main,points=0,coupon=cid)[0],400)
    ok('code',g,points=0,coupon=cid)
    old=state(g)['code']['code']
    ok('code',g,points=0,coupon=cid)
    code=state(g)['code']['code']
    check('刷新后旧码无效',post('pay',o,code=old,gross=2000)[0],409)
    check('金额负数、零、小数分、超上限、少一分',[post('pay',o,code=code,gross=x)[0] for x in [-1,0,1.5,1000001,1999]],[400]*5)
    check('失败不改变余额、订单、券',[state(g)['user']['points'],len(state(g)['orders']),state(g)['coupons'][0]['used']],[0,0,None])
    with concurrent.futures.ThreadPoolExecutor(2) as pool:
        statuses=sorted(pool.map(lambda _:post('pay',o,code=code,gross=2000)[0],range(2)))
    check('并发同码 / 刚好满额，只结算一笔',[statuses,len(state(g)['orders']),state(g)['user']['points']],[[200,409],1,15])
    check('旧券不可再用',post('code',g,points=0,coupon=cid)[0],400)
    ok('code',g,points=10)
    code=state(g)['code']['code']
    check('全额抵扣、实付为零拒绝',post('pay',o,code=code,gross=100)[0],400)
    ok('pay',o,code=code,gross=299)
    check('实付 1.99 积 1 分，先扣 10 后加 1',state(g)['user']['points'],6)
    ok('code',g,points=0)
    code=state(g)['code']['code']
    with closing(sqlite3.connect(app.DB)) as c, c:
        c.execute("UPDATE codes SET expires='2001-01-01' WHERE code=?",(code,))
        c.execute("UPDATE coupons SET expires='2001-01-01' WHERE uid=?",(app.MAIN,))
    check('过期码及过期券',[post('pay',o,code=code,gross=500)[0],post('code',main,points=0,coupon=state(main)['coupons'][0]['id'])[0]],[409,400])
    verify_counts(o,'交易后')
    with closing(sqlite3.connect(app.DB)) as c, c:
        c.execute("DELETE FROM orders")
    check('零消费人数不显示虚假比率',state(o)['rate'],None)
    with closing(sqlite3.connect(app.DB)) as c, c:
        for u,offset in [(app.MAIN,29),(app.MAIN,0),(uid,30),(uid,0)]:
            c.execute("INSERT INTO orders VALUES(NULL,?,?,100,100,0,1,NULL)",(u,app.date(offset)+' 00:00:00'))
    check('含第 30 个自然日，不含更早一天',state(o)['rate'],'50.0')
    ok('logout',o)
    check('退出后老板令牌失效',post('state',o)[0],401)

def browser(width):
    issues=[]
    def observe(page):
        page.on('pageerror',lambda e:issues.append(str(e)))
        page.on('request',lambda r:issues.append(r.url) if not r.url.startswith(base+'/') else None)
        page.set_default_timeout(5000)
    def click(page,key):
        page.locator(f'[data-a="{key}"]:visible').first.click()
        page.wait_for_selector('body[aria-busy=true]',state='detached')
    def text(page,sel='main'):
        return page.locator(sel).inner_text()
    def shot(page,name):
        if width==1366:
            page.evaluate('window.scrollTo(0,0)')
            page.screenshot(path=shots/(name+'.png'),animations='disabled')
    def layout(page,label):
        check(f'{width}px {label}无横向溢出',page.evaluate('document.documentElement.scrollWidth<=innerWidth && (!document.querySelector("dialog").open || document.querySelector("dialog").scrollWidth<=document.querySelector("dialog").clientWidth+1)'),True)
    size={'width':width,'height':940 if width>500 else 844}
    c=b.new_page(viewport=size)
    o=b.new_page(viewport=size)
    for pg in [c,o]:observe(pg)
    c.goto(base)
    c.wait_for_selector('.hero')
    layout(c,'会员中心')
    shot(c,'01-member')
    click(c,'guest')
    shot(c,'02-join')
    layout(c,'入会')
    click(c,'join')
    check('页面一键入会，默认不订阅','入会见面券' in text(c) and '未订阅' in text(c),True)
    click(c,'birth')
    c.select_option('#month',app.date()[5:7])
    click(c,'saveBirth')
    c.reload(); c.wait_for_selector('.hero')
    check('登记生日后刷新仍只有一张生日券',text(c).count('生日专享券'),1)
    click(c,'switch');click(c,'regular')
    click(c,'tab:3');click(c,'sub:站内信')
    o.goto(base+'/?owner')
    o.wait_for_selector('#rate')
    check('老板入口直达看板',o.locator('dialog[open]').count(),0)
    layout(o,'经营概览')
    check('老板初始比率',text(o,'#rate'),'59.3%')
    shot(o,'05-owner')
    o.select_option('#range','7');o.wait_for_selector('body[aria-busy=true]',state='detached')
    check('老板七天筛选',text(o,'#rate'),'11.5%')
    click(o,'tab:2');o.select_option('#subset','复购')
    check('明细中复购人数','共 6 人' in text(o,'#people'),True)
    click(o,'tab:3')
    o.fill('#search','林小满')
    click(o,'send:100021')
    click(c,'unsub')
    check('退订一步生效','未订阅' in text(c),True)
    click(o,'confirm')
    check('老板旧页面提交被拦截','已拦截' in text(o,'dialog'),True)
    click(o,'close');click(c,'refresh')
    check('未产生模拟消息','暂无消息' in text(c),True)
    click(c,'sub:站内信')
    click(o,'refresh');o.fill('#search','100021')
    click(o,'send:100021');click(o,'confirm');click(c,'refresh')
    c.get_by_role('button',name='查看消息').click()
    c.wait_for_selector('body[aria-busy=true]',state='detached')
    check('顾客看到授权消息',text(c).count('现拌的鱼籽炸酱面'),1)
    layout(c,'授权收件箱')
    c.wait_for_selector('#toast:empty',state='attached')
    shot(c,'03-consent')
    click(c,'unsub');click(c,'tab:2')
    c.locator('.ticket button').first.click()
    c.select_option('#points','20')
    click(c,'generate')
    code=text(c,'#pass')
    layout(c,'会员码')
    click(o,'tab:1');o.fill('#code',code);o.fill('#amount','29.99')
    click(o,'preview')
    check('差一分不可核销','满 30' in text(o),True)
    o.fill('#amount','38.50');click(o,'preview')
    check('预览实付金额','¥26.50' in text(o,'#bill'),True)
    click(o,'cash');click(o,'pay')
    layout(o,'收银')
    check('收银凭据',all(s in text(o,'#bill') for s in ['核销成功','¥26.50','+26','274']),True)
    shot(o,'04-checkout')
    c.wait_for_selector('dialog',state='hidden')
    click(c,'filter:已使用')
    check('顾客端生日券已核销','生日专享券' in text(c),True)
    click(c,'tab:1')
    check('积分账本回写',all(s in text(c) for s in ['274','26.50','20 分']),True)
    click(o,'customer')
    check('切回顾客端','经营概览' not in text(o,'header') and '会员中心' in text(o,'header'),True)
    click(c,'show');click(c,'generate')
    current=text(c,'#pass')
    c.get_by_role('button',name='切到老板核销').click()
    c.wait_for_selector('body[aria-busy=true]',state='detached')
    check('同一标签切换老板带入当前会员码',c.input_value('#code'),current)
    c.fill('#amount','20');click(c,'preview')
    c.fill('#amount','25')
    check('改价必须重新核对',c.locator('[data-a="pay"]').count(),0)
    click(c,'customer');click(c,'show');click(c,'cancel')
    check('顾客可作废未核销的码',c.locator('dialog[open]').count(),0)
    check(f'{width}px JS 异常及外部请求',issues,[])
    c.context.close();o.context.close()

if __name__=='__main__':
    with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
        b=pw.chromium.launch()
        for n in [1366,390]:
            app.DB=str(Path(temp)/(str(n)+'.db'))
            s=app.serve(0)
            base=f'http://127.0.0.1:{s.server_port}'
            threading.Thread(target=s.serve_forever,daemon=True).start()
            try:
                if n==1366:
                    verify_counts(ok('login',kind='owner')['token'],'初始')
                    with closing(sqlite3.connect(app.DB)) as c, c:
                        print('seed orders:',c.execute('SELECT count(*) FROM orders').fetchone())
                browser(n)
                if n==1366:backend()
            finally:
                s.shutdown();s.server_close()
        b.close()
    report=dict(when=app.stamp(),scope='synthetic_only',checks=len(results),details=results,sha256={
        p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in [root/'app.py',root/'verify.py',*(root/'static').glob('*')]})
    (root/'results.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),'utf8')
    print('ALL PASS',len(results))
