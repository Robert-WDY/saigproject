"""陶仙居 #21 · 本机演示。只使用标准库，SQLite 的写入串行化。"""
import datetime as dt
import json
import os
from pathlib import Path
import random
import re
import secrets
import sqlite3
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

BASE = Path(__file__).resolve().parent
DB = os.getenv("SHOP_DB", str(BASE / "shop.sqlite3"))
ZONE = dt.timezone(dt.timedelta(hours=8))
CHANNELS = ("站内信", "模拟短信")
TEXT = "陶仙居今天有现拌的鱼籽炸酱面，有空来坐坐吧。可在「到店提醒」一键退订。"
MAIN = 100021

def now():
    return dt.datetime.now(ZONE)

def date(n=0):
    return (now().date() - dt.timedelta(days=n)).isoformat()

def stamp(minutes=0):
    return (now() + dt.timedelta(minutes=minutes)).strftime("%Y-%m-%d %H:%M:%S")

def connect():
    c = sqlite3.connect(DB, timeout=10)
    c.row_factory = sqlite3.Row
    c.execute("PRAGMA foreign_keys=ON")
    return c

def one(c, sql, *args):
    row = c.execute(sql, args).fetchone()
    return dict(row) if row else None

def rows(c, sql, *args):
    return [dict(row) for row in c.execute(sql, args)]

def init():
    c = connect()
    c.executescript("""
    CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT, joined TEXT,
        birth TEXT, points INTEGER CHECK(points>=0), channel TEXT, changed TEXT);
    CREATE TABLE IF NOT EXISTS auth(token TEXT PRIMARY KEY, uid INTEGER, role TEXT, expires TEXT);
    CREATE TABLE IF NOT EXISTS coupons(id INTEGER PRIMARY KEY, uid INTEGER REFERENCES users,
        title TEXT, discount INTEGER, minimum INTEGER, expires TEXT, used TEXT,
        period TEXT, UNIQUE(uid,title,period));
    CREATE TABLE IF NOT EXISTS issued(code TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS codes(code TEXT PRIMARY KEY, uid INTEGER REFERENCES users,
        coupon INTEGER, points INTEGER, expires TEXT);
    CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY,uid INTEGER REFERENCES users,
        created TEXT, gross INTEGER, paid INTEGER, spent INTEGER, earned INTEGER, ticket TEXT);
    CREATE TABLE IF NOT EXISTS inbox(id INTEGER PRIMARY KEY,uid INTEGER REFERENCES users,
        channel TEXT, sent TEXT, body TEXT, day TEXT, UNIQUE(uid,day));
    CREATE TABLE IF NOT EXISTS bills(
        ref TEXT PRIMARY KEY, code TEXT, uid INTEGER, placed TEXT, expires TEXT,
        state TEXT, gross INTEGER, items TEXT, coupon INTEGER, order_id INTEGER UNIQUE,
        method TEXT, refunded TEXT, reason TEXT);
    CREATE UNIQUE INDEX IF NOT EXISTS one_request ON bills(code) WHERE state='待付款';
    CREATE TABLE IF NOT EXISTS reviews(
        oid INTEGER PRIMARY KEY REFERENCES orders, rating TEXT, tag TEXT, created TEXT,
        resolution TEXT, resolved TEXT);
    CREATE TABLE IF NOT EXISTS opened(mid INTEGER PRIMARY KEY REFERENCES inbox, seen TEXT);
    CREATE INDEX IF NOT EXISTS orders_member ON orders(uid,created);
    CREATE INDEX IF NOT EXISTS inbox_member_sent ON inbox(uid,sent);
    CREATE TABLE IF NOT EXISTS kitchen(ref TEXT PRIMARY KEY,mode TEXT,ready TEXT,picked TEXT);
    CREATE VIEW IF NOT EXISTS receipts AS
        SELECT o.*, b.items,b.method,b.refunded,b.reason,b.ref AS bill,
               r.rating,r.tag,r.resolution,r.resolved,k.mode,k.ready,k.picked
        FROM orders o LEFT JOIN bills b ON b.order_id=o.id LEFT JOIN reviews r ON r.oid=o.id LEFT JOIN kitchen k ON k.ref=b.ref;
    CREATE TABLE IF NOT EXISTS devices(key TEXT PRIMARY KEY,uid INTEGER,expires TEXT);
    CREATE TABLE IF NOT EXISTS consent(id INTEGER PRIMARY KEY,uid INTEGER REFERENCES users,
        changed TEXT, channel TEXT);
    CREATE INDEX IF NOT EXISTS consent_member ON consent(uid,id);
    """)
    with c:
        c.execute('BEGIN IMMEDIATE')
        if not one(c, 'SELECT id FROM users LIMIT 1'):
            seed(c)
        c.execute("DELETE FROM auth WHERE expires<=?", (stamp(),))
        c.execute("DELETE FROM codes WHERE expires<=?", (stamp(),))
    c.close()

