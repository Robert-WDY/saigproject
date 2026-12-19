"""场记 / T05. Desktop listens on loopback. Crew access is a separate, opt-in private listener."""
from __future__ import annotations

import argparse
import base64
import collections
import contextlib
import io
import ipaddress
import json
import hashlib
import mimetypes
import os
from pathlib import Path
import secrets
import socket
import sqlite3
import sys
import threading
import time
import traceback
import webbrowser
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from urllib.parse import parse_qs,urlsplit,quote,unquote

ROOT=Path(__file__).resolve().parent
if (ROOT/".deps").is_dir():
    sys.path.insert(0,str(ROOT/".deps"))
import qrcode
from studio import (Reject, check_job, parse_brief, make_project, free_point, revise, budget_options,
                    bill, changes, warnings, clean, count_of, fingerprint, integer, print_order, print_code,
                    detach_old_references,reminders,site_order,order_type)
from records import (connect,init,dump,require,get_point,get_item,backup,version_name,now)
from vision import close_ocr
import tender
from documents import report,scene,site_csv,quote_csv,quote_differences,received_csv
from press import (size_table,factory_pack,get_press,render_pdf,image_bytes,press_assets,
                   csvfile,validate_source)

DEFAULT_PORT=18705
PRIVATE=[ipaddress.ip_network(n) for n in ("10.0.0.0/8","172.16.0.0/12","192.168.0.0/16")]
WORKER_FILES={"crew.html","crew.js","base.css","crew.css","common.js","logo.svg"}
DESK_FILES=WORKER_FILES|{"index.html","desk.css","desk.js","layout.js","cost.js","print.js","field.js","order.js","order.css","site.js",
                       "audit-worker.js","ledger.js","vendor/xlsx.full.min.js","help.html","tender.js","tender.css"}
WEB=ROOT/"web"


def private(addr):
    try:
        return any(ipaddress.ip_address(addr) in block for block in PRIVATE)
    except ValueError:
        return False


def host_ips():
    try:
        ips={v[4][0] for v in socket.getaddrinfo(socket.gethostname(),None,socket.AF_INET) if private(v[4][0])}
    except OSError:
        ips=set()
    return sorted(ips,key=lambda s:(not s.startswith("192.168."),s.startswith("172."),s))


def data_bytes(value):
    if not isinstance(value,str) or len(value)>32768000:
        raise Reject("请重新选择 24 MB 以内的文件")
    try:
        return base64.b64decode(value,validate=True)
    except (ValueError,TypeError) as exc:
        raise Reject("文件未完整传输，请重新选择") from exc


def qr(url):
    buf=io.BytesIO()
    qrcode.make(url,box_size=7,border=4).save(buf,format="PNG")
    return "data:image/png;base64,"+base64.b64encode(buf.getvalue()).decode()


