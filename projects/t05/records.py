"""Transactional local work orders. A live release is immutable, each field action is an event."""
from __future__ import annotations

import contextlib
import datetime as dt
import io
import json
import os
from pathlib import Path
import re
import secrets
import sqlite3
import threading

from studio import (Reject, ROOT_CASES, make_project, check_job, changes, warnings,item_rate,spec_text,print_code,
                    fingerprint, count_of, explain, bill, clean, integer, TYPES, RATES, aisle,
                    detach_old_references, reminders, order_type)
from press import (ROOT, clean_image, get_image, flat, validate_source, press_assets, get_press,
                   render_pdf, image_bytes)
from documents import LABELS, COST_FIELDS, quote_csv, quote_differences
from vision import compare, image_digest

DDL="""
CREATE TABLE IF NOT EXISTS projects (
 id TEXT PRIMARY KEY, rev INTEGER NOT NULL, live INTEGER NOT NULL, draft TEXT NOT NULL,
 demo INTEGER NOT NULL DEFAULT 0, modified TEXT NOT NULL, audit TEXT NOT NULL DEFAULT '{}',
 archived INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS releases (
 pid TEXT NOT NULL, version INTEGER NOT NULL, job TEXT NOT NULL, byname TEXT NOT NULL,
 created TEXT NOT NULL, delta TEXT NOT NULL, note TEXT NOT NULL DEFAULT '',
 PRIMARY KEY(pid,version)
);
CREATE TABLE IF NOT EXISTS assets (
 pid TEXT NOT NULL, k TEXT NOT NULL, purpose TEXT NOT NULL, mime TEXT NOT NULL, body BLOB NOT NULL,
 PRIMARY KEY(pid,k,purpose)
);
CREATE TABLE IF NOT EXISTS samples (
 seq INTEGER PRIMARY KEY AUTOINCREMENT, pid TEXT NOT NULL, version INTEGER NOT NULL, code TEXT NOT NULL,
 status TEXT NOT NULL, photo TEXT NOT NULL, data TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS latest ON samples(pid,version,code,seq DESC);
CREATE TABLE IF NOT EXISTS events (
 seq INTEGER PRIMARY KEY AUTOINCREMENT, pid TEXT NOT NULL, created TEXT NOT NULL, message TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS handover (
 pid TEXT NOT NULL, version INTEGER NOT NULL, updated TEXT NOT NULL, body TEXT NOT NULL,
 PRIMARY KEY(pid,version)
);
CREATE TABLE IF NOT EXISTS enquiries (
 id TEXT PRIMARY KEY, rev INTEGER NOT NULL, updated TEXT NOT NULL, body TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS receipts (
 seq INTEGER PRIMARY KEY AUTOINCREMENT, pid TEXT NOT NULL, version INTEGER NOT NULL, code TEXT NOT NULL,
 body TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS latest_receipt ON receipts(pid,version,code,seq DESC);
CREATE TABLE IF NOT EXISTS punch_ack (
 pid TEXT NOT NULL, version INTEGER NOT NULL, attempt TEXT NOT NULL,
 code TEXT NOT NULL, signature TEXT NOT NULL, status TEXT NOT NULL,
 PRIMARY KEY(pid,version,attempt)
);
"""

def now():
    return dt.datetime.now().astimezone().isoformat(timespec="seconds")


def dump(x):
    return json.dumps(x,ensure_ascii=False,allow_nan=False,separators=(",",":"))


def require(cond,msg="请刷新后再试",code=400):
    if not cond:
        raise Reject(msg,code)


def get_point(job,code):
    for p in job["points"]:
        if p["id"]==code:
            return p
    raise Reject("该点位已不存在，请刷新任务单",404)


def get_item(job,code):
    for p in job.get("batches",[]):
        if p["id"]==code:
            return p
    return get_point(job,code)


def version_name(v):
    return f"执行版 V{v}" if v else "方案草稿"


