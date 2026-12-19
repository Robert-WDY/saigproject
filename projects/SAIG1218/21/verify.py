from pathlib import Path
import tempfile,threading,json,contextlib,collections
from playwright.sync_api import sync_playwright
import app
root=Path(__file__).parent.resolve()
db=tempfile.TemporaryDirectory(dir=root)
app.DB=str(Path(db.name)/'test.db')
server=app.serve(0)
threading.Thread(target=server.serve_forever,daemon=True).start()
url='http://127.0.0.1:%s/'%server.server_port
def call(who, action, status=200, **params):
    with contextlib.closing(app.connect()) as c:
        with c:
            c.execute("BEGIN IMMEDIATE")
            try:
                out=app.api(c,action,params,who)
            except app.Reject as e:
                c.rollback()
                assert e.status==status,(action,e.status,status)
                return
            assert status==200,(action,status)
            return out
owner=call('','login',kind='owner',pin='210021')['token']
guest=call('','login',kind='guest')['token']
uid=call(guest,'state')['user']['id']
call(guest,'subscribe',403,channel='站内信')
call(guest,'join')
call(guest,'join')
assert len(call(guest,'state')['coupons'])==1
call(owner,'send',403,uid=uid,channel='站内信')
call(guest,'subscribe',channel='站内信')
call(guest,'subscribe',channel='模拟短信')
call(owner,'send',403,uid=uid,channel='站内信')
call(guest,'subscribe',channel='')
call(owner,'send',403,uid=uid,channel='模拟短信')
assert call(guest,'state')['messages']==[]
call(guest,'subscribe',channel='站内信')
call(owner,'send',uid=uid,channel='站内信')
call(owner,'send',409,uid=uid,channel='站内信')
call(guest,'subscribe',channel='')
assert [m['channel'] for m in call(guest,'state')['messages']]==['站内信']
print("PASS voluntary join, switched channel, revocation, same-day dedupe")
call(guest,'birth',400,birth='02-30')
call(guest,'birth',birth=app.date()[5:8]+'14')
ticket=call(guest,'state')['coupons'][0]
assert ticket['title']=='生日专享券' and len(call(guest,'state')['coupons'])==2
call(guest,'code',400,points=10)
call(guest,'code',coupon=ticket['id'],points=0)
code=call(guest,'state')['code']['code']
call(owner,'pay',400,code=code,gross=2999)
r=call(owner,'pay',code=code,gross=3099)
assert (r['paid'],r['balance'])==(2099,20)
call(owner,'pay',409,code=code,gross=3099)
call(guest,'code',400,coupon=ticket['id'],points=0)
call(guest,'code',points=20)
code=call(guest,'state')['code']['code']
call(owner,'pay',400,code=code,gross=200)
r=call(owner,'pay',code=code,gross=375)
assert (r['paid'],r['balance'])==(175,1)
call(guest,'code',points=0)
with contextlib.closing(app.connect()) as c:
    code=app.one(c,'SELECT code FROM codes WHERE uid=?',uid)['code']
    c.execute("UPDATE codes SET expires='2000-01-01' WHERE uid=?",(uid,))
    c.commit()
call(owner,'pay',409,code=code,gross=500)
print('PASS month voucher, minimum, replay, rounding, expiry, point caps')
def verify_rate():
    with contextlib.closing(app.connect()) as c:
        buyers={u for u, in c.execute("SELECT id FROM users WHERE joined IS NOT NULL")}
        orders=list(c.execute("SELECT uid,created FROM orders"))
    for days in (7,30,90):
        visits=collections.Counter(u for u,t in orders if u in buyers and app.date(days-1)<=t[:10]<=app.date())
        n=sum(x>1 for x in visits.values())
        d=call(owner,'state',days=days)
        assert (d['repeat'],d['buyers'],d['rate'])==(n,len(visits),f"{100*n/len(visits):.1f}" if visits else None)
        print('PASS',days,'days',n,len(visits),d['rate'])
with sync_playwright() as pw:
    b=pw.chromium.launch()
    p=b.new_page(viewport=dict(width=390,height=844))
    p.set_default_timeout(3000)
    err=[]
    p.on('pageerror',lambda e:err.append(str(e)))
    p.on('request',lambda r:err.append(r.url) if not r.url.startswith(url) else None)
    p.goto(url)
    p.wait_for_selector('[data-a="show"]')
    def click(a):
        p.locator(('dialog ' if p.locator('dialog[open]').count() else '')+'[data-a="'+a+'"]:visible').first.click()
        for i in range(80):
            if p.evaluate('!busy'):break
            p.wait_for_timeout(25)
        assert p.evaluate('!busy')
    def snap(n):
        assert not err,err
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        p.evaluate('scrollTo(0,0)')
        p.screenshot(path=root/'screens'/(n+'.png'),animations='disabled')
    with contextlib.closing(app.connect()) as c:
        c.execute("UPDATE users SET name='测试会员' WHERE id=?", (uid,))
        c.commit()
    click('switch');click('guest')
    snap('01-自愿入会')
    click('join')
    assert '未订阅' in p.inner_text("main")
    click('tab:3');click('sub:站内信')
    snap('02-授权与退订')
    click('customer');click('regular')
    click('switch');click('guest')
    assert '已订阅' in p.inner_text('main')
    click('unsub')
    click('tab:3')
    assert '已退订' in p.inner_text('main') and '未订阅' in p.inner_text('main')
    click('customer');click('regular')
    p.set_viewport_size(dict(width=1280,height=900))
    snap('03-会员与生日券')
    p.locator('.ticket button').first.click()
    p.select_option('#points','20')
    click('generate')
    code=p.inner_text('#pass')
    click('owner');p.fill('#pin','210021');click('signin')
    p.fill('#code',code);p.fill('#amount','38.50')
    click('preview')
    assert '¥26.50' in p.inner_text('#bill')
    click('pay')
    assert '核销成功' in p.inner_text('#bill')
    snap('04-核销')
    click('tab:0')
    snap('05-复购率')
    verify_rate()
    click('tab:1')
    p.fill('#amount','10000.009')
    assert p.input_value('#amount')=='10000.009','收银框截断粘贴的小数，可能悄悄改变收款金额'
    click('preview')
    assert '两位小数' in p.inner_text('main #error')
    b.close()
with contextlib.closing(app.connect()) as c:
    c.execute("DELETE FROM orders")
    c.commit()
verify_rate()
print('PASS Chromium, no external requests, three-decimal paste, zero denominator')
server.shutdown()
server.server_close()
db.cleanup()