def issue(c, u):
    if not u["joined"]:
        return
    uid = u["id"]
    if u["birth"] and u["birth"][:2] == date()[5:7]:
        end = (now().date().replace(day=28) + dt.timedelta(days=4)).replace(day=1) - dt.timedelta(days=1)
        c.execute("INSERT OR IGNORE INTO coupons VALUES(NULL,?,'生日专享券',1000,3000,?,NULL,?)",
                  (uid, str(end), date()[:4]))

def seed(c):
    rng = random.Random(2121)
    for i in range(128):
        uid = MAIN + i
        name = "林小满" if not i else "陈张余赵朱何方宋郑周杨沈叶邱韩王"[i%16]+["雨桐","晓","悦","梓涵","子安","嘉宁","晨","一帆"][i//16]
        birth = date()[5:8]+"18" if not i else f"{rng.randint(1,12):02}-{rng.randint(1,28):02}"
        ch = ("站内信" if i%3==1 else "模拟短信" if i%5==2 else "")
        c.execute("INSERT INTO users VALUES (?,?,?,?,0,?,?)",(uid,name,date(120+i),birth,ch,stamp(-6000) if ch else None))
        if ch:
            c.execute("INSERT INTO consent VALUES(NULL,?,?,?)",(uid,stamp(-6000),ch))
        orders = ([(112,19),(97,25),(81,22),(65,16),(58,24),(49,17),(38,21),(28,20),(21,27),(13,23),(6,26),(2,28)]
                  if not i else [(rng.randint(32,115),rng.randint(16,39)) for _ in range(rng.randrange(1,5))]
                  + [(rng.randrange(30),rng.randint(16,49)) for _ in range(rng.choice([0,1,1,1,2,2,3,4]))])
        for d,amount in sorted(orders,reverse=True):
            when = date(d)+f" {rng.randint(10,19) if d else 0:02}:{rng.randrange(60) if d else 0:02}:00"
            c.execute("INSERT INTO orders VALUES(NULL,?,?,?,?,0,?,NULL)",(uid,when,amount*100,amount*100,amount))
        c.execute("UPDATE users SET points=? WHERE id=?",(sum(a for _,a in orders),uid))
        c.execute("INSERT INTO coupons VALUES(NULL,?,'常客回馈券',500,2000,?,NULL,'seed')",(uid,date(-14)))
        issue(c,one(c,"SELECT * FROM users WHERE id=?",uid))

class Reject(Exception):
    def __init__(self, message, status=400):
        self.status = status
        super().__init__(message)

def require(ok, msg, status=400):
    if not ok:
        raise Reject(msg, status)

def returning(c,p,handler):
    from http.cookies import SimpleCookie,CookieError
    jar=SimpleCookie()
    try:
        jar.load(handler.headers.get('Cookie',''))
    except CookieError:
        pass
    key=jar.get("saig21_device")
    previous=one(c,"SELECT uid FROM devices WHERE key=? AND expires>?",key.value,stamp()) if key else None
    if p.get("kind")=="resume" and previous:
        token=secrets.token_urlsafe(32)
        c.execute("INSERT INTO auth VALUES(?,?,'customer',?)",(token,previous["uid"],stamp(720)))
        return {"token":token}
    if p.get("kind")=="resume":
        p={"kind":"guest"}
    result=login(c,p)
    if p.get("kind")!="owner":
        who=one(c,"SELECT uid FROM auth WHERE token=?",result["token"])
        handler.device=secrets.token_urlsafe(32)
        c.execute("DELETE FROM devices WHERE expires<=?",(stamp(),))
        c.execute("INSERT INTO devices VALUES(?,?,?)",(handler.device,who["uid"],stamp(30*24*60)))
    return result

# Extra code for the shared demo instance only.
from threading import Lock
from time import monotonic
from collections import defaultdict

_lock=Lock()
_windows=defaultdict(int)
def throttle(handler,p):
    ip=handler.headers.get("X-Real-IP","local")
    group="api"
    if handler.path=="/api/login":
        group="visit"
    elif handler.path=="/api/code":
        group="code"
    minute=int(monotonic()//60)
    with _lock:
        for key in list(_windows):
            if key[0]!=minute:
                del _windows[key]
        key=(minute,ip,group)
        _windows[key]+=1
        require(_windows[key]<={"api":360,"visit":80,"code":45}[group],
                "操作频繁，请稍后再试",429)

def sample(c):
    # Every visitor explicitly choosing an example gets an independent ledger.
    uid=c.execute("INSERT INTO users VALUES(NULL,'小满',?,?,28,'',NULL)",
                  (date(8),date()[5:8]+"18")).lastrowid
    c.execute("UPDATE users SET name=? WHERE id=?",("小满"+str(uid-MAIN-127),uid))
    c.execute("INSERT INTO orders VALUES(NULL,?,?,2800,2800,0,28,NULL)",(uid,date(8)+" 12:18:00"))
    c.execute("INSERT INTO coupons VALUES(NULL,?,'入会见面券',500,2000,?,NULL,'welcome')",(uid,date(-21)))
    issue(c,one(c,"SELECT * FROM users WHERE id=?",uid))
    return uid


def login(c,p):
    kind = p.get("kind")
    require(kind in ["regular","guest","owner"],"请选择身份")
    role,uid = "customer", MAIN
    if kind == "owner":
        role,uid = "owner",None
    elif kind == "regular":
        uid=sample(c)
    elif kind == "guest":
        uid = c.execute("INSERT INTO users VALUES(NULL,'新顾客',NULL,NULL,0,'',NULL)").lastrowid
        c.execute("UPDATE users SET name=? WHERE id=?",("阿禾"+str(uid-MAIN-127),uid))
    c.execute("DELETE FROM auth WHERE expires<=?",(stamp(),))
    c.execute("DELETE FROM codes WHERE expires<=?",(stamp(),))
    token = secrets.token_urlsafe(32)
    c.execute("INSERT INTO auth VALUES(?,?,?,?)",(token,uid,role,stamp(90 if role=="owner" else 720)))
    return {"token":token}

MENU = {"鱼籽炸酱面":2200,"招牌牛肉面":2600,"鲜拌黄瓜":600,"卤蛋":300,"冰豆浆":400}
RATINGS = ("满意","一般","不满意")
TAGS = ("味道好","出餐快","份量足","等餐太久","口味偏咸","份量偏少","订单有误","其他")
FIXES = ("已重做餐品","已补齐餐品","已向顾客解释","已调整备餐","已核实退款")

def order_lines(p):
    items=p.get("items",{})
    require(isinstance(items,dict) and all(k in MENU and type(v) is int and 1<=v<=30 for k,v in items.items()),"餐品或份数有误")
    gross=p.get("gross")
    require(type(gross) is int and 1<=gross<=1000000,"请核对原价")
    if items:
        require(gross==sum(MENU[k]*v for k,v in items.items()),"餐品和金额不一致，请重新点单")
    return "、".join(f"{k} × {v}" for k,v in items.items()) or "手输金额"

def outstanding(c,uid):
    return one(c,"""SELECT b.ref,b.items,b.gross,b.state,b.expires,b.code,k.mode
        FROM bills b JOIN kitchen k ON k.ref=b.ref JOIN codes t ON b.code=t.code WHERE b.uid=? AND b.state='待付款' AND t.expires>?""",uid,stamp())

def feedback_pending(c,uid):
    return one(c,"SELECT id FROM receipts WHERE uid=? AND rating IN ('不满意','一般') AND resolution IS NULL LIMIT 1",uid)

def customer(c,u):
    uid=u["id"]
    issue(c,u)
    pending=outstanding(c,uid)
    if pending:
        try:
            pending.update(checkout(c,pending["code"],pending["gross"],False))
        except Reject:
            c.execute("UPDATE bills SET state='优惠失效' WHERE ref=?",(pending["ref"],))
            pending=None
    return dict(user=u,role="customer",today=date(),pending=pending,
        coupons=rows(c,"SELECT * FROM coupons WHERE uid=? ORDER BY discount DESC",uid),
        orders=rows(c,"SELECT * FROM receipts WHERE uid=? ORDER BY created DESC,id DESC",uid),
        messages=rows(c,"SELECT i.*,s.seen FROM inbox i LEFT JOIN opened s ON s.mid=i.id WHERE i.uid=? ORDER BY i.id DESC",uid),
        consent=rows(c,"SELECT * FROM consent WHERE uid=? ORDER BY id DESC LIMIT 10",uid),
        code=one(c,"SELECT * FROM codes WHERE uid=? AND expires>?",uid,stamp()))

def upcoming_coupons(c,uid=None):
    # Only mention unused coupons that the member can actually redeem.
    soon={}
    for coupon in rows(c,"""SELECT id,uid,title,expires,minimum,discount FROM coupons
            WHERE used IS NULL AND expires BETWEEN ? AND ? AND (? IS NULL OR uid=?)
            ORDER BY expires,discount DESC,id""",date(),date(-14),uid,uid):
        soon.setdefault(coupon["uid"],coupon)
    return soon

def reminder_text(name,coupon):
    offer=""
    if coupon:
        offer=(f"您的{coupon['title']}满{coupon['minimum']/100:g}减{coupon['discount']/100:g}元，"
               f"{coupon['expires'][5:].replace('-', '月')}日到期。")
    return f"{name}，{offer}{TEXT}"

def reminder_report(c,start):
    # Assign each paid order to its latest preceding reminder, with a 168-hour cutoff.
    history=rows(c,"""SELECT i.id,i.uid,i.channel,i.sent,u.name,s.seen,
            COUNT(x.id) AS orders,COALESCE(SUM(x.paid),0) AS paid
        FROM inbox i JOIN users u ON u.id=i.uid LEFT JOIN opened s ON s.mid=i.id
        LEFT JOIN receipts x ON x.uid=i.uid AND x.refunded IS NULL
            AND x.created BETWEEN i.sent AND datetime(i.sent,'+7 days')
            AND NOT EXISTS (SELECT 1 FROM inbox j WHERE j.uid=i.uid
                            AND j.sent>i.sent AND j.sent<=x.created)
        WHERE i.sent>=? AND i.sent<? GROUP BY i.id ORDER BY i.sent DESC,i.id DESC""",start,date(-1))
    for m in history:
        m["returned"]=int(m["orders"]>0)
    stats=dict(sent=len({m["uid"] for m in history}),
               read=len({m["uid"] for m in history if m["seen"]}),
               returned=len({m["uid"] for m in history if m["returned"]}),
               paid=sum(m["paid"] for m in history),messages=len(history))
    return stats,history[:30]

def trend(c,days):
    # Seven rolling windows ending on consecutive local dates, with one row per member/day.
    visits=rows(c,"""SELECT DISTINCT o.uid,substr(o.created,1,10) AS day
        FROM receipts o JOIN users u ON u.id=o.uid WHERE u.joined IS NOT NULL
        AND o.refunded IS NULL AND o.created>=? AND o.created<?""",date(days+5),date(-1))
    series=[]
    for offset in range(6,-1,-1):
        start,end=date(days+offset-1),date(offset)
        counts={}
        for v in visits:
            if start<=v["day"]<=end:
                counts[v["uid"]]=counts.get(v["uid"],0)+1
        series.append(dict(end=end,buyers=len(counts),repeat=sum(n>=2 for n in counts.values())))
    return series

def dashboard(c,days):
    require(type(days) is int and days in (7,30,90),"统计区间无效")
    start=date(days-1)
    people=rows(c,"""SELECT u.id,u.name,u.channel,u.changed,
        COUNT(DISTINCT substr(o.created,1,10)) visits,COUNT(o.id) purchases,
        COALESCE(SUM(o.paid),0) paid,MAX(o.created) last,
        (SELECT MAX(oo.created) FROM receipts oo WHERE oo.uid=u.id AND oo.refunded IS NULL) last_all,
        (SELECT COUNT(DISTINCT substr(oo.created,1,10)) FROM receipts oo
            WHERE oo.uid=u.id AND oo.refunded IS NULL AND oo.created>=?) visits30,
        EXISTS(SELECT 1 FROM receipts oo WHERE oo.uid=u.id AND oo.mode IS NOT NULL
            AND oo.picked IS NULL AND oo.refunded IS NULL) waiting,
        (SELECT max(id) FROM consent a WHERE a.uid=u.id) consent_id,
        EXISTS(SELECT 1 FROM inbox i WHERE i.uid=u.id AND i.day=?) sent,
        EXISTS(SELECT 1 FROM orders l JOIN reviews r ON r.oid=l.id WHERE l.uid=u.id
               AND r.rating IN ('不满意','一般') AND r.resolution IS NULL) problem
        FROM users u LEFT JOIN receipts o ON u.id=o.uid AND o.created>=? AND o.created<? AND o.refunded IS NULL
        WHERE u.joined IS NOT NULL GROUP BY u.id ORDER BY last DESC,u.id""",date(29),date(),start,date(-1))
    buyers=sum(x["visits"]>0 for x in people)
    repeat=sum(x["visits"]>=2 for x in people)
    coupons=upcoming_coupons(c)
    for u in people:
        u["gap"]=(now().date()-dt.date.fromisoformat(u["last_all"][:10])).days if u["last_all"] else None
        u["blocked"]=("待处理反馈" if u["problem"] else "正在等餐" if u["waiting"] else "今天已提醒" if u["sent"] else "今天已到店" if u["gap"]==0 else "")
        u["suggested"]=not u["blocked"] and u["gap"] is not None and u["gap"]>=7 and bool(u["channel"])
        if u["channel"] and not u["blocked"]:
            u["offer"]=coupons.get(u["id"])
            u["preview"]=reminder_text(u["name"],u["offer"])
    recent=rows(c,"""SELECT o.*,COALESCE(u.name,'散客') name FROM receipts o LEFT JOIN users u ON u.id=o.uid
          WHERE o.created>=? ORDER BY o.created DESC,o.id DESC LIMIT 80""",start)
    outreach,history=reminder_report(c,start)
    reviews=rows(c,"""SELECT x.*,u.name,r.created reviewed FROM receipts x JOIN users u ON u.id=x.uid
        JOIN reviews r ON r.oid=x.id ORDER BY (r.rating!='满意' AND r.resolution IS NULL) DESC, r.created DESC LIMIT 80""")
    totals=one(c,"""SELECT COUNT(*) n,COALESCE(SUM(paid),0) gross_paid,
        COALESCE(SUM(CASE WHEN refunded IS NOT NULL THEN paid ELSE 0 END),0) refunds,
        COUNT(CASE WHEN uid IS NULL AND refunded IS NULL THEN 1 END) walkins,
        COUNT(refunded) cancelled FROM receipts WHERE created>=? AND created<?""",start,date(-1))
    kitchen=rows(c,"""SELECT o.*,COALESCE(u.name,'散客') name FROM receipts o LEFT JOIN users u ON o.uid=u.id
        WHERE o.mode IS NOT NULL AND o.picked IS NULL AND o.refunded IS NULL ORDER BY o.created,o.id""")
    return dict(role="owner",kitchen=kitchen,people=people,start=start,today=date(),buyers=buyers,repeat=repeat,
        repeat_orders=sum(x["purchases"]>=2 for x in people),totals=totals,reviews=reviews,
        rate=f"{repeat*100/buyers:.1f}" if buyers else None,
        recent=recent,history=history,outreach=outreach,trend=trend(c,days),menu=MENU)

def checkout(c,code,gross,commit):
    require(type(gross) is int and 1<=gross<=1000000,"金额须为 0.01 至 10000 元")
    require(isinstance(code,str) and re.fullmatch("[0-9]{6}",code),"请输入六位会员码")
    t=one(c,"SELECT * FROM codes WHERE code=? AND expires>?",code,stamp())
    require(t,"会员码无效、已使用或已过期",409)
    u=one(c,"SELECT * FROM users WHERE id=?",t["uid"])
    ticket=None
    off=0
    if t["coupon"]:
        ticket=one(c,"SELECT * FROM coupons WHERE uid=? AND id=? AND used IS NULL AND expires>=?",u["id"],t["coupon"],date())
        require(ticket,"券已使用或过期",409)
        require(gross>=ticket["minimum"],f'该券满 {ticket["minimum"]//100} 元可用')
        off=ticket["discount"]
    spent=t["points"]
    require(spent<=u["points"],"积分不足")
    paid=gross-off-spent*10
    require(paid>0,"抵扣后实付须大于 0 元，请调整抵扣")
    earned=paid//100
    result=dict(name=u["name"],uid=u["id"],paid=paid,gross=gross,discount=off,spent=spent,earned=earned,
                balance=u["points"]-spent+earned,ticket=ticket["title"] if ticket else None)
    if commit:
        c.execute("DELETE FROM codes WHERE code=?",(code,))
        if ticket:
            c.execute("UPDATE coupons SET used=? WHERE id=?",(stamp(),ticket["id"]))
        c.execute("UPDATE users SET points=? WHERE id=?",(result["balance"],u["id"]))
        result["order"]=c.execute("INSERT INTO orders VALUES(NULL,?,?,?,?,?,?,?)",
            (u["id"],stamp(),gross,paid,spent,earned,result["ticket"])).lastrowid
    return result

def take_order(c,p,action):
    items=order_lines(p)
    code=p.get("code")
    walkin=not code and p.get("walkin") is True
    gross=p["gross"]
    if walkin:
        require(action in ("preview","pay"),"散客请走现金模拟收银")
        r=dict(name="散客",uid=None,paid=gross,gross=gross,discount=0,spent=0,earned=0,balance=0,ticket=None)
    else:
        r=checkout(c,code,gross,False)
    r["items"]=items
    if action=="preview":
        return r
    ref=p.get("ref") or secrets.token_hex(16)
    require(isinstance(ref,str) and re.fullmatch("[a-f0-9]{32}",ref),"请重新核对")
    require(not one(c,"SELECT 1 FROM bills WHERE ref=?",ref),"已受理，请查收银记录",409)
    entry={} if walkin else one(c,"SELECT * FROM codes WHERE code=?",code)
    if not walkin:
        require(not outstanding(c,r["uid"]),"正在等待顾客确认，请先撤回原账单",409)
    method="手机模拟" if action=="request" else "现金模拟"
    c.execute("""INSERT INTO bills(ref,code,uid,placed,expires,state,gross,items,coupon,method)
                 VALUES(?,?,?,?,?,'待付款',?,?,?,?)""",
                 (ref,code or None,r["uid"],stamp(),entry.get("expires",stamp(5)),gross,items,entry.get("coupon"),method))
    mode=p.get("mode","堂食")
    require(mode in ("堂食","打包"),"请核对用餐方式")
    c.execute("INSERT INTO kitchen VALUES(?,?,NULL,NULL)",(ref,mode))
    if action=="request":
        return {"ref":ref}
    if walkin:
        r["order"]=c.execute("INSERT INTO orders VALUES(NULL,NULL,?,?,?,0,0,NULL)",(stamp(),gross,gross)).lastrowid
    else:
        r.update(checkout(c,code,gross,True))
    c.execute("UPDATE bills SET order_id=?,state='已付款' WHERE ref=?",(r["order"],ref))
    return r

def bill_status(c,p,action,uid=None):
    ref=p.get("ref")
    b=one(c,"SELECT * FROM bills WHERE ref=?",ref)
    require(b and (uid is None or b["uid"]==uid),"未找到本人的账单",403)
    if b["state"]=="待付款" and not one(c,"SELECT 1 FROM codes WHERE code=? AND expires>?",b["code"],stamp()):
        c.execute("UPDATE bills SET state='已失效' WHERE ref=?",(ref,))
        b["state"]="已失效"
    if action=="status":
        result=one(c,"SELECT * FROM receipts WHERE id=?",b["order_id"])
        return dict(state=b["state"],order=result,items=b["items"])
    require(b["state"]=="待付款","账单已处理或已失效，请核对记录",409)
    if action=="approve":
        r=checkout(c,b["code"],b["gross"],True)
        c.execute("UPDATE bills SET order_id=?,state='已付款' WHERE ref=?",(r["order"],ref))
        r["items"]=b["items"]
        return r
    state={"decline":"顾客拒付","failed":"余额不足","withdraw":"老板撤回"}[action]
    c.execute("UPDATE bills SET state=? WHERE ref=?",(state,ref))
    if action=="decline":
        c.execute("DELETE FROM codes WHERE code=?",(b["code"],))
    return {"state":state}

def refund(c,p):
    o=one(c,"SELECT * FROM receipts WHERE id=?",p.get("id"))
    require(o and o["bill"] and not o["refunded"],"该笔已退或不支持原路退回",409)
    reason=p.get("reason")
    require(reason in ("收错金额","重复收款","餐品问题","顾客取消"),"请选择原因")
    if o["uid"]:
        uid=o["uid"]
        require(not one(c,"SELECT id FROM receipts WHERE uid=? AND id>? AND refunded IS NULL",uid,o["id"]),
                "该会员有后续消费，请先核对后续订单",409)
        require(not outstanding(c,uid),"顾客还有待付款账单，请先撤回",409)
        c.execute("UPDATE users SET points=points-?+? WHERE id=?",(o["earned"],o["spent"],uid))
        c.execute("UPDATE coupons SET used=NULL WHERE id=(SELECT coupon FROM bills WHERE order_id=?) AND uid=?",(o["id"],uid))
        c.execute("DELETE FROM codes WHERE uid=?",(uid,))
    c.execute("UPDATE bills SET refunded=?,reason=?,state='已退款' WHERE order_id=?",(stamp(),reason,o["id"]))
    return {"amount":o["paid"]}

def review(c,p,uid):
    o=one(c,"SELECT * FROM receipts WHERE id=? AND uid=?",p.get("id"),uid)
    require(o and o["bill"] and not o["refunded"] and not o["rating"],"仅本人未评价的有效订单可反馈")
    require(o["picked"],"取餐后才能评价",409)
    require(p.get("rating") in RATINGS and p.get("tag") in TAGS,"请选择用餐感受")
    c.execute("INSERT INTO reviews VALUES(?,?,?,?,NULL,NULL)",(o["id"],p["rating"],p["tag"],stamp()))
    return {"ok":True}

def send(c,p):
    channel=p.get("channel")
    dest=one(c,"SELECT * FROM users WHERE id=? AND joined IS NOT NULL",p.get("uid"))
    if dest and not dest["channel"] and dest["changed"]:
        raise Reject("顾客已退订，已拦截本次发送",403)
    require(dest and channel in CHANNELS and dest["channel"]==channel,"未授权或渠道已变更，已拦截",403)
    uid=dest["id"]
    event=one(c,"SELECT id,channel FROM consent WHERE uid=? ORDER BY id DESC LIMIT 1",uid)
    require(event and event["channel"]==channel and type(p.get("consent_id")) is int
            and event["id"]==p["consent_id"],"授权已变更或缺失，已拦截，请刷新",403)
    require(not one(c,"SELECT 1 FROM receipts WHERE uid=? AND mode IS NOT NULL AND picked IS NULL AND refunded IS NULL",uid),"顾客正在等餐，暂停提醒",409)
    require(not feedback_pending(c,uid),"有待处理的反馈，暂停提醒",409)
    require(not one(c,"SELECT 1 FROM receipts WHERE uid=? AND created>=? AND refunded IS NULL",uid,date()),"今天已到店，暂停提醒",409)
    require(not one(c,"SELECT id FROM inbox WHERE uid=? AND day=?",uid,date()),"今天已经提醒过了",409)
    body=reminder_text(dest["name"],upcoming_coupons(c,uid).get(uid))
    require(p.get("preview")==body,"可用优惠已变化，请刷新后重新确认",409)
    c.execute("INSERT INTO inbox VALUES(NULL,?,?,?,?,?)",(uid,channel,stamp(),body,date()))
    return {"ok":True}

def api(c,action,p,token):
    if action=="login":
        return login(c,p)
    s=one(c,"SELECT * FROM auth WHERE token=? AND expires>?",token,stamp())
    require(s,"演示会话已过期，请刷新",401)
    if action=="logout":
        c.execute("DELETE FROM auth WHERE token=?",(token,))
        return {}
    if s["role"]=="owner":
        if action=="state":
            return dashboard(c,p.get("days",30))
        if action in ("preview","pay","request"):
            return take_order(c,p,action)
        if action in ("status","withdraw"):
            return bill_status(c,p,action)
        if action=="refund":
            return refund(c,p)
        if action=="send":
            return send(c,p)
        if action in ("ready","picked"):
            o=one(c,"SELECT * FROM receipts WHERE id=?",p.get("id"))
            require(o and o["mode"] and not o["refunded"] and not o["picked"],"已取餐、已退单或无效订单",409)
            if action=="ready":
                require(not o["ready"],"已叫号",409)
                c.execute("UPDATE kitchen SET ready=? WHERE ref=?",(stamp(),o["bill"]))
            else:
                require(o["ready"],"请先出餐叫号",409)
                c.execute("UPDATE kitchen SET picked=? WHERE ref=?",(stamp(),o["bill"]))
            return {"ok":True}
        if action=="resolve":
            fix=p.get("fix")
            require(fix in FIXES,"请选择实际处理方式")
            if fix=="已核实退款":
                require(one(c,"SELECT 1 FROM bills WHERE order_id=? AND refunded IS NOT NULL",p.get("id")),"未找到退款记录")
            require(c.execute("UPDATE reviews SET resolution=?,resolved=? WHERE oid=? AND resolution IS NULL AND rating!='满意'",(fix,stamp(),p.get("id"))).rowcount,"已处理或无反馈",409)
            return {"ok":True}
        raise Reject("老板不能代顾客操作",403)
    uid=s["uid"]
    u=one(c,"SELECT * FROM users WHERE id=?",uid)
    if action=="state":
        return customer(c,u)
    if action in ("approve","decline","failed"):
        return bill_status(c,p,action,uid)
    if action=="activity":
        return dict(active=rows(c,"SELECT id,ready FROM receipts WHERE uid=? AND mode IS NOT NULL AND picked IS NULL AND refunded IS NULL",uid),
                    unread=one(c,"SELECT COUNT(*) n FROM inbox i LEFT JOIN opened a ON a.mid=i.id WHERE i.uid=? AND a.seen IS NULL",uid)["n"])
    if action=="review":
        return review(c,p,uid)
    if action=="read":
        c.execute("INSERT OR IGNORE INTO opened SELECT id,? FROM inbox WHERE uid=? AND id=?",(stamp(),uid,p.get("id")))
        return {"ok":True}
    require(action in ["join","birth","subscribe","code","cancel"],"需要老板权限",403)
    if action=="join":
        if not u["joined"]:
            c.execute("UPDATE users SET joined=? WHERE id=?",(date(),uid))
            c.execute("INSERT INTO coupons VALUES(NULL,?,'入会见面券',500,2000,?,NULL,'welcome')",(uid,date(-29)))
        return {"ok":True}
    require(u["joined"],"请先自愿入会",403)
    if action=="birth":
        b=p.get("birth")
        require(not u["birth"],"生日已经登记")
        try:
            assert_date=dt.date.fromisoformat("2000-"+str(b))
            require(assert_date.isoformat()[5:]==b,"请输入正确的生日")
        except ValueError:
            raise Reject("请输入正确的生日")
        c.execute("UPDATE users SET birth=? WHERE id=?",(b,uid))
        issue(c,one(c,"SELECT * FROM users WHERE id=?",uid))
    if action=="subscribe":
        ch=p.get("channel")
        require(ch in (*CHANNELS,""),"渠道无效")
        if ch!=u["channel"]:
            c.execute("UPDATE users SET channel=?,changed=? WHERE id=?",(ch,stamp(),uid))
            c.execute("INSERT INTO consent VALUES(NULL,?,?,?)",(uid,stamp(),ch))
    if action in ["code","cancel"]:
        c.execute("UPDATE bills SET state='顾客作废' WHERE uid=? AND state='待付款'",(uid,))
        c.execute("DELETE FROM codes WHERE uid=?",(uid,))
        if action=="code":
            coupon=p.get("coupon")
            points=p.get("points")
            require(type(points) is int and 0<=points<=min(50,u["points"]) and points%10==0,"抵扣积分无效")
            if coupon is not None:
                require(type(coupon) is int and one(c,"SELECT id FROM coupons WHERE id=? AND uid=? AND used IS NULL AND expires>=?",coupon,uid,date()),"券不可用")
            for _ in range(32):
                code=str(100000+secrets.randbelow(900000))
                if c.execute("INSERT OR IGNORE INTO issued VALUES(?)",(code,)).rowcount:
                    break
            else:
                raise Reject("会员码暂时不可用",503)
            c.execute("INSERT INTO codes VALUES(?,?,?,?,?)",(code,uid,coupon,points,stamp(5)))
    return {"ok":True}

class Handler(BaseHTTPRequestHandler):
    timeout=12
    def log_message(self,*args):
        pass

    def reply(self,status,body,mime="application/json"):
        if not isinstance(body,bytes):
            body=json.dumps(body,ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type",mime if mime=="image/png" else mime+"; charset=utf-8")
        self.send_header("Cache-Control","no-store")
        self.send_header("Content-Length",str(len(body)))
        self.send_header("Content-Security-Policy","default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; style-src 'self' 'unsafe-inline'")
        if getattr(self,"device",None) and status==200:
            self.send_header("Set-Cookie",f"saig21_device={self.device}; Path=/; Max-Age=2592000; HttpOnly; SameSite=Strict")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        name=self.path.split("?",1)[0][1:] or 'index.html'
        mimes={'index.html':'text/html','style.css':'text/css','customer.js':'text/javascript','main.js':'text/javascript','shop.js':'text/javascript','noodles.svg':'image/svg+xml','logo.svg':'image/svg+xml'}
        mimes.update({'scan.html':'text/html','guest-qr.png':'image/png','owner-qr.png':'image/png'})
        if name not in mimes:
            return self.reply(404,{})
        self.reply(200,(BASE/'static'/name).read_bytes(),mimes[name])

    def do_POST(self):
        c=connect()
        try:
            with c:
                require(self.headers.get("Host")=="127.0.0.1:"+str(self.server.server_port),"域名无效",403)
                require(self.headers.get("Origin")=="http://127.0.0.1:"+str(self.server.server_port),"来源无效",403)
                require(self.headers.get_content_type()=="application/json" and self.path.startswith("/api/"),"请求无效")
                n=int(self.headers.get("Content-Length",0))
                require(0<n<4096,"请求大小错误")
                p=json.loads(self.rfile.read(n))
                require(type(p) is dict,"请求无效")
                throttle(self,p)
                c.execute('BEGIN IMMEDIATE')
                data=returning(c,p,self) if self.path=="/api/login" else api(c,self.path[5:],p,self.headers.get("Authorization",""))
            self.reply(200,data)
        except Reject as e:
            self.reply(e.status,{"error":str(e)})
        except (TypeError,ValueError,sqlite3.ProgrammingError,OverflowError,RecursionError):
            self.reply(400,{"error":"参数错误"})
        finally:
            c.close()

class ShopServer(ThreadingHTTPServer):
    # Windows 下多份演示程序不能共享同一个监听端口。
    allow_reuse_address = os.name != 'nt'
    allow_reuse_port = False

def serve(port):
    init()
    return ShopServer(("127.0.0.1",port),Handler)

if __name__=="__main__":
    port=int(os.getenv("SHOP_PORT","18321"))
    import sys
    import webbrowser
    url=f"http://127.0.0.1:{port}/"
    try:
        server=serve(port)
    except OSError:
        if "--open" not in sys.argv:
            raise
        from urllib.request import urlopen
        with urlopen(url+'logo.svg',timeout=2) as response:
            if response.read(8192)!=(BASE/'static'/'logo.svg').read_bytes():
                raise
        webbrowser.open(url); webbrowser.open(url+"?owner")
        sys.exit(0)
    print(url,flush=True)
    if "--open" in sys.argv:
        webbrowser.open(url); webbrowser.open(url+"?owner")
    server.serve_forever()
