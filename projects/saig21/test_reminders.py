"""独立样例检验到店提醒的时间窗口、人数去重和滚动复购率。"""
from contextlib import closing
import datetime as dt
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
import app

checks=[]
def check(label,actual,expected):
    if actual!=expected:
        raise AssertionError((label,actual,expected))
    checks.append(label)
    print('PASS',label)

def simulate(c):
    c.execute("DELETE FROM orders")
    a,b=app.MAIN+1,app.MAIN+4
    def sent(uid,days):
        day=app.date(days)
        return c.execute("INSERT INTO inbox VALUES(NULL,?,'站内信',?,'样例',?)",
                         (uid,day+' 09:00:00',day)).lastrowid
    def paid(uid,days,time,amount):
        c.execute('INSERT INTO orders VALUES(NULL,?,?,?,?,0,0,NULL)',
                  (uid,app.date(days)+' '+time,amount,amount))
    for days in range(35,0,-1):
        sent(a,days)
    first=sent(b,10)
    c.execute('INSERT INTO opened VALUES(?,?)',(first,app.stamp()))
    paid(a,2,'09:00:00',500)
    paid(a,1,'08:59:59',1000)
    paid(a,1,'09:00:00',1300)
    paid(b,3,'09:00:00',2200)
    paid(b,3,'09:00:01',9999)
    paid(None,1,'09:00:01',900)
    data=app.dashboard(c,90)
    check('只展示最近30条，汇总包含36条且按会员去重',
          [len(data['history']),data['outreach']],
          [30,dict(messages=36,sent=2,read=1,returned=2,paid=5000)])
    check('两次提醒间的订单归前一次，下一条同秒订单归后一次',
          [m['paid'] for m in data['history'][:2]],[1300,1500])
    check('恰好168小时计入，多一秒排除',
          next(m['paid'] for m in data['history'] if m['id']==first),2200)
    check('区间按发送日期筛选',app.dashboard(c,7)['outreach'],
          dict(messages=6,sent=1,read=0,returned=1,paid=2800))
    for days in (7,30,90):
        result=app.dashboard(c,days)
        check(f'{days}天趋势逐日核算，散客和同日重复购买排除',
              [(p['buyers'],p['repeat']) for p in result['trend']],
              [(0,0)]*3+[(1,0),(2,0),(2,1),(2,1)])
    c.execute("UPDATE coupons SET expires=? WHERE uid=?",(app.date(-15),a))
    check('超过14天才到期的券不推荐',app.upcoming_coupons(c,a),{})
    c.execute("UPDATE coupons SET expires=? WHERE uid=?",(app.date(-14),a))
    check('14天内有效券可进入预览',a in app.upcoming_coupons(c,a),True)
    c.execute("UPDATE coupons SET used=? WHERE uid=?",(app.stamp(),a))
    check('券已核销，预览不再包含优惠',app.upcoming_coupons(c,a),{})

if __name__=='__main__':
    clock=dt.datetime(2026,12,18,16,0,tzinfo=app.ZONE)
    with TemporaryDirectory() as tmp,patch.object(app,'now',return_value=clock),patch.object(app,'DB',str(Path(tmp)/'sample.sqlite')):
        app.init()
        with closing(app.connect()) as c:
            simulate(c)
    Path(__file__).with_name('reminders.json').write_text(json.dumps(checks,ensure_ascii=False,indent=2),'utf8')
    print('PASS',len(checks))
