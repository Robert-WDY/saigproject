"""Regression of four phrasings after observation, including two from the same tester."""

from loop_blind import cases
from proof import verify
from meal_retest import Client
from pathlib import Path
import sys, json


def exercise(j, result):
    a = Client()
    v = a.go("new")
    if j == 3:
        m = v["settings"]
        a.go(
            "settings",
            **{
                **m,
                "mode": "公共点自取",
                "privacy": "严格",
                "single": 50,
                "daily": 100,
            },
        )
    a.go("talk", text=cases[j])
    o = a.wait()
    t = o.get("terms", {})
    q = o.get("quote", {})
    result.update(
        phase=o.get("phase"),
        terms=t,
        quote=q,
        address=a.v["address"],
        wire=o.get("wire", []),
        last=o["log"][-1]["text"],
        options=o.get("options"),
    )
    assert result["address"].replace(" · ", "") == (
        "图书馆南门" if j == 0 else "图书馆东门"
    )
    assert o.get("options")
    assert o["phase"] == ("compare" if j == 3 else "offer")
    assert not o["held"] and not o.get("agreed")
    if j in (1, 2):
        assert (
            t["shop"] == "东门驿站"
            and t["mode"] == "当面交"
            and t["dish"] == "2件小包裹"
            and t["budget"] == 0
            and t["tip"] == 3
            and t["minutes"] == 25
        )
    elif j == 0:
        assert (
            t["budget"] == 16
            and t["tip"] == 3
            and t["minutes"] <= 40
            and "香菜" in t["avoid"]
        )
    else:
        assert t["tip"] + t["budget"] <= 20 and t["backup"] == "不替换"
        assert not o.get("offered")
    for w in o["wire"] + o.get("receipts", []):
        assert verify(w) == o["id"]
        text = json.dumps(w["req"], ensure_ascii=False)
        assert not any(
            s in text
            for s in [
                "图书馆",
                "赶小组",
                "别告诉别人",
                "泄露",
                "隐私保护：不透露",
                "课表",
                "楼层",
                "住哪",
                "住址",
                "建筑",
                "电话",
                "12:40",
            ]
        )
        x = w["res"]["result"]["task"]["status"]["message"]["parts"][1]["data"]
        if x["action"] == "recommend":
            assert not any(
                z in x["say"] for z in ["就按", "辛苦啦", "麻烦", "已确认", "就这么"]
            )
            if j == 3:
                assert "仅供比价" in x["say"]
    assert q["eta"] == min(x["eta"] for x in result["options"])
    if j == 3:
        pick = o["options"][-1]["id"]
        assert a.go("requestOne", peer=pick)["peer"] == pick
        assert len(a.v["order"]["options"]) == 1
    end = a.go("cancel")
    assert end["balance"] == 10000
    result.update(cancellation=end["order"]["notifications"], held=end["order"]["held"])
    assert len(result["cancellation"]) == (1 if j == 3 else len(o["options"]))
    for w in result["cancellation"]:
        assert verify(w) == o["id"]


def run(tag):
    assert tag.isalnum()
    rows = []
    for i, x in enumerate(cases):
        row = dict(utterance=x)
        try:
            exercise(i, row)
        except Exception as ex:
            row["error"] = (
                type(ex).__name__
                + " at line "
                + str(__import__("traceback").extract_tb(ex.__traceback__)[-1].lineno)
            )
            if isinstance(ex, AssertionError):
                row["error"] += str(ex)[:140]
        rows.append(row)
        print(
            i,
            row.get("error", "OK"),
            row.get("address"),
            row.get("phase"),
            row.get("last"),
            flush=True,
        )
        (
            Path(__file__).resolve().parents[1] / "evidence" / "loop" / (tag + ".json")
        ).write_text(json.dumps(rows, ensure_ascii=False, indent=2), "utf8")
    return not any(x.get("error") for x in rows)


if __name__ == "__main__":
    sys.exit(0 if run(sys.argv[1]) else 1)
