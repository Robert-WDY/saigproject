"""Exercise the real HTTP/photo/storage pipeline with one local synthetic crew."""
from pathlib import Path
import base64,io,sys,json,threading,tempfile,statistics,math,secrets,time,datetime,random,hashlib
from concurrent.futures import ThreadPoolExecutor
from urllib.request import build_opener,ProxyHandler,Request
from urllib.error import HTTPError
ROOT=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(ROOT),str(ROOT/".deps")]
from PIL import Image,ImageDraw,ImageFont
from server import App,host_ips
from studio import site_order
from records import connect

def synthetic(n,word=None):
    # A unique, moderately textured placard. No customer photo or outside data.
    noise=Image.frombytes("L",(570,380),random.Random(7180+n).randbytes(570*380))
    canvas=noise.point(lambda px:78+px*.39).resize((1500,1000)).convert("RGB")
    pen=ImageDraw.Draw(canvas)
    pen.rectangle((110,210,1390,790),fill="#2a4751")
    pen.text((260,340),"入口 "+str(n+1).zfill(2) if word is None else word,font=ImageFont.truetype(str(ROOT/"demo/sc760.ttf"),210),fill="white")
    blob=io.BytesIO()
    canvas.save(blob,"JPEG",quality=91)
    return blob.getvalue()

def simulate(app,ip,photos,text_count,refs=None,labels=None):
    tasks=[dict(id=f"E{k+1:02d}",name="入口" if k<text_count else "物料桌",location=f"东区第{k+1}位",team="施工组",
                expected=("入口 "+str(k+1).zfill(2)) if k<text_count else "") for k in range(len(photos))]
    job=site_order(dict(title="临时安装演练",venue="模拟展区",day="2027-01-01",time="10:00"),tasks)
    with connect(app.path,True) as s:
        pid=s.create(job)
        if refs:
            for n,point in enumerate(job["points"]):
                point["ref"]=s.upload(pid,"ref",refs[n])["key"]
            s.save(pid,1,job,"附原始对照牌")
        s.publish(pid,2 if refs else 1,"演练负责人","临时点位表",True)
    grant=app.grant(pid,1,ip)
    base,key=grant["url"].split("/crew#")
    def call(path,data=None):
        req=Request(base+"/crew-api/"+path,data=data,headers={"Authorization":"Bearer "+key,"X-Requested-With":"Changji","Content-Type":"application/json","Origin":base})
        op=build_opener(ProxyHandler({}))
        try:
            with op.open(req,timeout=35) as r:return r.status,json.loads(r.read())
        except HTTPError as err:
            return err.code,json.loads(err.read())
    def upload(n):
        start=time.monotonic()
        code=tasks[n]["id"]
        status,reply=call("punch",packets[n])
        duration=time.monotonic()-start
        if status==200:
            assert reply["submitted"]["code"]==code and reply["submitted"]["status"] in ("review","suspect")
            assert reply["tasks"][code]["status"] in ("review","suspect")
        else:
            assert status==503,(code,status,reply.get("error"))
        return dict(index=n,status=status,seconds=duration)
    def simulate_phone(n):
        release.wait(timeout=15)
        return upload(n)
    attempts=[secrets.token_hex(16) for _ in photos]
    packets=[json.dumps(dict(attempt=attempts[n],code=tasks[n]["id"],worker=f"装台{n+1}",note="",issue=False,seq=0,
                             image=base64.b64encode(photo).decode())).encode("utf-8") for n,photo in enumerate(photos)]
    release=threading.Barrier(len(tasks)+1)
    with ThreadPoolExecutor(max_workers=len(tasks)) as group:
        futures=[group.submit(simulate_phone,n) for n in range(len(tasks))]
        origin=time.monotonic()
        release.wait(timeout=15)
        result=[f.result(timeout=40) for f in futures]
    end=time.monotonic()-origin
    delays=sorted(r["seconds"] for r in result)
    retry=[row["index"] for row in result if row["status"]==503]
    if retry:
        with ThreadPoolExecutor(max_workers=3) as group:
            assert all(r["status"]==200 for r in list(group.map(upload,retry)))
    # Replay a previously accepted attempt, then read receipts for every phone.
    assert upload(0)["status"]==200
    for n,code in enumerate(attempts):
        status,reply=call("ack?attempt="+code)
        assert status==200 and reply["submitted"]["code"]==tasks[n]["id"]
    with connect(app.path) as s:
        records=s.tasks(pid,1)
        assert len(records)==len(tasks)
        assert len({r["photo"] for r in records.values()})==len(tasks)
        assert all(r["status"] in ("review","suspect") for r in records.values())
        assert all(len(s.history(pid,k))==1 for k in records)
        recognized=sum(bool(v.get("ocr")) for v in records.values())
        matched=sum(any("识别到「" in hint for hint in v["hints"]) for v in records.values())
        scoring={}
        for n,label in enumerate(labels or []):
            r=records[tasks[n]["id"]]
            flags=scoring.setdefault(label,dict(total=0,flagged=0))
            flags["total"]+=1
            flags["flagged"]+=int(r["status"]=="suspect")
            assert r["worker"]==f"装台{n+1}" and r["photo"]
        assert s.db.execute("SELECT COUNT(*) FROM punch_ack WHERE pid=?",(pid,)).fetchone()[0]==len(tasks)
    app.revoke(pid)
    return dict(points=len(tasks),textTasks=text_count,ocrReturned=recognized,expectedMatches=matched,firstTry=len(tasks)-len(retry),
                retryCount=len(retry),writes=len(records),acknowledgments=len(records),automaticApprovals=0,replayedWrites=0,
                firstWaveS=round(end,3),medianS=round(statistics.median(delays),3),
                p95S=round(delays[math.ceil(.95*len(delays))-1],3),maxS=round(delays[-1],3),
                jpgBytes=sum(map(len,photos)),fixtureSha256=hashlib.sha256(b"".join(photos)).hexdigest(),controlledLabels=scoring)

def main():
    ip=host_ips()[0] if "--lan" in sys.argv else "127.0.0.1"
    images=[synthetic(i) for i in range(32)]
    result=[]
    with tempfile.TemporaryDirectory() as tmp:
        app=App(Path(tmp)/"work.sqlite3")
        try:
            app.launch("127.0.0.1",0,True)
            for n,text in ((32,4),(24,24),(32,32)):
                row=simulate(app,ip,images[:n],text);result.append(row);print(row,flush=True)
            labels=["相同","出口替代入口","缺编号","相同","错编号","缺字"]*4
            variants=[synthetic(n,{"出口替代入口":f"出口 {n+1:02d}","缺编号":"入口","错编号":f"入口 {n+61:02d}","缺字":""}.get(k)) for n,k in enumerate(labels)]
            row=simulate(app,ip,variants,len(variants),images[:24],labels)
            print(row,flush=True)
            result.append(row)
        finally:app.close()
    report={"time":datetime.datetime.now().astimezone().isoformat(),"privateInterface":ip!="127.0.0.1","scenarios":result,
            "scope":"同机并发 HTTP 请求。各点上传独立生成的 1500 × 1000 JPEG。首轮延迟从发起请求计到收到响应，含排队、传图、本地辅助识别与写入，不含拍摄或人工验收。额外重放一个已收请求，再逐一查回执。非实体手机、会场无线或真实文字准确率测试。"}
    dest=ROOT/("evidence" if "--save" in sys.argv else "tmp")/"集中打卡.json"
    dest.parent.mkdir(parents=True,exist_ok=True)
    dest.write_text(json.dumps(report,ensure_ascii=False,indent=2),"utf8")
if __name__=="__main__":main()
