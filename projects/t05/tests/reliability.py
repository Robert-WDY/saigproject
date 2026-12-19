"""Simulate two different Wi-Fi failures and ambiguous Chinese intake using disposable examples."""
from pathlib import Path
import datetime,sys,tempfile,json,urllib.request
from playwright.sync_api import sync_playwright,expect
from flow import ROOT,App,fill,click,wait,connect
from studio import parse_brief

def interpret():
    cases=[
     ("导视 600×1600 毫米，14个摊位，场地20×14米，6人天",dict(width=20000,depth=14000,count=14,mode="market"),[],0),
     ("甲厅16×12米，乙厅 20×14m，36人",dict(count=36),["width","depth"],1),
     ("周末活动 12 个摊，16个摊，预算七千二",dict(mode="market"),["count","budget"],2),
     ("搭建6人天，台卡 297×210 毫米，折页400份",{},["count","mode","width","depth"],0),
     ("场地20000×14000mm，12摊再加4摊，预算7200",dict(count=16,width=20000,depth=14000,budget="7200"),[],0),
     ("12月22日进场，12月23日开幕，8点布置，10点开幕",dict(time="10:00"),["day"],1),
     ("2026-02-30 8点布置，9点签到",{},["day","time"],2),
     ("主要来宾：亲子家庭，活动目的：让大家逛遍市集，预算7000，预算8000",dict(audience="亲子家庭",goal="让大家逛遍市集"),["budget"],1),
     ("下周六下午两点半，市集再加四个摊位，预算七千二百元",dict(count=16,time="14:30",budget="7200"),[],0),
     ("下周帮我办场活动，先给个报价",{},["budget","day","count","venue","time","width"],0)]
    for phrase,must,missing,questions in cases:
        outcome=parse_brief(phrase,12,True)
        assert all(outcome["facts"].get(k)==v for k,v in must.items()),(phrase,outcome)
        assert all(k not in outcome["facts"] for k in missing),(phrase,outcome)
        assert len(outcome["questions"])>=questions,(phrase,outcome)
    return len(cases)

def weak_signals():
    results=[]
    with tempfile.TemporaryDirectory() as folder,sync_playwright() as pw:
        app=App(Path(folder)/"local.sqlite3")
        errors=[]
        worker=pw.chromium.launch(args=["--no-proxy-server"])
        try:
            app.launch("127.0.0.1",0,True)
            with connect(app.path,True) as s:
                s.publish("market",1,"本机测试","弱网演练",True)
            qr=app.grant("market",1,"127.0.0.1")
            phone=worker.new_page(locale="zh-CN",viewport=dict(width=375,height=812),is_mobile=True,has_touch=True)
            phone.on("pageerror",lambda err:errors.append(str(err)))
            phone.goto(qr["url"]);fill(phone,"worker","甲组");click(phone,"setPerson")
            def submit(code,photo,arrived,reload=False):
                def fail(route):
                    if arrived:
                        answer=route.fetch(timeout=20000)
                        assert answer.ok,(answer.status,answer.text()[:100])
                    route.abort("failed")
                phone.route("**/crew-api/punch",fail,times=1)
                with phone.expect_file_chooser(timeout=6000) as fc:
                    phone.locator(f'#cards [data-action=shoot][data-code="{code}"]').click()
                fc.value.set_files(ROOT/"output/examples/现场演练"/photo)
                wait(phone,"未收到回执")
                assert "已提交，等待验收" not in phone.locator("#toast").inner_text()
                with connect(app.path) as s:
                    entries=s.history("market",code)
                    assert len(entries)==int(arrived),(code,entries)
                assert phone.evaluate("JSON.stringify(sessionStorage).length")<600
                if reload:phone.reload()
                else:click(phone,"retry")
                expect(phone.locator("#toast")).to_contain_text("已找回提交回执" if arrived else "已提交",timeout=15000)
                with connect(app.path) as s:
                    assert len(s.history("market",code))==1
                    assert s.tasks("market",1)[code]["status"] in ("suspect","review")
                    assert s.db.execute("SELECT COUNT(*) FROM punch_ack WHERE code=?",(code,)).fetchone()[0]==1
                results.append(dict(code=code,deliveredBeforeDisconnect=arrived,reload=reload,writes=1))
            submit("D01","D01-改正.jpg",False)
            submit("B01","D01-反向.jpg",True)
            submit("B02","D01-缺字.jpg",True,True)
            assert not errors,errors
        finally:
            worker.close();app.close()
    return results
if __name__=="__main__":
    output=dict(at=datetime.datetime.now().astimezone().isoformat(),phrases=interpret(),mobile=weak_signals(),
      note="浏览器针对三个请求分别模拟发送前断网、落库后丢回执、落库后丢回执并刷新。未送达照片仅保留在原页面的内存，关闭页面前请先重试。未使用真实手机或工地网络。")
    print(output)
    if "--save" in sys.argv:
        (ROOT/"evidence/可靠性.json").write_text(json.dumps(output,ensure_ascii=False,indent=2),"utf8")