class App:
    def __init__(self,path):
        self.path=path
        self.instance=fingerprint(os.path.normcase(str(Path(path).resolve())))[:18]
        self.shares={}
        self.servers={}
        # For one polling window after a new release, answer the old link with
        # an explicit "rescan" response, without granting it any access.
        self.retiring={}
        self.gate=threading.RLock()
        self.idle=threading.Condition()
        self.working=0
        self.closing=False
        self.quit=threading.Event()
        self.local=None
        self.active=threading.BoundedSemaphore(8)
        self.lan_load=threading.BoundedSemaphore(4)
        init(path)

    def launch(self,ip,port,local=False):
        srv=HTTP((ip,port),Handler)
        srv.app=self
        srv.local=local
        srv.origin=f"http://{ip}:{srv.server_port}"
        if local:
            self.local=srv
        else:
            self.servers[ip]=srv
        threading.Thread(target=srv.serve_forever,daemon=True,name="desk" if local else "crew").start()
        return srv

    def grant(self,pid,v,ip,renew=False):
        with self.gate:
            with connect(self.path) as s:
                s.read(pid,version=v)
                require(s.job(pid,v)["points"],"独立印单不发施工入口")
            local=ip=="127.0.0.1"
            require(local or ip in host_ips(),"请选择这台电脑当前的内网地址")
            if not local and ip not in self.servers:
                try:
                    self.launch(ip,(self.local.server_port+1)%65536)
                except OSError:
                    try:
                        self.launch(ip,0)
                    except OSError as exc:
                        raise Reject("此网卡暂时无法开启打卡，请切换网络") from exc
            srv=self.local if local else self.servers[ip]
            key=(pid,ip)
            existing=self.shares.get(key)
            if not existing or renew or existing[1]!=v or existing[2]<=time.time():
                existing=(secrets.token_urlsafe(24),v,time.time()+8*3600)
                self.shares[key]=existing
            tok,version,expires=existing
            url=srv.origin+"/crew#"+tok
            return dict(url=url,qr=qr(url),version=version,expires=time.strftime("%H:%M",time.localtime(expires)),ip=ip)

    def authorize(self,ip,auth):
        with self.gate:
            if auth.startswith("Bearer "):
                for (pid,addr),(tok,v,expiry) in self.shares.items():
                    if ip==addr and expiry>time.time() and secrets.compare_digest(auth[7:].encode(),tok.encode()):
                        return pid,v
            raise Reject("打卡链接已失效，请重新扫码或向负责人索取入口",403)

    def enabled(self,pid):
        with self.gate:
            return [ip for (p,ip),(_,v,t) in self.shares.items() if p==pid and t>time.time() and ip!="127.0.0.1"]

    def revoke(self,pid,replace=False):
        with self.gate:
            if replace:
                for project,ip in self.shares:
                    if project==pid and ip in self.servers:
                        self.retiring[pid,ip]=time.time()+60
            else:
                self.retiring={k:t for k,t in self.retiring.items() if k[0]!=pid}
            self.shares={k:v for k,v in self.shares.items() if k[0]!=pid}
        self.expire()

    def expire(self):
        with self.gate:
            self.shares={k:v for k,v in self.shares.items() if v[2]>time.time()}
            self.retiring={k:t for k,t in self.retiring.items() if t>time.time()}
            for ip in list(self.servers):
                if all(key[1]!=ip for key in (*self.shares,*self.retiring)):
                    server=self.servers.pop(ip)
                    server.shutdown()
                    server.server_close()

    def close(self):
        with self.idle:
            self.closing=True
        with self.gate:
            for srv in list(self.servers.values())+[self.local]:
                if srv:
                    srv.shutdown()
                    srv.server_close()
            self.servers.clear()
            self.shares.clear()
        # Stop accepting new work, then let requests holding SQLite snapshots
        # finish before the user moves or restores the database.
        with self.idle:
            self.idle.wait_for(lambda:self.working==0,timeout=60)
        close_ocr()


class HTTP(ThreadingHTTPServer):
    daemon_threads=True
    allow_reuse_address=False
    # Windows rejects bursts at the stdlib default backlog of 5. Desktop refresh
    # and the crew's static files can arrive before the first request completes.
    request_queue_size=128

    def get_request(self):
        conn,source=super().get_request()
        conn.settimeout(30)
        return conn,source

    def verify_request(self,request,client_address):
        return self.local or private(client_address[0])


def proposal_preview(job,old):
    dropped=detach_old_references(old,job)
    b=bill(job)
    options=budget_options(job) if b["left"] and b["left"].startswith("-") else []
    return dict(job=job,bill=b,delta=changes(old,job),warnings=warnings(job,old),reminders=reminders(job),
                detached=dropped,lines=quote_differences(old,job),options=options)


