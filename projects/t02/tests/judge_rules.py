"""Local sandbox probes. Only fictional profiles, photos and integers."""

import sys, json, base64, io
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import meals as m
from campus import Refusal


def act(s, role, op, **kw):
    m.transition(s, role, dict(op=op, **kw))
    m.invariant(s)


def denied(fn):
    try:
        fn()
    except (Refusal, ValueError):
        return True
    return False


buf = io.BytesIO()
Image.new("RGB", (100, 100), "orange").save(buf, "JPEG")
img = "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode()


def ready(mode="楼下自取", privacy="常规", sign=True):
    s = m.start()
    s["settings"]["privacy"] = privacy
    t = dict(s["settings"], dish="鸡腿饭", backup="不替换", mode=mode)
    a = m.campus(s, t)[0]
    s["order"] = dict(
        id="probe",
        terms=t,
        peer=a["id"],
        phase="offer",
        candidate=a,
        quote=dict(cost=14, fee=3, eta=15, item="鸡腿饭"),
        ratings={},
        ledger=[],
        log=[],
        wire=[],
        held=0,
        returned=0,
        paid=0,
        offered=m.now(),
    )
    act(s, "helper", "yes")
    if sign:
        act(s, "owner", "agree", lock=2500, share=privacy, mode=mode, version="probe")
    return s


def buy(s):
    act(s, "helper", "buy", item="鸡腿饭", cost=1425, image=img)


def deliver(s):
    buy(s)
    act(s, "helper", "near")
    act(s, "helper", "drop", image=img)


def probe():
    data = {}
    s = ready()
    if not denied(lambda: act(s, "owner", "issue", reason="其他", refund=100)):
        if not denied(lambda: act(s, "helper", "counter", refund=0)):
            denied(lambda: act(s, "owner", "resolve", refund=0))
    data["paidWithoutReceipt"] = s["order"]["paid"]
    s = ready()
    deliver(s)
    data["pickupLog"] = s["order"]["log"][-1]["text"]
    s = ready()
    buy(s)
    act(s, "helper", "near")
    act(s, "owner", "issue", reason="金额有误", refund=20)
    data["disputeAddress"] = m.address(s, "helper")
    return data


if __name__ == "__main__":
    p = probe()
    print(p)
    (ROOT / "evidence" / "judge" / ("rules-" + sys.argv[1] + ".json")).write_text(
        json.dumps(p, ensure_ascii=False, indent=2), "utf8"
    )
