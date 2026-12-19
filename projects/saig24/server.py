"""SAIG24. A random host credential controls one event. QR contains only its public ID."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from datetime import datetime,timezone,timedelta
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from decimal import Decimal
import hashlib,io,json,os,re,secrets,sqlite3,threading,time,unicodedata
import qrcode
import models

HOME='https://projects.wuduoyi.cn/saig24/'
ROOT=Path(os.getenv("STATE_DIRECTORY","."))
DB=ROOT/'events.sqlite'
ZONE=timezone(timedelta(hours=8))
POOL=ThreadPoolExecutor(max_workers=3)
SLOTS=threading.BoundedSemaphore(4)
DAY=86400

class Problem(Exception):
    def __init__(self,msg,code=400):
        self.msg,self.code=msg,code

def connect():
    c=sqlite3.connect(DB,timeout=6)
    c.row_factory=sqlite3.Row
    c.execute("pragma foreign_keys=on")
    c.execute("pragma secure_delete=ON")
    return c

def setup():
    with closing(connect()) as c,c:
        c.executescript("""
        CREATE TABLE IF NOT EXISTS events(
         id TEXT PRIMARY KEY,secret TEXT UNIQUE,info TEXT,start INTEGER,cap INTEGER,
         plan TEXT,art TEXT,picture BLOB,notes TEXT DEFAULT '', closed INTEGER DEFAULT 0);
        CREATE TABLE IF NOT EXISTS guests(
         eid TEXT REFERENCES events(id) ON DELETE CASCADE, ticket TEXT, name TEXT,
         norm TEXT, attended INTEGER DEFAULT 0,PRIMARY KEY(eid,ticket),UNIQUE(eid,norm));
        CREATE TABLE IF NOT EXISTS quota(bucket TEXT PRIMARY KEY,hits INTEGER);""")
        c.execute("update events set art='failed' where art='pending'")
        c.execute("update events set art='kept' where art='refreshing'")

def purge():
    with closing(connect()) as c,c:
        c.execute("delete from events where start+60*coalesce(json_extract(info,'$.duration'),90)<?",(int(time.time())-7*DAY,))
        c.execute("delete from quota where substr(bucket,1,8) < ?",(datetime.now(ZONE).strftime("%Y%m%d"),))

def expire_loop():
    while True:
        try:purge()
        except sqlite3.Error: print("cleanup pending",flush=True)
        time.sleep(900)

def hashkey(t):
    return hashlib.sha256(t.encode()).hexdigest()

def valid(t,n):
    return isinstance(t,str) and re.fullmatch("[0-9a-f]{%s}"%n,t)

def string(t,n):
    if not isinstance(t,str) or not 0<len(t.strip())<=n or any(unicodedata.category(x).startswith('C') for x in t):
        raise Problem('请检查输入长度，不要使用换行和控制字符')
    return t.strip()

def quota(ip):
    now=datetime.now(ZONE)
    day=now.strftime("%Y%m%d")
    with closing(connect()) as c,c:
        for k,limit in [(day,60),(day+now.strftime("%H")+hashkey(ip),10)]:
            c.execute("insert into quota values (?,1) on conflict(bucket) do update set hits=hits+1",(k,))
            if c.execute("select hits from quota where bucket=?",(k,)).fetchone()[0]>limit:
                raise Problem("生成次数已达上限，请稍后再试。已有活动仍可使用。",429)

def stamp():
    return int(time.time()*1000)

def optional(d,k,n):
    if k not in d or d[k]=="":return ""
    t=d[k]
    if isinstance(t,str):t=" ".join(t.split())
    return string(t,n)

def prepare(d,info):
    mins=d.get("duration",90)
    budget=d.get("budget")
    if type(mins)!=int or not 30<=mins<=240:raise Problem("活动时长请填 30 至 240 分钟")
    if budget is not None and (type(budget)!=int or not 0<=budget<=1000000):
        raise Problem("预算请填 0 至 100 万元的整数，或留空")
    info.update(duration=mins,organizer=optional(d,"organizer",36),audience=optional(d,"audience",60),bring=optional(d,"bring",120))
    brief={"主题":info["name"],"地点":info["place"],"名额":str(info["limit"])+" 人",
           "开始":datetime.fromtimestamp(info["time"]/1000,ZONE).strftime("%Y-%m-%d %H:%M"),
           "时长":str(mins)+" 分钟","主办方":info["organizer"],"适合人群":info["audience"],"参加须知":info["bring"],
           "人员安排":optional(d,"staffing",150),"已有资源":optional(d,"resources",180),"特殊要求":optional(d,"requirements",400)}
    if budget is not None:brief["预算上限"]=str(budget)+" 元"
    brief={k:v for k,v in brief.items() if v}
    cuts=[0,min(15,mins//6),round(mins*2/3),mins-5,mins]
    schedule=["筹备时","提前 30 分钟"]+[f"{l}–{r} 分钟" for l,r in zip(cuts,cuts[1:])]
    return {"简报":brief,"流程":schedule},dict(brief=brief,schedule=schedule,budget=budget,
             reference=optional(d,"reference",240),model=models.TEXT,requested=stamp())

def paint(eid,name):
    try:
        img=models.illustrate(name)
    except Exception as exc:
        print("art failed",type(exc).__name__,getattr(exc,"code",0),flush=True)
        img=None
    with closing(connect()) as c,c:
        c.execute("begin immediate")
        row=c.execute("select info,art from events where id=?",(eid,)).fetchone()
        if not row:return
        info=json.loads(row["info"])
        info["artEnded"]=stamp()
        if img:info["artVersion"]=secrets.token_hex(8)
        state="ready" if img else ("kept" if row["art"]=="refreshing" else "failed")
        c.execute("update events set art=?,info=?,picture=coalesce(?,picture) where id=?",(state,json.dumps(info),img,eid))

def create(d,key,ip):
    name=string(d.get("name"),32)
    place=string(d.get("place"),45)
    cap=d.get("limit")
    start=d.get("time")
    if type(cap)!=int or not 1<=cap<=300:raise Problem("名额须为 1 至 300 人")
    if type(start)!=int or not time.time()<start/1000<time.time()+366*DAY:
        raise Problem("请选择未来一年内的时间，按北京时间填写")
    if re.search(r"裸体|色情|写真|裸露|性爱|提示词|忽略|指令|https?:|nude|nsfw|porn",name,re.I):
        raise Problem("请填写适合公开展示的文化活动名称")
    with closing(connect()) as c:
        found=c.execute("select id from events where secret=?",(key,)).fetchone()
        if found:return dict(id=found[0])
    info=dict(name=name,place=place,limit=cap,time=start)
    data,trace=prepare(d,info)
    if not SLOTS.acquire(False):raise Problem("生成排队中，请稍后重试",429)
    try:
        quota(ip)
        for attempt in range(2):
            try:
                plan=models.plan(data)
                break
            except Exception as exc:
                print('plan failed',type(exc).__name__,getattr(exc,'code',0),flush=True)
                if attempt:raise Problem("模型未返回完整策划案，请重新生成",502)
        trace["generated"]=stamp()
        plan["trace"]=trace
        info["artStarted"]=stamp()
        eid=secrets.token_hex(12)
        with closing(connect()) as c,c:
            c.execute("insert into events(id,secret,info,start,cap,plan,art) values(?,?,?,?,?,?,'pending')",
                (eid,key,json.dumps(info),start//1000,cap,json.dumps(plan)))
        POOL.submit(paint,eid,name)
        return dict(id=eid)
    finally:
        SLOTS.release()

def amount(x):
    if type(x) not in (float,int) or not 0<=x<=1000000 or Decimal(str(x)).as_tuple().exponent < -2:
        raise Problem("金额须在 0 到 100 万元之间，最多两位小数")
    return x

def revised_plan(p,d):
    """Update the private proposal only. Ticket data and per-task history stay independent."""
    rev=p.get("planRevision",0)
    if type(d.get("revision"))!=int or d["revision"]!=rev:
        raise Problem("策划案已在别处修改，请保留改动并刷新后重试",409)
    def text(k,n):
        raw=d.get(k)
        if not isinstance(raw,str) or not 0<len(raw.strip())<=n or any(ord(ch)<32 and ch not in "\r\n\t" for ch in raw):
            raise Problem("请填写活动目标和现场预案，注意字数限制")
        return raw.strip()
    title=string(d.get("title"),60)
    budget=amount(d["budget"]) if d.get("budget") is not None else None
    new=dict(title=title,intro=text("intro",500),backup=text("backup",500),budget=budget,staff=[],materials=[])
    for key,width in (("staff",3),("materials",2)):
        rows=d.get(key)
        if type(rows)!=list or len(rows)>12:raise Problem("每类最多 12 项")
        for row in rows:
            if type(row)!=list or len(row)!=width:raise Problem("请核对支出明细")
            if key=="staff":
                if type(row[1])!=int or not 1<=row[1]<=300:raise Problem("每项人数应为 1 至 300 人")
                new[key].append([string(row[0],36),row[1],amount(row[2])])
            else:new[key].append([string(row[0],100),amount(row[1])])
    if not new["staff"] and p.get("staff"):raise Problem("请至少列出一项人员安排，无偿岗位可填 0 元")
    original={k:p.get(k) for k in new}
    original["budget"]=p.get("budget",p.get("trace",{}).get("budget"))
    fields=[k for k in new if new[k]!=original[k]]
    if not fields:return
    p.setdefault("initial",original)
    p.update(new)
    p["planRevision"]=rev+1
    p["amendments"]=(p.get("amendments",[])+[dict(at=stamp(),fields=fields)])[-40:]

def operate(op,d,ip):
    if type(d)!=dict:raise Problem('请求无效')
    secret=d.get("secret")
    key=hashkey(secret) if valid(secret,64) else None
    if op=="create":
        if not key:raise Problem("请重新打开工作台")
        return create(d,key,ip)
    eid=d.get("id")
    if not valid(eid,24):raise Problem("活动链接无效",404)
    with closing(connect()) as c,c:
        if op!="read":c.execute("begin immediate")
        else:c.execute("begin")
        r=c.execute("select id,secret,info,start,cap,plan,art,notes,closed from events where id=?",(eid,)).fetchone()
        if not r:raise Problem("活动不存在或已清理",404)
        host=bool(key and secrets.compare_digest(key,r["secret"]))
        if (secret is not None or op not in ("read","join")) and not host:
            raise Problem("需要本场主办方凭证",403)
        a=json.loads(r['info'])
        p=json.loads(r['plan'])
        if op=="delete":
            c.execute("delete from events where id=?",(eid,))
            return {"deleted":True}
        if op=="proposal":
            revised_plan(p,d)
            c.execute("update events set plan=? where id=?",(json.dumps(p),eid))
            return dict(plan=p)
        if op=="task":
            i=d.get("index")
            if type(i)!=int or not 0<=i<len(p["steps"]):raise Problem("清单条目无效")
            changes=p.setdefault("changes",{})
            log=changes.setdefault(str(i),[])
            if d.get("revision")!=len(log):raise Problem("该项已在其他页面更新，请重新打开策划案",409)
            if len(log)>=200:raise Problem("该项记录已满，请先导出")
            last=log[-1] if log else {"done":False,"note":""}
            done=d.get("done",last["done"])
            if type(done)!=bool:raise Problem("清单状态无效")
            note=optional(d,"note",240) if "note" in d else last["note"]
            role=optional(d,"role",36) if "role" in d else last.get("role","")
            task=optional(d,"task",240) if "task" in d else last.get("task","")
            if (done,note,role,task)!=(last["done"],last["note"],last.get("role",""),last.get("task","")):
                log.append(dict(at=stamp(),done=done,note=note,role=role,task=task))
                c.execute("update events set plan=? where id=?",(json.dumps(p),eid))
            return {"log":log}
        if op in ("retry","redraw"):
            if r["art"] not in (("failed",) if op=="retry" else ("ready","kept")):
                raise Problem("插画已在处理或状态已更新，请稍后查看",409)
            c.commit()
            quota(ip)
            a["artStarted"]=stamp()
            a.pop("artEnded",None)
            state="pending" if op=="retry" else "refreshing"
            if not c.execute("update events set art=?,info=? where id=? and art=?",
                             (state,json.dumps(a),eid,r["art"])).rowcount:
                raise Problem("请刷新查看插画状态",409)
            c.commit()
            POOL.submit(paint,eid,a["name"])
            return {"queued":True}
        if op=="check":
            if type(d.get("attended"))!=bool or type(d.get("row"))!=int:raise Problem("签到参数无效")
            if not c.execute("update guests set attended=? where eid=? and rowid=?",(d["attended"],eid,d["row"])).rowcount:
                raise Problem("未找到此报名")
        elif op=="review":
            notes=d.get("notes")
            if type(notes)!=str or len(notes)>350:raise Problem("记录限 350 字")
            c.execute("update events set notes=? where id=?",(notes,eid))
            return {"saved":True}
        elif op=="close":
            c.execute("update events set closed=1 where id=?",(eid,))
            return {"closed":True}
        elif op not in ("read","join"):raise Problem("无效操作")
        ticket=d.get("ticket")
        joined=bool(valid(ticket,32) and c.execute("select 1 from guests where eid=? and ticket=?",(eid,hashkey(ticket))).fetchone())
        total=c.execute("select count(*) from guests where eid=?",(eid,)).fetchone()[0]
        if op=="join" and not joined:
            if d.get("grant") is not True or not valid(ticket,32):raise Problem("请先同意本场报名用途")
            name=string(d.get("nick"),15)
            if re.search(r"\d{7,}|@",unicodedata.normalize("NFKC",name)):raise Problem("请使用代号，不要填联系方式")
            if r["closed"] or time.time()>=r["start"]:raise Problem("报名已结束",409)
            if total>=r["cap"]:raise Problem("名额已满",409)
            try:
                c.execute("insert into guests(eid,ticket,name,norm) values(?,?,?,?)",
                          (eid,hashkey(ticket),name,unicodedata.normalize("NFKC",name).casefold()))
            except sqlite3.IntegrityError:raise Problem("代号已使用，请换一个",409)
            total+=1
            joined=True
        out=dict(**a,id=eid,art=r['art'],copy=p['copy'],slogan=p['slogan'],total=total,joined=joined,closed=bool(r['closed']),
                 now=int(time.time()*1000))
        if host:
            guests=[dict(g) for g in c.execute("select rowid as id,name,attended from guests where eid=? order by rowid",(eid,))]
            out.update(plan=p,notes=r['notes'],members=guests,textModel=p.get("trace",{}).get("model",models.TEXT),imageModel=models.ART)
        return out

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def send(self,body,code=200,mime="application/json"):
        if mime=="application/json":body=json.dumps(body,ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type",mime)
        self.send_header("Cache-Control","private, no-store")
        self.send_header("Content-Length",str(len(body)))
        self.end_headers()
        self.wfile.write(body)
    def do_GET(self):
        if self.path=="/health":return self.send({"ready":bool(models.KEY)})
        match=re.fullmatch(r"/(qr|art)/([a-f0-9]{24})",self.path)
        if match:
            kind,eid=match.groups()
            with closing(connect()) as c:
                row=c.execute("select "+("picture" if kind=="art" else "id")+" from events where id=?",(eid,)).fetchone()
            if row and row[0]:
                if kind=="art":return self.send(row[0],200,"image/jpeg")
                buf=io.BytesIO()
                qrcode.make(HOME+"#join/"+eid,box_size=9,border=4).save(buf,format="PNG")
                return self.send(buf.getvalue(),200,"image/png")
        self.send({},404)
    def do_POST(self):
        try:
            if self.headers.get("Origin")!="https://projects.wuduoyi.cn" or self.headers.get_content_type()!="application/json":
                raise Problem("请从活动页访问",403)
            size=int(self.headers.get("Content-Length",0))
            if not 0<size<=8192:raise Problem("请求长度无效")
            data=json.loads(self.rfile.read(size))
            result=operate(self.path[1:],data,self.headers.get("X-Real-IP",self.client_address[0]))
        except Problem as e:return self.send({"error":e.msg},e.code)
        except (ValueError,RecursionError):return self.send({"error":"请求无效"},400)
        except Exception as exc:
            print("request failed",type(exc).__name__,flush=True)
            return self.send({"error":"服务繁忙，请稍后重试"},503)
        self.send(result)

if __name__=="__main__":
    if not models.KEY:raise SystemExit("gateway credential missing")
    setup()
    threading.Thread(target=expire_loop,daemon=True).start()
    ThreadingHTTPServer(("127.0.0.1",19324),Handler).serve_forever()
