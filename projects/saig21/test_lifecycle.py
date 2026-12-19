"""Isolated transaction and permissions checks using a controllable test clock."""
from contextlib import closing
import tempfile
import datetime as dt
from pathlib import Path
from unittest.mock import patch
import app
from verify import ok,post,state,check,results
import verify,threading,json

def simulate():
    start=app.now().replace(hour=12,minute=5)
    clock=[start]
    with patch.object(app,'now',side_effect=lambda:clock[0]):
        o=ok('login',kind='owner')['token']
        g=ok('login',kind='guest')['token']
        alt=ok('login',kind='guest')['token']
        ok('join',g)
        uid=state(g)['user']['id']
        ok('subscribe',g,channel='站内信')
        ev=state(g)['consent'][0]['id']
        ok('subscribe',g,channel='')
        ok('subscribe',g,channel='站内信')
        check('退订再订阅同渠道，旧版本拒发',post('send',o,channel='站内信',uid=uid,consent_id=ev)[0],403)
        ok('code',g,points=0)
        code=state(g)['code']['code']
        check('菜单价与实收不符',post('request',o,code=code,items={'鱼籽炸酱面':1},gross=1999)[0],400)
        order=dict(code=code,items={'鱼籽炸酱面':1},gross=2200,mode='打包')
        ref=ok('request',o,**order)['ref']
        check('其他人不能代付',post('approve',alt,ref=ref)[0],403)
        check('确认期间禁止重复现金收款',post('pay',o,**order)[0],409)
        ok('withdraw',o,ref=ref)
        check('老板撤回后不能支付',post('approve',g,ref=ref)[0],409)
        ref=ok('request',o,**order)['ref']
        ok('decline',g,ref=ref)
        check('拒付作废旧码、无订单',[state(g)['code'],len(state(g)['orders'])],[None,0])
        ok('code',g,points=0)
        order['code']=state(g)['code']['code']
        ref=ok('request',o,**order)['ref']
        clock[0]+=dt.timedelta(minutes=6)
        check('六分钟后超时，顾客不能确认',[post('approve',g,ref=ref)[0],ok('status',o,ref=ref)['state']],[409,'已失效'])
        def buy(gross,points=0,coupon=None):
            ok('code',g,points=points,coupon=coupon)
            return ok('pay',o,code=state(g)['code']['code'],gross=gross)['order']
        first=buy(2400)
        check('顾客不能出餐',post('ready',g,id=first)[0],403)
        check('不能跳过叫号',post('picked',o,id=first)[0],409)
        feedback=dict(id=first,rating='一般',tag='口味偏咸')
        check('未取餐不能评价',post('review',g,**feedback)[0],409)
        ok('ready',o,id=first);ok('picked',o,id=first)
        check('他人不能代评',post('review',alt,**feedback)[0],400)
        ok('review',g,**feedback)
        check('重复评价拒绝',post('review',g,**feedback)[0],400)
        def record():
            return next(u for u in state(o)['people'] if u['id']==uid)
        coupon=state(g)['coupons'][0]['id']
        second=buy(2400,20,coupon)
        check('同日两次付款，一天到店',[record()['visits'],record()['purchases']],[1,2])
        check('24−20+17=21 分',state(g)['user']['points'],21)
        check('有后续订单不能直接退早期消费',post('refund',o,id=first,reason='餐品问题')[0],409)
        ok('refund',o,id=second,reason='餐品问题')
        check('退款撤销17分返20分退原券',[state(g)['user']['points'],state(g)['coupons'][0]['used'],record()['purchases']],[24,None,1])
        check('第二次退款拒绝',post('refund',o,id=second,reason='餐品问题')[0],409)
        check('已退款不叫号',post('ready',o,id=second)[0],409)
        clock[0]+=dt.timedelta(days=8)
        o=ok('login',kind='owner')['token']
        consent=record()['consent_id']
        check('一周后未解决的投诉仍阻止营销',post('send',o,uid=uid,channel='站内信',consent_id=consent)[0],409)
        ok('resolve',o,id=first,fix='已调整备餐')
        check('八天后已处理，进入建议名单',record()['suggested'],True)
        preview=record()['preview']
        check('预览与实际不符时拦截',post('send',o,uid=uid,channel='站内信',consent_id=consent,preview='已过期')[0],409)
        ok('send',o,uid=uid,channel='站内信',consent_id=consent,preview=preview)
        with closing(app.connect()) as c,c:
            # Only in the isolated fixture, recreate the authenticated customer session.
            c.execute("UPDATE auth SET expires=? WHERE token=?",(app.stamp(60),g))
            if not c.execute("SELECT 1 FROM auth WHERE token=?",(g,)).fetchone():
                c.execute("INSERT INTO auth VALUES(?,?,'customer',?)",(g,uid,app.stamp(60)))
        last=buy(3000,20,coupon)
        check('预览与收件箱一致',state(g)['messages'][0]['body'],preview)
        check('回店实付按分统计',state(o)['outreach'],dict(sent=1,read=0,returned=1,paid=2300,messages=1))
        check('隔八天再付，提醒和付款同秒也计入回店',[record()['visits'],record()['purchases'],state(o)['history'][0]['returned']],[2,2,1])
        ok('refund',o,id=last,reason='顾客取消')
        check('退款扣回回店实付',state(o)['outreach']['paid'],0)
        check('退款撤销回店标记',[record()['visits'],state(o)['history'][0]['returned']],[1,0])
        check('散客现金订单重试仅记一次',[post('pay',o,walkin=True,gross=2200,ref='a'*32)[0] for i in range(2)],[200,409])

with tempfile.TemporaryDirectory() as tmp:
    app.DB=str(Path(tmp)/'orders.sqlite')
    s=app.serve(0)
    verify.base=f'http://127.0.0.1:{s.server_port}'
    threading.Thread(target=s.serve_forever,daemon=True).start()
    try:simulate()
    finally:s.shutdown();s.server_close()
Path(__file__).with_name('lifecycle.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),'utf8')
print('PASS',len(results))
