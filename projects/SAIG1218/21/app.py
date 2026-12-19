"""陶仙居 #21 · 本机演示。只使用标准库，SQLite 的写入串行化。"""
import datetime as dt
import hmac
import json
import os
from pathlib import Path
import random
import re
import secrets
import sqlite3
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

BASE = Path(__file__).resolve().parent
DB = str(BASE / "shop.sqlite3")
PIN = "210021"
ZONE = dt.timezone(dt.timedelta(hours=8))
CHANNELS = ("站内信", "模拟短信")
TEXT = "好久不见！陶仙居今天也有现拌的鱼籽炸酱面，有空来坐坐吧。可在「到店提醒」一键退订。"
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
    CREATE TABLE IF NOT EXISTS codes(code TEXT PRIMARY KEY, uid INTEGER REFERENCES users,
        coupon INTEGER, points INTEGER, expires TEXT);
    CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY,uid INTEGER REFERENCES users,
        created TEXT, gross INTEGER, paid INTEGER, spent INTEGER, earned INTEGER, ticket TEXT);
    CREATE TABLE IF NOT EXISTS inbox(id INTEGER PRIMARY KEY,uid INTEGER REFERENCES users,
        channel TEXT, sent TEXT, body TEXT, day TEXT, UNIQUE(uid,day));
    CREATE TABLE IF NOT EXISTS consent(id INTEGER PRIMARY KEY,uid INTEGER REFERENCES users,
        changed TEXT, channel TEXT);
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

def login(c,p):
    kind = p.get("kind")
    require(kind in ["regular","guest","owner"],"请选择身份")
    role,uid = "customer", MAIN
    if kind == "owner":
        require(hmac.compare_digest(str(p.get("pin","")).encode(),PIN.encode()),"老板口令错误",403)
        role,uid = "owner",None
    elif kind == "guest":
        previous = one(c, "SELECT id FROM users WHERE id>? AND name LIKE '阿禾%' ORDER BY id DESC LIMIT 1",MAIN+127)
        uid = previous['id'] if previous else c.execute("INSERT INTO users VALUES(NULL,'新顾客',NULL,NULL,0,'',NULL)").lastrowid
        c.execute("UPDATE users SET name=? WHERE id=?",("阿禾"+str(uid-MAIN-127),uid))
    token = secrets.token_urlsafe(32)
    c.execute("INSERT INTO auth VALUES(?,?,?,?)",(token,uid,role,stamp(720)))
    return {"token":token}

def customer(c,u):
    uid = u["id"]
    issue(c,u)
    return dict(user=u,role="customer",today=date(),
        coupons=rows(c,"SELECT * FROM coupons WHERE uid=? ORDER BY discount DESC",uid),
        orders=rows(c,"SELECT * FROM orders WHERE uid=? ORDER BY created DESC,id DESC",uid),
        messages=rows(c,"SELECT * FROM inbox WHERE uid=? ORDER BY id DESC",uid),
        consent=rows(c,"SELECT * FROM consent WHERE uid=? ORDER BY id DESC LIMIT 10",uid),
        code=one(c,"SELECT * FROM codes WHERE uid=? AND expires>?",uid,stamp()))

def dashboard(c,days):
    require(days in (7,30,90),"统计区间无效")
    start = date(days-1)
    people = rows(c,"""SELECT u.id,u.name,u.channel,u.changed,COUNT(o.id) AS visits,
        COALESCE(SUM(o.paid),0) AS paid,MAX(o.created) AS last,
        EXISTS(SELECT 1 FROM inbox i WHERE i.uid=u.id AND i.day=?) AS sent
        FROM users u LEFT JOIN orders o ON u.id=o.uid AND o.created>=? AND o.created<?
        WHERE u.joined IS NOT NULL GROUP BY u.id ORDER BY last DESC,u.id""",date(),start,date(-1))
    buyers = sum(x["visits"]>0 for x in people)
    repeat = sum(x["visits"]>=2 for x in people)
    return dict(role="owner",people=people,start=start,today=date(),buyers=buyers,repeat=repeat,
        rate=f"{repeat*100/buyers:.1f}" if buyers else None,
        recent=rows(c,"SELECT o.*,u.name FROM orders o JOIN users u ON u.id=o.uid WHERE o.created>=? ORDER BY o.created DESC,o.id DESC LIMIT 80",start),
        history=rows(c,"SELECT i.*,u.name FROM inbox i JOIN users u ON u.id=i.uid ORDER BY i.id DESC LIMIT 30"),
        template=TEXT)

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