def safe_view(p,job):
    if job["info"]["mode"]=="site":
        result=dict({k:p[k] for k in ("id","kind","name","location","team","note","expected")},hasRef=bool(p["ref"]))
        row=next((r for r in job.get("schedule",{}).get("rows",[]) if r["id"]==p["id"]),None)
        if row and row.get("linked") and row["linked"]==p["ref"]:
            result["note"]+=" · 对照样稿，未签样，不作生产依据"
        if row and row.get("option"):result["note"]+=" · 替代要求 "+row["option"]
        return result
    keep=("id","kind","name","x","y","w","h","d","team","note")
    out={k:p[k] for k in keep}
    out["material"]=spec_text(item_rate(job,p))
    if a:=p.get("art"):
        out["art"]={k:a[k] for k in ("w","h","text","arrow")}
        out["art"]["material"]=spec_text(item_rate(job,p,True))
    out["hasRef"]=has_reference(job,p)
    return out


def has_reference(job,p):
    a=p.get("art")
    return bool(p.get("ref") or a and (a["source"] or not item_rate(job,p,True).get("supply")))


def public_task(t):
    # No progress photos, prior workers' names or OCR text in the crew API.
    return {k:t[k] for k in ("seq","status","when","decision") if k in t}


@contextlib.contextmanager
def connect(path, write=False):
    db=sqlite3.connect(str(path),timeout=12,isolation_level=None)
    db.row_factory=sqlite3.Row
    try:
        db.execute("BEGIN IMMEDIATE" if write else "BEGIN")
        yield Store(db)
        db.commit()
    except BaseException:
        db.rollback()
        raise
    finally:
        db.close()


def init(path):
    path=Path(path)
    path.parent.mkdir(parents=True,exist_ok=True)
    with contextlib.closing(sqlite3.connect(str(path),timeout=12)) as db:
        db.execute("PRAGMA journal_mode=WAL")
        db.executescript(DDL)
    with connect(path,True) as s:
        if s.db.execute("select count(*) from projects").fetchone()[0]==0:
            for name in ("market","forum"):
                s.create(make_project(ROOT_CASES[name]),True,name)


def backup(path):
    dest=path.parent/"backups"/dt.datetime.now().strftime("现场备份-%Y%m%d-%H%M%S-%f.sqlite3")
    dest.parent.mkdir(exist_ok=True)
    with contextlib.closing(sqlite3.connect(path)) as db, contextlib.closing(sqlite3.connect(dest)) as copy:
        db.backup(copy)
        require(copy.execute("pragma integrity_check").fetchone()[0]=="ok","备份未通过完整性检查")
    return dest.name