class Handler(BaseHTTPRequestHandler):
    server_version="Changji"
    sys_version=""
    def log_message(self,fmt,*args):
        return

    def respond(self,data,mime="application/json; charset=utf-8",status=200,download=""):
        if not isinstance(data,bytes):
            data=dump(data).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type",mime)
        self.send_header("Content-Length",str(len(data)))
        review=self.path.startswith("/review/")
        self.send_header("Cache-Control","private,max-age=604800" if review and self.path.startswith("/review/vendor/") and status==200 else "private, no-store")
        self.send_header("Referrer-Policy","no-referrer")
        self.send_header("X-Frame-Options","SAMEORIGIN" if review else "DENY")
        self.send_header("X-Content-Type-Options","nosniff")
        self.send_header("Cross-Origin-Resource-Policy","same-origin")
        self.send_header("Content-Security-Policy",
            "default-src 'none'; script-src 'self'"+(" 'wasm-unsafe-eval'" if review else "")+"; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; base-uri 'none'; frame-src 'self'; frame-ancestors "+("'self'" if review else "'none'")+"; form-action 'self'")
        if download:
            self.send_header("Content-Disposition","attachment; filename*=UTF-8''"+quote(download,safe=""))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        self.dispatch(False)

    def do_POST(self):
        self.dispatch(True)

    def dispatch(self,post):
        try:
            app=self.server.app
            require(self.headers.get("Host") in ({self.server.origin[7:],"localhost:"+str(self.server.server_port)} if self.server.local else {self.server.origin[7:]}),
                    "请使用启动页提供的地址",403)
            if self.headers.get("Origin"):
                require(self.headers.get("Origin")=="http://"+self.headers["Host"],"请从工作台发起操作",403)
            parsed=urlsplit(self.path)
            path=parsed.path
            query={k:v[0] for k,v in parse_qs(parsed.query,keep_blank_values=True,max_num_fields=25).items()}
            if path.startswith("/site-sync/"):
                import site_inbox
                require(post and self.server.local and self.headers.get("X-Requested-With")=="Changji" and self.headers.get_content_type()=="application/json" and not self.headers.get("Transfer-Encoding"),"请从任务页提交",403)
                size=int(self.headers.get("Content-Length",0))
                require(0<size<=1700000,"请缩小照片",413)
                data=json.loads(self.rfile.read(size))
                require(type(data) is dict,"无效请求")
                return self.respond(site_inbox.handle(path.split("/")[-1],self.headers.get("Authorization","").removeprefix("Bearer "),data))
            if path.startswith("/api/"):
                require(self.server.local,"此地址仅用于施工打卡",403)
            elif not path.startswith("/crew-api/"):
                require(not post,"未找到接口",404)
                if path.startswith("/review/") and self.server.local:
                    rel=path[len("/review/"):] or "index.html"
                    target=WEB/"review"/rel
                    types={".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",".js":"text/javascript; charset=utf-8",".mjs":"text/javascript; charset=utf-8",".wasm":"application/wasm",".onnx":"application/octet-stream",".txt":"text/plain; charset=utf-8"}
                    require(all(c in "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789._-/" for c in rel) and not rel.startswith((".","/")) and ".." not in rel and ("/" not in rel or rel.startswith("vendor/") and rel.count("/")==1) and target.suffix in types and target.is_file(),"页面不存在",404)
                    return self.respond(target.read_bytes(),types[target.suffix])
                if path=="/plan" and self.server.local:
                    return self.respond((ROOT/"产品规划与市场调研.html").read_bytes(),"text/html; charset=utf-8")
                name={"/":"index.html" if self.server.local else "crew.html","/crew":"crew.html","/help":"help.html","/favicon.ico":"logo.svg"}.get(path,path.removeprefix("/"))
                require(name in (DESK_FILES if self.server.local else WORKER_FILES) and (WEB/name).is_file(),"页面不存在",404)
                mime={".js":"text/javascript; charset=utf-8",".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",".svg":"image/svg+xml"}[Path(name).suffix]
                return self.respond((WEB/name).read_bytes(),mime)
            if path.startswith("/crew-api/"):
                token=self.headers.get("Authorization","")
                pid,version=app.authorize(self.server.server_address[0],token)
            if post:
                require(self.headers.get("X-Requested-With")=="Changji" and self.headers.get_content_type()=="application/json","提交格式有误",403)
                size=int(self.headers.get("Content-Length",0))
                require(0<size<=(68_000_000 if self.server.local else 32_800_000),"上传过大，请缩小图片或分批操作",413)
                payload=self.rfile.read(size)
                require(len(payload)==size,"请求未传输完整")
                d=json.loads(payload)
                require(type(d)==dict,"数据格式有误")
            else:
                d=query
            gate=app.active if self.server.local else app.lan_load
            require(gate.acquire(timeout=8),"同时提交较多，请稍后重试",503)
            with app.idle:
                if app.closing:
                    gate.release()
                    raise Reject("工作台正在退出，请重新打开",503)
                app.working+=1
            try:
                if path.startswith("/crew-api/"):
                    return self.crew(path,post,d,pid,version,token)
                if post:
                    return self.action(path,d)
                return self.read(path,d)
            finally:
                gate.release()
                with app.idle:
                    app.working-=1
                    app.idle.notify_all()
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, TimeoutError):
            return
        except Reject as err:
            self.respond({"error":str(err)},status=err.status)
        except (ValueError,KeyError,TypeError,IndexError,AttributeError,OverflowError,RecursionError):
            if os.environ.get("T05_DEBUG"):
                traceback.print_exc()
            self.respond({"error":"请核对输入的字段、编号与文件格式，再试一次。"},status=400)
        except Exception:
            if os.environ.get("T05_DEBUG"):
                traceback.print_exc()
            self.respond({"error":"操作未完成，原记录已保留。请检查本机剩余空间或重新打开工作台。"},status=500)

    def crew(self,path,post,d,pid,v,token):
        app=self.server.app
        with connect(app.path) as s:
            s.read(pid,version=v)
            if path=="/crew-api/brief" and not post:
                return self.respond(s.brief(pid,v))
            if path=="/crew-api/ack" and not post:
                return self.respond({"submitted":s.ack(pid,v,d["attempt"])})
            if path=="/crew-api/ref" and not post:
                j=s.job(pid,v)
                ref=s.reference(pid,j,get_point(j,d["code"]))
                require(ref is not None,"无参考图",404)
                ref.thumbnail((720,720))
                return self.respond(image_bytes(ref),"image/jpeg")
            require(path=="/crew-api/punch" and post,"未找到接口",404)
            code,seq=d["code"],d["seq"]
            data,analysis=None,None
            attempt=d.get("attempt")
            raw=None if d.get("issue") else data_bytes(d["image"])
            signature=fingerprint([code,seq,d["worker"],d.get("note",""),hashlib.sha256(raw).hexdigest() if raw else ""])
            prior=s.ack(pid,v,attempt,signature) if attempt is not None else None
            if not prior and raw is not None:
                try:
                    data,analysis=s.inspect(pid,v,code,seq,raw)
                except Reject as err:
                    if err.status!=409 or attempt is None:
                        raise
                    # Another copy may have committed between mobile retries.
        app.authorize(self.server.server_address[0],token)
        with connect(app.path,True) as s:
            submitted=s.ack(pid,v,attempt,signature) if attempt is not None else None
            if not submitted:
                require(raw is None or data is not None,"点位已更新，请刷新任务单",409)
                entry=s.submit(pid,v,code,seq,d["worker"],d.get("note",""),data,analysis)
                submitted=dict(code=code,status=entry["status"],hints=entry.get("hints",[]))
                if attempt is not None:
                    s.record_ack(pid,v,attempt,code,signature,entry["status"])
            result=s.brief(pid,v)
            result["submitted"]=submitted
        return self.respond(result)

    def action(self,path,d):
        app=self.server.app
        if path=="/api/parse":
            return self.respond(parse_brief(d["text"],d.get("current"),d.get("detail") is True))
        if path=="/api/backup":
            return self.respond({"name":backup(app.path)})
        if path=="/api/shutdown":
            require(self.server.local and d.get("confirm") is True,"请在本机确认结束工作台",403)
            self.respond({"ok":True})
            app.quit.set()
            return
        if path=="/api/siteOrder":
            job=site_order(d["info"],d["points"])
            with connect(app.path,True) as s:
                pid=s.create(job)
            return self.respond({"id":pid})
        if path=="/api/listCompare":
            return self.respond(tender.compare(tender.schedule(d["current"]),tender.schedule(d["other"])))
        if path=="/api/sheetProof":
            from schedule_art import attach
            payload=data_bytes(d["file"]) if d.get("file") else None
            with connect(app.path,True) as s:
                result=attach(s,d["pid"],d,payload)
            return self.respond(result)
        if path=="/api/listRead":
            return self.respond(tender.parse(d.get("grid"),data_bytes(d["html"]) if d.get("html") else b""))
        if path in ("/api/listCheck","/api/listCreate"):
            job=tender.build(d["info"],d["schedule"])
            job=check_job(job)
            if path=="/api/listCheck":
                return self.respond(dict(job=job,review=tender.audit(job)))
            with connect(app.path,True) as s:
                pid=s.create(job)
            return self.respond({"id":pid})
        if path=="/api/printOrder":
            with connect(app.path,True) as s:
                pid=s.create(print_order(d["title"],d.get("client",""),d.get("day","")))
            return self.respond({"id":pid})
        if path in ("/api/create","/api/intake"):
            uploads={k:data_bytes(val) for k,val in d.get("uploads",{}).items() if val}
            if path=="/api/intake":
                with connect(app.path,True) as s:
                    token=s.intake(d["values"],d.get("enquiry"),uploads)
                return self.respond(token)
            i=dict(d["info"],photo="",plan="",concept="")
            job=make_project(i)
            with connect(app.path,True) as s:
                pid=s.create(job,uploads=uploads,rate_source=d.get("rateSource"),enquiry=d.get("enquiry"),remove=d.get("remove",[]))
            return self.respond({"id":pid})
        pid=d["pid"]
        if path=="/api/share":
            return self.respond(app.grant(pid,d["v"],d["ip"],d.get("renew",False)))
        if path=="/api/close":
            app.revoke(pid)
            return self.respond({"ok":True})
        if path=="/api/check":
            with connect(app.path) as s:
                s.read(pid,rev=d["rev"])
                before=s.job(pid)
                require("info" not in d or order_type(before)=="event","只为整单活动重新排布")
                proposed=revise(before,d["info"],d.get("force",False)) if "info" in d else check_job(d["job"])
                require(order_type(before)==order_type(proposed),"独立印单、施工单与活动不能互相覆盖")
                s.check_files(pid,proposed)
                tender.unchanged(before,proposed)
                return self.respond(dict(proposal_preview(proposed,before),scheduleAudit=tender.audit(proposed) if "schedule" in proposed else None))
        if path=="/api/fieldPhoto":
            code,v,seq=d["code"],d["v"],d["seq"]
            with connect(app.path) as s:
                s.read(pid,rev=d["rev"],version=v)
                require(v and not s.job(pid,v).get("schedule",{}).get("archive"),"仅可为当前施工版提交现场照片")
                data,analysis=s.inspect(pid,v,code,seq,data_bytes(d["image"]))
            with connect(app.path,True) as s:
                s.read(pid,rev=d["rev"],version=v)
                entry=s.submit(pid,v,code,seq,"负责人代录","",data,analysis)
            return self.respond({"status":entry["status"]})
        if path=="/api/add":
            with connect(app.path) as s:
                s.read(pid,rev=d["rev"])
                job=s.job(pid)
                require(order_type(job)=="event","请在清单内添加点位")
                return self.respond(free_point(job,d["kind"],d.get("size")))
        if path=="/api/upload":
            with connect(app.path,True) as s:
                s.read(pid,rev=d["rev"])
                asset=s.upload(pid,d["purpose"],data_bytes(d["file"]))
            return self.respond(asset)
        with connect(app.path,True) as s:
            if path=="/api/save":
                s.save(pid,d["rev"],d["job"],d["reason"])
            elif path=="/api/publish":
                s.publish(pid,d["rev"],d["who"],d["note"],d["confirm"])
            elif path=="/api/archive":
                s.archive(pid,d["rev"])
            elif path=="/api/review":
                s.review(pid,d["v"],d["code"],d["seq"],d["by"],d["decision"],d.get("reason",""))
            elif path=="/api/coordinate":
                s.coordinate(pid,d["rev"],d["v"],d["content"])
            elif path=="/api/receive":
                s.receive(pid,d["v"],d["code"],d["seq"],d["qty"],d["by"],d["note"],d.get("correction",False))
            elif path=="/api/audit":
                s.audit(pid,d["rev"],d["issues"])
            else:
                raise Reject("操作不存在",404)
        if path in ("/api/publish","/api/archive"):
            app.revoke(pid,replace=path=="/api/publish")
        return self.respond({"ok":True})

    def read(self,path,d):
        app=self.server.app
        if path=="/api/health":
            return self.respond({"name":"changji-t05","ok":True,"instance":app.instance})
        if path=="/api/practice":
            return self.respond((ROOT/"demo"/"演练文件.zip").read_bytes(),"application/zip",download="场记-演练文件.zip")
        if path=="/api/guide":
            return self.respond((ROOT/"output/pdf/场记-一页说明.pdf").read_bytes(),"application/pdf",download="场记-一页说明.pdf")
        pid=d.get("pid","")
        if path=="/api/interfaces":
            return self.respond({"ips":host_ips(),"enabled":app.enabled(pid)})
        with connect(app.path) as s:
            if path=="/api/projects":
                return self.respond(s.projects())
            row=s.read(pid)
            if path=="/api/state":
                return self.respond(s.snapshot(pid))
            if path=="/api/tick":
                events=s.db.execute("select max(seq) from events where pid=?",(pid,)).fetchone()[0]
                tasks=s.tasks(pid,row["live"])
                return self.respond(dict(rev=row["rev"],v=row["live"],events=events,tasks=tasks,receipts=s.receipts(pid,row["live"])))
            if path=="/api/receipts":
                return self.respond(s.receipt_history(pid,d["code"]))
            if path=="/api/history":
                return self.respond(s.history(pid,d["code"]))
            if path=="/api/image":
                purpose=d["type"]
                require(purpose in ("photo","plan","ref","evidence","concept"),"图片类型有误",400)
                mime,raw=s.file(pid,d["key"],purpose)
                return self.respond(raw,mime)
            v=integer(d.get("v","0"),"版本号",0,100000)
            if not v and "rev" in d:
                require(str(row["rev"])==d["rev"],"项目已更改，请刷新再导出",409)
            job=s.job(pid,v)
            if path=="/api/handoff":
                kind=d["kind"]
                if kind in ("concept","sheet"):
                    import schedule_art
                    require(job.get("schedule"),"需要原始采购表")
                    data,mime,name=schedule_art.concept(job) if kind=="concept" else schedule_art.file(s,pid,job,d["code"])
                    return self.respond(data,mime,download=name)
                require(kind in ("accept","questions","internal","art","offer","drawing"),"交付类型无效")
                require(kind=="accept" and v or kind!="accept" and job.get("schedule"),"请先确认版本或导入原清单")
                data,mime,name=tender.deliver(job,kind,s.tasks(pid,v) if v else {},v,d.get("code",""))
                return self.respond(data,mime,download=name)
            if job["info"]["mode"]=="site":
                require(path in ("/api/ref","/api/version") or path=="/api/export" and d["kind"] in ("report","tasks"),
                        "施工单只提供现场清单和进度报告")
            if job["info"]["mode"]=="press":
                require(path not in ("/api/scene","/api/alternatives","/api/ref") and
                        (path!="/api/export" or d["kind"] in ("sizes","press","delta","received")),
                        "独立印单只提供印刷文件和交接清单")
            current=row["live"]
            tag=version_name(v)
            if row["demo"]:
                tag="样例 · "+tag
            if not v and current and fingerprint(job)==fingerprint(s.job(pid,current)):
                tag=version_name(current)
                if row["demo"]:
                    tag="样例 · "+tag
            if path=="/api/scene":
                return self.respond(scene(job,d.get("front")=="1"),"image/png")
            if path=="/api/alternatives":
                return self.respond(budget_options(job))
            if path=="/api/version":
                return self.respond(dict(job=job,bill=bill(job),tasks=s.tasks(pid,v)))
            if path in ("/api/ref","/api/proof"):
                p=(get_point if path=="/api/ref" else get_item)(job,d["code"])
                if path=="/api/ref":
                    ref=s.reference(pid,job,p)
                    require(ref is not None,"未设置参考图",404)
                    return self.respond(image_bytes(ref),"image/jpeg")
                a=p.get("art")
                require(a,"当前点位无印刷画面")
                pdf,quality=get_press(job,p,s.design(pid,a["source"]),tag if v else "校样")
                if d.get("file"):
                    return self.respond(pdf,"application/pdf",download=print_code(p)+(".pdf" if v else "-校样.pdf"))
                return self.respond(image_bytes(render_pdf(pdf,880 if d.get("large") else 410,not d.get("marks")),"PNG"),"image/png")
            if path=="/api/quality":
                return self.respond({code:validate_source(p["art"],s.design(pid,p["art"]["source"]))[0] for code,p in press_assets(job)})
            if path=="/api/export":
                kind=d["kind"]
                name=job["info"]["title"]
                name="".join(c for c in name if c not in '<>:"/\\|?*')[:26] or "场记"
                prefix=name+"-"+tag.replace(" · ","-").replace(" ","")+"-"
                if kind in ("proposal","report"):
                    require(kind!="report" or v,"进度表需要执行版")
                    data=report(job,tag,s.tasks(pid,v) if kind=="report" else None,s.instructions(pid,v) if kind=="report" else None,s.receipts(pid,v))
                    return self.respond(data,"application/pdf",download=prefix+("客户提案" if kind=="proposal" else "进度表")+".pdf")
                if kind=="received":
                    require(v and job.get("batches"),"请先确认批量物料及版本")
                    return self.respond(received_csv(job,tag,s.receipts(pid,v)),"text/csv; charset=utf-8",download=prefix+"批次收货.csv")
                if kind in ("quote","sizes","tasks"):
                    require(kind!="tasks" or v,"请先确认开工")
                    data=quote_csv(job) if kind=="quote" else (size_table(job) if kind=="sizes" else site_csv(job,tag,s.tasks(pid,v)))
                    return self.respond(data,"text/csv; charset=utf-8",download=prefix+{"quote":"物料报价","sizes":"尺寸表","tasks":"施工清单"}[kind]+".csv")
                if kind in ("press","delta"):
                    require(v and v==current,"请从当前执行版下载生产包。旧版保留供复核。")
                    only=None
                    if kind=="delta":
                        diff=s.db.execute("SELECT delta FROM releases WHERE pid=? AND version=?",(pid,v)).fetchone()[0]
                        only=json.loads(diff)["prints"]
                    data=factory_pack(job,lambda key:s.design(pid,key),tag,only,old=s.job(pid,v-1) if v>1 else None)
                    return self.respond(data,"application/zip",download=prefix+("增改印件" if only is not None else "印刷全套")+".zip")
        raise Reject("页面不存在",404)