def api(c,action,p,token):
    if action=="login":
        return login(c,p)
    s=one(c,"SELECT * FROM auth WHERE token=? AND expires>?",token,stamp())
    require(s,"登录已失效，请刷新",401)
    if action=="logout":
        c.execute("DELETE FROM auth WHERE token=?",(token,))
        return {}
    if s["role"]=="owner":
        if action=="state":
            return dashboard(c,p.get("days",30))
        if action in ("preview","pay"):
            return checkout(c,p.get("code"),p.get("gross"),action=="pay")
        if action=="send":
            channel=p.get("channel")
            dest=one(c,"SELECT * FROM users WHERE id=? AND joined IS NOT NULL",p.get("uid"))
            require(dest and channel in CHANNELS and dest["channel"]==channel,"未授权或渠道已变更，已拦截",403)
            require(not one(c,"SELECT id FROM inbox WHERE uid=? AND day=?",dest["id"],date()),"今天已经提醒过了",409)
            c.execute("INSERT INTO inbox VALUES(NULL,?,?,?,?,?)",(dest["id"],channel,stamp(),TEXT,date()))
            return {"ok":True}
        raise Reject("老板不能代顾客操作",403)
    uid=s["uid"]
    u=one(c,"SELECT * FROM users WHERE id=?",uid)
    if action=="state":
        return customer(c,u)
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
        c.execute("DELETE FROM codes WHERE uid=?",(uid,))
        if action=="code":
            coupon=p.get("coupon")
            points=p.get("points")
            require(type(points) is int and 0<=points<=min(50,u["points"]) and points%10==0,"抵扣积分无效")
            if coupon is not None:
                require(type(coupon) is int and one(c,"SELECT id FROM coupons WHERE id=? AND uid=? AND used IS NULL AND expires>=?",coupon,uid,date()),"券不可用")
            while True:
                code=str(100000+secrets.randbelow(900000))
                if not one(c,"SELECT code FROM codes WHERE code=?",code):
                    break
            c.execute("INSERT INTO codes VALUES(?,?,?,?,?)",(code,uid,coupon,points,stamp(5)))
    return {"ok":True}

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):
        pass

    def reply(self,status,body,mime="application/json"):
        if not isinstance(body,bytes):
            body=json.dumps(body,ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type",mime+"; charset=utf-8")
        self.send_header("Cache-Control","no-store")
        self.send_header("Content-Length",str(len(body)))
        self.send_header("Content-Security-Policy","default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; style-src 'self' 'unsafe-inline'")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        name=urlparse(self.path).path[1:] or 'index.html'
        mimes={'index.html':'text/html','style.css':'text/css','customer.js':'text/javascript','main.js':'text/javascript','noodles.svg':'image/svg+xml','logo.svg':'image/svg+xml'}
        if name not in mimes:
            return self.reply(404,{})
        self.reply(200,(BASE/'static'/name).read_bytes(),mimes[name])

    def do_POST(self):
        c=connect()
        try:
            with c:
                require(self.headers.get("Host") in [f"127.0.0.1:{self.server.server_port}",f"localhost:{self.server.server_port}"],"仅限本机",403)
                require(self.headers.get("Origin", "http://"+self.headers["Host"])=="http://"+self.headers["Host"],"来源无效",403)
                require(self.headers.get_content_type()=="application/json" and self.path.startswith("/api/"),"请求无效")
                n=int(self.headers.get("Content-Length",0))
                require(0<n<4096,"请求大小错误")
                p=json.loads(self.rfile.read(n))
                require(type(p) is dict,"请求无效")
                c.execute('BEGIN IMMEDIATE')
                data=api(c,self.path[5:],p,self.headers.get("Authorization",""))
            self.reply(200,data)
        except Reject as e:
            self.reply(e.status,{"error":str(e)})
        except (TypeError,ValueError,sqlite3.ProgrammingError,OverflowError):
            self.reply(400,{"error":"参数错误"})
        finally:
            c.close()

def serve(port):
    init()
    return ThreadingHTTPServer(("127.0.0.1",port),Handler)

if __name__=="__main__":
    port=0
    server=serve(port)
    port=server.server_port    
    print(f"http://127.0.0.1:{port}",flush=True)
    if "--open" in __import__("sys").argv:
        import webbrowser
        webbrowser.open(f"http://127.0.0.1:{port}")
    server.serve_forever()