class Store:
    def __init__(self,db):
        self.db=db

    def event(self,pid,msg):
        self.db.execute("INSERT INTO events(pid,created,message) VALUES(?,?,?)",(pid,now(),msg))

    def read(self,pid,rev=None,version=None):
        row=self.db.execute("SELECT * FROM projects WHERE id=?", (pid,)).fetchone()
        require(row,"项目不存在",404)
        if rev is not None:
            require(rev==row["rev"] and not row["archived"],"其他窗口已更新项目或项目已归档。请刷新，原数据未覆盖。",409)
        if version is not None:
            require(version and version==row["live"] and not row["archived"],
                    "任务已换版或关闭，请向负责人获取新的打卡入口",409)
        return row

    def job(self,pid,v=0):
        if not v:
            return json.loads(self.read(pid)["draft"])
        row=self.db.execute("SELECT job FROM releases WHERE pid=? AND version=?",(pid,v)).fetchone()
        require(row,"找不到这一版，请刷新",404)
        return json.loads(row[0])

    def projects(self):
        result=[]
        for r in self.db.execute("SELECT * FROM projects ORDER BY rowid"):
            i=json.loads(r["draft"])["info"]
            result.append(dict(id=r["id"],rev=r["rev"],title=i["title"],day=i["day"],venue=i["venue"],
                               demo=bool(r["demo"]),archived=bool(r["archived"]),version=r["live"],mode=i["mode"]))
        return result

    def enquiries(self):
        return [dict(id=r["id"],rev=r["rev"],updated=r["updated"],body=json.loads(r["body"]))
                for r in self.db.execute("SELECT * FROM enquiries ORDER BY updated DESC,rowid DESC")]

    def enquiry(self,token):
        r=self.db.execute("SELECT * FROM enquiries WHERE id=?",(token["id"],)).fetchone()
        require(r and token["rev"]==r["rev"],"这份询价已被更新或转成项目，请刷新后核对",409)
        return json.loads(r["body"])

    def intake(self,values,token=None,uploads=None):
        old=self.enquiry(token) if token else {}
        pid=token["id"] if token else secrets.token_hex(8)
        limits=dict(title=32,venue=56,client=40,notes=800,goal=40,audience=24,mode=10,day=16,time=8,
                    budget=24,width=16,depth=16,aisle=16,sessions=8,count=8,color=7,priceSource=40)
        # These are unconfirmed form entries in the user's units. No derived prices or auto layout.
        data={k:clean(values.get(k,""),"需求内容",limit,False) for k,limit in limits.items()}
        for purpose in ("photo","plan"):
            raw=(uploads or {}).get(purpose)
            data[purpose]=self.upload(pid,purpose,raw,new=True)["key"] if raw else (
                "" if values.get("remove-"+purpose) else old.get(purpose,""))
        require(any(data.get(k) for k in ("title","notes","venue","client","goal","audience","photo","plan","count","day","width","budget")),
                "请先记录客户原话、场地或活动资料")
        rev=1+token["rev"] if token else 1
        self.db.execute("INSERT OR REPLACE INTO enquiries VALUES(?,?,?,?)",(pid,rev,now(),dump(data)))
        return dict(id=pid,rev=rev)

    def create(self,job,demo=False,pid=None,uploads=None,rate_source=None,enquiry=None,remove=()):
        if enquiry:
            body=self.enquiry(enquiry)
            pid=enquiry["id"]
            for k in ("photo","plan"):
                if body.get(k) and k not in remove:
                    job["info"][k]=body[k]
        pid=pid or secrets.token_hex(8)
        if rate_source:
            base=self.read(rate_source["id"],rev=rate_source["rev"])
            # Copy just the standard price book, never another client's photos,
            # custom charges, statement, project-specific reuse or approvals.
            project=json.loads(base["draft"])
            job["prices"]={k:dict(r,once=False) for k,r in project["prices"].items()}
        if uploads:
            for purpose,data in uploads.items():
                require(purpose in ("plan","photo"),"只支持照片或平面底图")
                job["info"][purpose]=self.upload(pid,purpose,data,new=True)["key"]
        job=check_job(job)
        self.check_files(pid,job)
        self.db.execute("INSERT INTO projects(id,rev,live,draft,demo,modified) VALUES(?,1,0,?,?,?)",
                        (pid,dump(job),int(demo),now()))
        if enquiry:
            self.db.execute("DELETE FROM enquiries WHERE id=?",(pid,))
        self.event(pid,"建立样例项目" if demo else "从点位清单建立施工单" if job["info"]["mode"]=="site" else "新建独立印单" if job["info"]["mode"]=="press" else
                   "从询价建立活动，生成布置、物料和报价" if enquiry else "新建活动，生成布置、物料和报价")
        if rate_source:
            self.event(pid,"已沿用本机项目的物料价格表，运输、搭撤及复用条件需另核")
        return pid

    def archive(self,pid,rev):
        row=self.read(pid)
        require(row["rev"]==rev,"项目已更改，请刷新",409)
        value=int(not row["archived"])
        self.db.execute("UPDATE projects SET archived=?,rev=rev+1 WHERE id=?",(value,pid))
        self.event(pid,"归档并关闭打卡" if value else "恢复项目")

    def file(self,pid,key,purpose=None):
        if key in ("a.png","b.png","hall.jpg","seating.jpg") and purpose in (None,"photo","concept"):
            return ("image/png" if key.endswith(".png") else "image/jpeg"), (ROOT/"demo"/key).read_bytes()
        row=self.db.execute("SELECT mime,body FROM assets WHERE pid=? AND k=? AND purpose=?",(pid,key,purpose)).fetchone()
        require(row,"找不到本项目文件，请重新选择",404)
        return row["mime"],row["body"]

    def save_asset(self,pid,data,purpose,mime):
        key=image_digest(data)
        self.db.execute("INSERT OR IGNORE INTO assets VALUES(?,?,?,?,?)",(pid,key,purpose,mime,data))
        return key

    def upload(self,pid,purpose,data,new=False):
        if not new:
            self.read(pid)
        require(purpose in ("photo","plan","ref","design"),"未知文件类型")
        require(0<len(data)<=24576000,"单个文件须在 24 MB 内")
        if purpose=="design":
            if data.startswith(b"%PDF-"):
                mime="application/pdf"
            else:
                im=get_image(data)
                require(im.format in ("PNG","JPEG",None),"稿件请用 PNG 或 JPG")
                mime="image/png" if data.startswith(b"\x89PNG") else "image/jpeg"
            key=self.save_asset(pid,data,purpose,mime)
            return dict(key=key)
        fmt="PNG" if purpose=="plan" else "JPEG"
        data,sz=clean_image(data,2000,fmt)
        key=self.save_asset(pid,data,purpose,"image/"+fmt.lower())
        return dict(key=key,width=sz[0],height=sz[1])

    def design(self,pid,key):
        return self.file(pid,key,"design")[1] if key else None

    def check_files(self,pid,job):
        i=job["info"]
        if i["photo"]:
            self.file(pid,i["photo"],"photo")
        if i["plan"]:
            im = get_image(self.file(pid,i["plan"],"plan")[1])
            require(abs(im.width/im.height*i["depth"]/i["width"]-1)<=.025,
                    "底图比例与场地净尺寸不符。请裁掉白边，按净区宽深重传，或移除底图。")
        for p in job["points"]+job.get("batches",[]):
            if p.get("ref"):
                self.file(pid,p["ref"],"ref")
            if a:=p.get("art"):
                try:
                    if a["source"]:
                        # Exercise composition as well as the format checks before saving.
                        raw=self.design(pid,a["source"])
                        result,_=get_press(job,p,raw)
                        render_pdf(result,320,True)
                except Reject as e:
                    raise Reject(f"{print_code(p)}  {e}") from e
                except Exception as e:
                    raise Reject(f"{print_code(p)}  合成校样失败，请重新导出单页稿。") from e

    def save(self,pid,rev,raw,reason,sheet_change=False):
        r=self.read(pid,rev=rev)
        job=check_job(raw)
        old=json.loads(r["draft"])
        require(order_type(old)==order_type(job),"独立印单、施工单与活动不能互相覆盖")
        from tender import unchanged
        unchanged(old,job)
        dropped=detach_old_references(old,job)
        if job.get("schedule"):
            for left,right,pt in zip(old["schedule"]["rows"],job["schedule"]["rows"],job["points"],strict=True):
                if not sheet_change:
                    require(all(right[k]==left.get(k,"") for k in ("sheet","linked","quality")),"请通过印前核对更新图稿")
                if left["option"]!=right["option"] and pt["ref"]:
                    pt["ref"]="";dropped.append(pt["id"])
                if right["sheet"] and (not pt["ref"] or pt["ref"]!=right["linked"]):
                    for k in ("sheet","linked","quality"):right[k]=""
                elif right["sheet"]:
                    self.design(pid,right["sheet"])
        self.check_files(pid,job)
        if fingerprint(job)==fingerprint(old):
            return
        msg=clean(reason,"修改说明",100)
        audit=json.loads(r["audit"])
        if audit and not audit.get("stale") and quote_csv(job)!=quote_csv(old):
            # Store the original line differences, never the imported signed file.
            audit={"stale":True,"at":audit.get("at"),"trigger":quote_differences(old,job)}
        if not r["live"] and self.instructions(pid,0) and any(job["info"][k]!=old["info"][k] for k in ("day","time","venue")):
            self.db.execute("DELETE FROM handover WHERE pid=? AND version=0",(pid,))
            self.event(pid,"地点或时间已变，原草稿交底已清空，请重新填写进撤场安排")
        self.db.execute("UPDATE projects SET rev=rev+1, draft=?, modified=?, audit=? WHERE id=?",
                        (dump(job),now(),dump(audit),pid))
        self.event(pid, "草稿 · "+msg)
        if dropped:
            self.event(pid,"换稿或场地变化，旧现场对照图已解除关联 · "+"、".join(dropped))

    def audit(self,pid,rev,issues):
        row=self.read(pid,rev=rev)
        require(order_type(json.loads(row["draft"]))=="event","该单无需核价")
        require(issues is None or type(issues)==int and 0<=issues<=100000,"核对结果无效")
        obj={} if issues is None else dict(issues=issues,at=now())
        self.db.execute("UPDATE projects SET audit=?,rev=rev+1 WHERE id=?",(dump(obj),pid))
        self.event(pid,("撤销外部对照，改用本版核算单" if issues is None else f"本机核对报价，{issues} 处差异，未存回签单"))

    def tasks(self,pid,v):
        if not v:
            return {}
        last=self.db.execute("""SELECT seq,code,status,data,photo FROM samples WHERE seq IN
          (SELECT max(seq) FROM samples WHERE pid=? AND version=? GROUP BY code)""",(pid,v))
        return {r["code"]:dict(json.loads(r["data"]),status=r["status"],seq=r["seq"],photo=r["photo"]) for r in last}

    def events(self,pid):
        return [dict(r) for r in self.db.execute("SELECT created,message FROM events WHERE pid=? ORDER BY seq DESC LIMIT 60",(pid,))]

    def receipts(self,pid,v):
        if not v:
            return {}
        rows=self.db.execute("""SELECT seq,code,body FROM receipts WHERE seq IN
              (SELECT max(seq) FROM receipts WHERE pid=? AND version=? GROUP BY code)""",(pid,v))
        return {r["code"]:dict(json.loads(r["body"]),seq=r["seq"]) for r in rows}

    def receipt_history(self,pid,code):
        return [dict(json.loads(r["body"]),version=r["version"],seq=r["seq"]) for r in self.db.execute(
                "SELECT * FROM receipts WHERE pid=? AND code=? ORDER BY seq DESC",(pid,code))]

    def receive(self,pid,v,code,seq,qty,by,note,correction=False):
        self.read(pid,version=v)
        p=get_item(self.job(pid,v),code)
        require(p["kind"]=="batch","仅批次物料可以登记收货")
        last=self.receipts(pid,v).get(code,{})
        require(seq==last.get("seq",0),"到货数量已被更新，请刷新后核实是否已入账",409)
        actor=clean(by,"经手人",20)
        note=clean(note,"收货依据或更正原因",120)
        require(type(correction) is bool,"请核实收货方式")
        previous=last.get("total",0)
        n=integer(qty,"份数",0 if correction else 1,10000000)
        total=n if correction else previous+n
        require(total!=previous and total<=10000000,"请核对实收数量")
        entry=dict(total=total,delta=total-previous,by=actor,at=now(),note=note,correction=correction)
        self.db.execute("INSERT INTO receipts(pid,version,code,body) VALUES(?,?,?,?)",(pid,v,code,dump(entry)))
        self.event(pid,f"V{v} · {code} {actor} "+("更正" if correction else "收货")+f"后共 {total} / {p['qty']} 份")

    def instructions(self,pid,v):
        row=self.db.execute("SELECT body,updated FROM handover WHERE pid=? AND version=?",(pid,v)).fetchone()
        return dict(json.loads(row[0]),updated=row[1]) if row else {}

    def coordinate(self,pid,rev,version,content):
        row=self.read(pid,rev=rev)
        require(version==row["live"],"已改版，请重新核对现场安排",409)
        i=self.job(pid,version)["info"]
        data={k:clean(content.get(k,""),label,limit,False) for k,label,limit in
              (("arrive","进场时间",16),("leave","撤场时间",16),("gate","卸货与集合地点",50),
               ("contact","现场负责人",22),("note","现场注意事项",160))}
        start=dt.datetime.fromisoformat(i["day"]+"T"+i["time"]) if i["day"] and i["time"] else None
        try:
            for key in ("arrive","leave"):
                if data[key]:
                    data[key]=dt.datetime.strptime(data[key],"%Y-%m-%dT%H:%M").isoformat(timespec="minutes")
        except ValueError:
            raise Reject("请核对进撤场的日期与时间")
        if start and data["arrive"]:
            require(dt.datetime.fromisoformat(data["arrive"])<=start,"进场时间晚于开场，请重新核对")
        if start and data["leave"]:
            require(dt.datetime.fromisoformat(data["leave"])>=start,"撤场时间早于开场，请重新核对")
        if data["arrive"] and data["leave"]:
            require(data["arrive"]<data["leave"],"撤场时间须在进场之后")
        if not any(data.values()):
            self.db.execute("DELETE FROM handover WHERE pid=? AND version=?",(pid,version))
        else:
            self.db.execute("INSERT OR REPLACE INTO handover VALUES(?,?,?,?)",(pid,version,now(),dump(data)))
        self.db.execute("UPDATE projects SET rev=rev+1 WHERE id=?",(pid,))
        self.event(pid, ("更新" if any(data.values()) else "清空")+"现场交底 · "+version_name(version))

    def snapshot(self,pid):
        row=self.read(pid)
        job=json.loads(row["draft"])
        v=row["live"]
        live=self.job(pid,v) if v else None
        pending=not live or fingerprint(live)!=fingerprint(job)
        versions=[dict(version=r["version"],by=r["byname"],created=r["created"],note=r["note"],delta=json.loads(r["delta"]))
                  for r in self.db.execute("SELECT * FROM releases WHERE pid=? ORDER BY version DESC",(pid,))]
        from tender import audit
        return dict(id=pid,rev=row["rev"],version=v,demo=bool(row["demo"]),pending=pending,job=job,bill=bill(job),
                    scheduleAudit=audit(job) if "schedule" in job else None,
                    execution=live,delta=changes(live,job),warnings=warnings(job,live),reminders=reminders(job),explain=explain(job),
                    autoText=explain(job,False),audit=json.loads(row["audit"]),tasks=self.tasks(pid,v),events=self.events(pid),
                    versions=versions,projects=self.projects(),enquiries=self.enquiries(),receipts=self.receipts(pid,v),
                    handover=self.instructions(pid,v),fields=COST_FIELDS,states=LABELS,kindLabels={k:t[1] for k,t in TYPES.items()})

    def publish(self,pid,rev,who,note,confirm):
        r=self.read(pid,rev=rev)
        old=r["live"]
        job=json.loads(r["draft"])
        base=self.job(pid,old) if old else None
        require(not base or fingerprint(job)!=fingerprint(base),"当前已是执行版")
        require(confirm is True,"请核对现场尺寸、客户确认和印前校样")
        who=clean(who,"确认人",20)
        note=clean(note,"确认依据",160)
        issues=warnings(job,base)
        require(not issues, " · ".join(issues))
        audit=json.loads(r["audit"])
        require(not audit.get("issues") and not audit.get("stale"),"对照报价有差异或已过期，请重新核对或明确改用系统报价")
        self.check_files(pid,job)
        # The PDF preflight uses the exact same path as production.
        for code,p in press_assets(job):
            get_press(job,p,self.design(pid,p["art"]["source"]),f"V{old+1}")
        diff=changes(base,job)
        current=old+1
        self.db.execute("INSERT INTO releases(pid,version,job,byname,created,delta,note) VALUES(?,?,?,?,?,?,?)",
                        (pid,current,dump(job),who,now(),dump(diff),note))
        self.db.execute("UPDATE projects SET live=?,rev=rev+1,modified=? WHERE id=?",(current,now(),pid))
        if not base or all(base["info"][k]==job["info"][k] for k in ("venue","day","time")):
            self.db.execute("INSERT INTO handover SELECT pid,?,updated,body FROM handover WHERE pid=? AND version=?",(current,pid,old))
        elif self.instructions(pid,old):
            self.event(pid,"地点或时间已变，旧版交底未沿用，请重新填写进撤场安排")
        for code,t in self.tasks(pid,old).items():
            if code in diff["keep"]:
                t["fromVersion"]=old
                self._record(pid,current,code,t)
        for code,t in self.receipts(pid,old).items():
            if code in diff["keepReceipts"]:
                t.pop("seq")
                t.update(fromVersion=old,delta=0)
                self.db.execute("INSERT INTO receipts(pid,version,code,body) VALUES(?,?,?,?)",(pid,current,code,dump(t)))
        self.event(pid,f"{who} 确认执行版 V{current} · 新增 {len(diff['added'])}，变更 {len(diff['changed'])}，撤销 {len(diff['removed'])}")
        return current

    def brief(self,pid,v):
        self.read(pid,version=v)
        job=self.job(pid,v)
        require(job["points"],"独立印单无需现场打卡")
        i=job["info"]
        return dict(id=pid,version=v,historical=job.get("schedule",{}).get("archive",False),info={k:i[k] for k in ("title","venue","day","time","width","depth","zones","aisle","mode") if k in i},
                    points=[safe_view(p,job) for p in job["points"]],states=LABELS,
                    tasks={k:public_task(t) for k,t in self.tasks(pid,v).items()},handover=self.instructions(pid,v))

    def reference(self,pid,job,point):
        if not has_reference(job,point):
            return None
        if point["ref"]:
            return flat(get_image(self.file(pid,point["ref"],"ref")[1]))
        if a:=point.get("art"):
            result,_=get_press(job,point,self.design(pid,a["source"]))
            return render_pdf(result,820,True)
        return None

    def _record(self,pid,v,code,t):
        data={k:value for k,value in t.items() if k not in ("seq","status","photo")}
        self.db.execute("INSERT INTO samples(pid,version,code,status,photo,data) VALUES(?,?,?,?,?,?)",
                        (pid,v,code,t["status"],t.get("photo",""),dump(data)))

    def history(self,pid,code):
        return [dict(json.loads(r["data"]),version=r["version"],seq=r["seq"],photo=r["photo"],status=r["status"])
                for r in self.db.execute("SELECT * FROM samples WHERE pid=? AND code=? ORDER BY seq DESC LIMIT 100",(pid,code))]

    def check_target(self,pid,v,code,seq):
        self.read(pid,version=v)
        p=get_point(self.job(pid,v),code)
        t=self.tasks(pid,v).get(code,{})
        require(t.get("seq",0)==seq,"已有新的打卡或验收记录，请刷新查看，不会覆盖他人提交。",409)
        return p,t

    def ack(self,pid,v,attempt,signature=None):
        self.read(pid,version=v)
        require(isinstance(attempt,str) and re.fullmatch(r"[0-9a-f]{32}",attempt),"打卡回执编号无效")
        row=self.db.execute("SELECT * FROM punch_ack WHERE pid=? AND version=? AND attempt=?",(pid,v,attempt)).fetchone()
        if not row:
            return None
        require(signature is None or signature==row["signature"],"此回执已用于另一条提交，请重新选择点位",409)
        return dict(code=row["code"],status=row["status"],retrieved=True)

    def record_ack(self,pid,v,attempt,code,signature,status):
        self.db.execute("INSERT INTO punch_ack VALUES(?,?,?,?,?,?)",(pid,v,attempt,code,signature,status))

    def inspect(self,pid,v,code,seq,raw):
        p,t=self.check_target(pid,v,code,seq)
        require(t.get("status")!="approved","该点位已验收，需要负责人先退回")
        raw,size=clean_image(raw,1800)
        ref=self.reference(pid,self.job(pid,v),p)
        a=p.get("art",{})
        expected=p.get("expected") or (a.get("text","") if ref else "")
        hints=compare(raw,ref,expected,a.get("arrow","") if ref and not a.get("source") and not p["ref"] else "")
        if not ref and a:
            hints["hints"].append("外部提供的画面未附实物参考，请核对到货、文字与安装方向")
        return raw,hints

    def submit(self,pid,v,code,seq,worker,note,raw=None,analysis=None):
        p,t=self.check_target(pid,v,code,seq)
        require(t.get("status")!="approved","该点位已验收，需要负责人先退回")
        worker=clean(worker,"姓名或工号",22)
        note=clean(note,"现场说明",160,raw is None)
        entry=dict(worker=worker,when=now(),note=note)
        if raw is not None:
            key=image_digest(raw)
            other=self.db.execute("SELECT code FROM samples WHERE pid=? AND version=? AND photo=? AND code<>? LIMIT 1",
                                  (pid,v,key,code)).fetchone()
            if other:
                raise Reject("这张照片已用于 "+other["code"]+"，请按当前点位重新拍摄")
            if key==t.get("photo") and t.get("status")=="redo":
                raise Reject("请拍摄整改后的新照片")
            entry.update(analysis)
            entry["photo"]=self.save_asset(pid,raw,"evidence","image/jpeg")
        else:
            entry.update(status="issue",hints=["现场报告缺料或受阻，请负责人跟进"])
        self._record(pid,v,code,entry)
        self.event(pid,f"{code} · {worker} "+("提交照片" if raw else "报告受阻")+"，"+LABELS[entry["status"]])
        return entry

    def review(self,pid,v,code,seq,by,decision,reason):
        p,t=self.check_target(pid,v,code,seq)
        require(t and decision in ("approved","redo"),"请先查看现场打卡")
        require(t["status"]!=decision,"这次复核已记录",409)
        if decision=="approved":
            require(not self.job(pid,v).get("schedule",{}).get("archive"),"历史资料不能替代现场验收。请保留待核状态。")
            require(t.get("photo") and t["status"] in ("review","suspect"),"请取得新的现场照片再验收")
        by=clean(by,"复核人",22)
        reason=clean(reason,"返工原因或人工确认依据",160,decision=="redo" or t["status"]=="suspect")
        t.update(status=decision,decision=reason,reviewer=by,checked=now())
        self._record(pid,v,code,t)
        self.event(pid,f"{code} · {by} "+("验收通过" if decision=="approved" else "要求返工")+" "+reason)