def main():
    parser=argparse.ArgumentParser(description="场记 · 本机活动工作台")
    parser.add_argument("--port",type=int,default=DEFAULT_PORT)
    parser.add_argument("--db",type=Path,default=ROOT/"state"/"studio.sqlite3")
    parser.add_argument("--no-browser",action="store_true")
    args=parser.parse_args()
    app=App(args.db.resolve())
    try:
        try:
            srv=app.launch("127.0.0.1",args.port,True)
        except OSError:
            import urllib.request
            url="http://127.0.0.1:"+str(args.port)
            try:
                with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(url+"/api/health",timeout=2) as r:
                    existing=json.load(r)
                    running=existing.get("name")=="changji-t05" and existing.get("instance")==app.instance
            except Exception:
                running=False
            if running:
                print("已存在场记工作台，继续使用 "+url)
                if not args.no_browser:
                    webbrowser.open(url)
                return
            srv=app.launch("127.0.0.1",0,True)
        print("场记工作台  "+srv.origin+"/",flush=True)
        print("数据保存在 "+str(app.path)+"\n请保留本窗口，按 Ctrl+C 结束服务。",flush=True)
        if not args.no_browser:
            webbrowser.open(srv.origin+"/")
        while not app.quit.wait(20):
            app.expire()
    except KeyboardInterrupt:
        print("工作台已关闭。")
    finally:
        app.close()


if __name__=="__main__":
    main()
