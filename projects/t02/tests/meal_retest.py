"""Targeted regression only, after seeing the four independent pilot attempts."""

from pathlib import Path
import json, httpx, sys, time
from proof import verify

OUT = Path(__file__).resolve().parents[1] / "evidence" / "meal" / "integrated"
OUT.mkdir(parents=True, exist_ok=True)
URL = "https://projects.wuduoyi.cn/t02/api/meal"
cases = [
    "中午有同学顺路从二食堂带份番茄炒蛋盖饭到三教一楼大厅吗？不要葱，12点20前要到，饭钱最多15块，卖完了先问我，别直接换别的。",
    "中午十二点半前能帮我带份不辣、不放香菜的鸡腿饭到图书馆东门吗？饭钱加跑腿费最多18分，到了在这儿喊我就行，我不想留手机号。",
    "一食堂带一份番茄炒蛋盖饭，6栋楼下我自取，十二点二十左右到就行，跑腿给3分。",
    "我12点半要开组会，能帮我从二食堂带一份不辣的番茄炒蛋饭到东区6号楼楼下吗？12:20前得拿到，饭钱最多12，跑腿最多3，一共别超15分。",
]


class Client:
    def __init__(self):
        self.c = httpx.Client(timeout=35, trust_env=False)
        self.token = ""
        self.rev = 0

    def go(self, op, expect=200, **data):
        r = self.c.post(
            URL,
            headers={"Authorization": "Bearer " + self.token} if self.token else {},
            json={"op": op, "rev": self.rev, **data},
        )
        if op == "state" and r.status_code == 503:
            r = self.c.post(
                URL,
                headers={"Authorization": "Bearer " + self.token},
                json={"op": "state", "rev": self.rev},
            )
        v = r.json()
        assert r.status_code == expect, (op, r.status_code, v.get("error"))
        if expect != 200:
            return
        self.token = v.pop("token", self.token)
        if not v.get("same"):
            self.v = v
            self.rev = v.get("rev")
        return self.v

    def wait(self):
        for _ in range(90):
            o = self.go("state")["order"]
            if o.get("phase") != "talk":
                return o
            time.sleep(1.25)
        raise TimeoutError()

    def join(self, t):
        self.token = t
        return self.go("join")


def validate(i):
    a = Client()
    b = Client()
    cfg = a.go("new")["settings"]
    if i == 0:
        cfg.update(
            shop="二食堂",
            avoid="不要葱",
            building=3,
            floor=1,
            minutes=20,
            budget=15,
            mode="当面交",
        )
    if i == 1:
        cfg.update(
            privacy="严格",
            avoid="不辣、不放香菜",
            point="门外长椅",
            budget=15,
            tip=3,
            mode="当面交",
        )
    a.go("settings", **cfg)
    a.go("talk", text=cases[i])
    o = a.wait()
    print(i, o.get("phase"), o.get("terms"), o.get("quote"), o["log"][-1])
    if i == 3:
        assert (
            o["terms"]["minutes"] == 20
            and o["terms"]["budget"] == 12
            and o["terms"]["tip"] == 3
        )
        assert (
            o["phase"] == "no"
            and o["held"] == 0
            and a.v["balance"] == 10000
            and o["wire"]
        )
        responses = []
        for w in o["wire"]:
            verify(w)
            d = w["res"]["result"]["task"]["status"]["message"]["parts"][1]["data"]
            responses.append(d["action"])
            if w["dest"] == 0:
                assert (
                    d["action"] in ("pass", "counter") and "接受此方案" not in d["say"]
                )
        assert (
            "counter" in responses
            or "pass" in responses
            or all(t == "decline" for t in responses)
        )
        assert "模型暂时不可用" not in o["log"][-1]["text"]
        print("PASS", i, responses)
        (OUT / "retest-3.json").write_text(
            json.dumps(
                dict(scope="synthetic_retest", order=o, passed=True),
                ensure_ascii=False,
                indent=2,
            ),
            "utf8",
        )
        return
    assert o["phase"] == "offer"
    t = o["terms"]
    q = o["quote"]
    assert len({verify(w) for w in o["wire"]}) == 1
    assert not any(
        word in json.dumps(o["wire"], ensure_ascii=False)
        for word in (
            "三教",
            "图书馆",
            "一楼大厅",
            "手机号",
            "6栋",
            "蓝色取餐架",
            "门外长椅",
        )
    )
    if i == 0:
        assert (
            "三教" in a.v["address"]
            and t["backup"] == "不替换"
            and t["budget"] == 15
            and t["minutes"] == 20
            and q["cost"] == 12
        )
    if i == 1:
        assert (
            "东门" in a.v["address"]
            and t["budget"] + q["fee"] <= 18
            and q["cost"] == 14
        )
    if i == 2:
        assert t["mode"] == "楼下自取" and t["minutes"] == 20
    ticket = a.go("ticket")["ticket"]
    h = b.join(ticket)
    other = Client()
    other.token = ticket
    other.go("join", 401)
    f = h["order"]["fit"]
    assert not f["upstairs"] and not h.get("settings")
    a.go("state")
    a.go("switch", 422)
    b.go("yes")
    a.go("state")
    check = dict(
        lock=(t["budget"] + q["fee"]) * 100,
        version=o["id"],
        share=cfg["privacy"],
        mode=t["mode"],
    )
    a.go("agree", 422, **dict(check, lock=5))
    a.go("agree", **check)
    h2 = b.go("state")
    addr = h2["address"]
    assert (
        "层" not in addr
        and "长椅" not in addr
        and "一楼大厅" not in addr
        and "取餐架" not in addr
    )
    if i == 0:
        b.go("sold", 422, item="卖完了先问我，别直接换别的", cost=800)
        b.go("sold", item="土豆烧肉饭", cost=1300)
        b.go("substitute", 422, item="土豆烧肉饭")
        b.go("buy", 422, item="土豆烧肉饭", cost=1300)
        a.go("state")
        a.go("substitute", item="土豆烧肉饭")
        b.go("state")
        assert b.v["order"]["quote"]["item"] == "土豆烧肉饭"
    b.go("empty")
    end = a.go("state")
    assert (
        end["balance"] == 10000
        and b.v["profile"]["cool"] == 0
        and not end["order"]["held"]
    )
    d = dict(
        text=cases[i],
        settings=cfg,
        wire=o["wire"],
        terms=t,
        quote=q,
        fit=f,
        before=h["address"],
        after=addr,
        log=end["order"]["log"],
        balance=end["balance"],
        passed=True,
        scope="synthetic_retest",
    )
    (OUT / f"retest-{i}.json").write_text(
        json.dumps(d, ensure_ascii=False, indent=2), "utf8"
    )
    print("PASS", i, addr)


if __name__ == "__main__":
    for i in sys.argv[1:] or [0, 1, 2, 3]:
        validate(int(i))
