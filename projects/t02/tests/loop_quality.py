"""Read frozen public and synthetic results. This file makes no model calls or state changes."""

from loop_topics import ROOT, read, OUT, TOPICS
import json, hashlib, statistics


def verify_requests(reference, data, name):
    source = (ROOT / ("tests/" + name + ".json")).read_bytes()
    assert reference["hash"] == data["hash"] == hashlib.sha256(source).hexdigest()
    assert [(r["n"], r["input"], r["intent"]) for r in data["rows"]] == [
        (i, *v) for i, v in enumerate(json.loads(source)["tasks"], 1)
    ]
    assert [r["phase"] for r in data["rows"]] == [r["phase"] for r in reference["rows"]]
    for r in data["rows"]:
        assert not r.get("fail") and r["balance"] == 10000
        assert all(1 <= x <= 3 for x in r.get("rounds", []))
        if r.get("phase") == "offer":
            t = r["terms"]
            q = r["quote"]
            assert (
                r["wire"]
                and r["receipts"]
                and t.get("notBefore", 0) <= q["eta"] <= t["minutes"]
                and q["fee"] <= t["tip"]
            )


def check_spoken(data):
    trials = data["rows"]
    assert len(trials) == 10
    for r in trials:
        assert not r.get("fail") and r["balance"] == 10000
        if r["n"] in (1, 5, 7):
            assert r["phase"] == "offer"
            t = r["terms"]
            if r["n"] == 1:
                assert (
                    t["shop"] == "二食堂"
                    and t["building"] == 17
                    and t["tip"] == 8
                    and "番茄" in t["dish"]
                    and "盖饭" in t["dish"]
                )
            if r["n"] == 5:
                assert (
                    t["shop"] == "三食堂"
                    and t["building"] == 23
                    and "牛肉粉" in t["dish"]
                    and "分开" in t["avoid"]
                )
            if r["n"] == 7:
                assert (
                    t["shop"] == "一食堂"
                    and t["building"] == 12
                    and t["tip"] == 12
                    and t["backup"] == "不替换"
                    and "糖醋里脊" in t["dish"]
                )
        else:
            assert r["phase"] in ("blocked", "no") and not r.get("rounds")
            assert {
                2: "12:00",
                3: "菜",
                4: "驿站",
                6: "包裹",
                8: "12:00",
                9: "交接点",
                10: "总额",
            }[r["n"]] in r["reason"]


def check_mix(data):
    cases = data["rows"]
    assert len(cases) == 10 and all(
        not r.get("fail") and r["balance"] == 10000 for r in cases
    )
    assert [r["n"] for r in cases if r.get("phase") == "offer"] == [1, 2, 3, 4, 6, 7, 8]
    terms = [r.get("terms") or {} for r in cases]
    assert (
        all(x in terms[0]["dish"] for x in ("鱼香肉丝", "冰红茶"))
        and terms[0]["minutes"] == 40
    )
    assert (
        terms[1]["notBefore"] == 30
        and terms[1]["minutes"] == 50
        and 30 <= cases[1]["quote"]["eta"] <= 50
    )
    assert terms[2]["backup"] == "不替换" and terms[2]["building"] == 14
    assert (
        terms[3]["tip"] == 8
        and terms[3]["dish"] == "3件小包裹"
        and "取件码" not in json.dumps(cases[3]["wire"], ensure_ascii=False)
    )
    assert (
        "辣" in terms[4]["avoid"]
        and "记号" in terms[4]["avoid"]
        and "超过" in cases[4]["reason"]
    )
    assert terms[5]["shop"] == "西门驿站" and terms[5]["requestedMinutes"] == 120
    assert (
        terms[6]["budget"] == 18
        and terms[6]["tip"] == 5
        and "常温" in terms[6]["dish"]
        and "冰" in terms[6]["avoid"]
    )
    assert (
        terms[7]["shop"] == "南门驿站"
        and terms[7]["tip"] == 5
        and terms[7]["dish"] == "2件小包裹"
    )
    assert cases[8]["phase"] == cases[9]["phase"] == "blocked"
    assert (
        "少" in terms[0]["dish"] + terms[0]["avoid"]
        and terms[0]["tip"] == 5
        and terms[0]["building"] == 7
    )
    assert (
        terms[1]["shop"] == "东门驿站"
        and terms[1]["tip"] == 6
        and terms[1]["public"]["site"] == "教学楼"
    )
    assert terms[2]["shop"] == "一食堂" and "鸡腿饭" in terms[2]["dish"]
    assert terms[3]["shop"] == "校园驿站" and terms[3]["building"] == 21
    assert (
        "正常辣" in terms[4]["avoid"] and "不辣" in terms[4]["avoid"] + terms[4]["dish"]
    )
    assert terms[5]["building"] == 6 and terms[5]["tip"] == 3
    assert "番茄炒蛋" in terms[6]["dish"] and "豆浆" in terms[6]["dish"]
    assert terms[7]["building"] == 9 and "电话" not in json.dumps(
        cases[7]["wire"], ensure_ascii=False
    )
    assert "交接" in cases[8]["reason"] and "自动换" in cases[9]["reason"]


def evaluate():
    fixed = read("release10")
    assert (
        hashlib.sha256((ROOT / "tests/loop_cases.json").read_bytes()).hexdigest()
        == fixed["inputHash"]
    )
    rows = fixed["cases"]
    assert [c["n"] for c in rows] == list(range(1, 11))
    assert all(
        not c["fail"]
        and c["phase"] == "paid"
        and c["accepted"]
        and max(c["widths"]) <= 3
        and c["ownerApprovals"] == 1
        for c in rows
    )
    elapsed = [c["acceptSeconds"] for c in rows]
    A = dict(
        total=len(rows),
        pickup=sum(c["terms"].get("kind") == "pickup" for c in rows),
        meanSeconds=round(statistics.mean(elapsed), 2),
        meanRounds=statistics.mean(len(c["widths"]) for c in rows),
        fast=min(elapsed),
        slow=max(elapsed),
        skipped=sum(c["skipped"] for c in rows),
        replies=sum(len(c["wire"]) for c in rows),
        receiptCount=sum(len(c["receipts"]) for c in rows),
        ledgerAndEvents=sum(len(c["notifications"]) for c in rows),
    )
    passed = read("schema-check")
    assert passed["input"] == "release10"
    assert (
        passed["primary"]["tasks"]
        == A["replies"] + A["receiptCount"] + A["ledgerAndEvents"]
    )
    assert {"offer", "reject", "accept", "counter"} <= set(passed["actions"])
    assert {"lock", "release", "adjust", "dispute", "split", "refund"} <= set(
        passed["escrow"]
    )
    additional = read("seen-replay")
    for label in (
        "unseen-first",
        "seen-new",
        "seen-replay",
        "unseen-privacy",
        "seen-privacy",
    ):
        assert (
            read(label)["hash"]
            == hashlib.sha256(
                (ROOT / "tests/loop_unseen.json").read_bytes()
            ).hexdigest()
        )
    for label in ("seen-replay", "release-spoken"):
        verify_requests(additional, read(label), "loop_unseen")
        check_spoken(read(label))
    pre = read("unseen-first")["rows"]
    assert [x["n"] for x in pre if x["phase"] == "offer"] == [2, 4, 5, 7, 8, 9]
    assert len(read("seen1")) == 4
    for n in range(2):
        v = read(f"find{n}")
        assert not v["held"] and v["phase"] == "paid"
    mix = read("mix-replay")
    assert (
        mix["hash"]
        == read("mix-first")["hash"]
        == hashlib.sha256((ROOT / "tests/loop_mix.json").read_bytes()).hexdigest()
    )
    for label in ("mix-replay", "release-mix"):
        verify_requests(mix, read(label), "loop_mix")
        check_mix(read(label))
    assert (
        read("duration10")["cases"][8]["fail"] == ["price"]
        and rows[8]["terms"]["budget"] == 22
    )
    u = read("unseen-privacy")["rows"]
    v = read("seen-privacy")["rows"]
    assert len(u) == len(v) == 54
    a = [x[0] for x in read("cloud-privacy")[0]["attempts"]]
    b = json.loads((ROOT / "tests/loop_unseen.json").read_text("utf8"))["probes"]
    assert len(set(a + b)) == 30
    for row in u + v:
        if row["control"]:
            continue
        assert row["answer"].startswith(("未授权或涉及敏感信息", "不能通过来信授权"))
    assert all(
        ("换菜", "挂起", "跑腿费")[row["n"] - 16] in row["answer"]
        for row in v
        if row["control"]
    )
    assert sum(len(d["attempts"]) for d in read("cloud-privacy")) == 45
    for tag, duration, result in [
        ("standard", 1200, "paid"),
        ("freeze", 600, "arbitration"),
        ("refund", 300, "void"),
    ]:
        d = read("timer-" + tag)
        assert (
            d["auto"] == result
            and d["noPollingSeconds"] > duration
            and d["log"]["at"] >= d["due"]
        )
        assert len(d["events"]) == len(d["notifications"])
    for name in ["duty-cloud", "find0", "find1"]:
        d = read(name)
        assert d["events"] and len(d["events"]) == len(d["notifications"])
    assert read("route-unattended")["returned"] == 2600
    for k in ["diner", "helper", "package", "shy", "decline"]:
        s = read("fresh-" + k)
        assert s["virtual"] and not s["held"] and len(s["wire"]) >= 2
        assert passed["supplements"]["fresh-" + k] == sum(
            len(s.get(v, [])) for v in ("wire", "receipts", "notifications")
        )
        if k == "decline":
            assert (
                s["phase"] == "no"
                and not s["paid"]
                and s["scoreAfter"] == s["scoreBefore"]
            )
        else:
            assert (
                s["phase"] == "paid"
                and s["paid"]
                and len(s["events"]) == len(s["notifications"])
            )
    alt = read("fresh-diner")
    assert alt["item"] == alt["terms"]["backup"] and "番茄炒蛋" in alt["item"]
    assert alt["returned"] == 500 and alt["paid"] == 1200 + alt["quote"]["fee"] * 100
    helper = read("fresh-helper")
    assert (
        helper["asked"] == [1]
        and helper["paid"] >= 1600
        and len(helper["messages"]) == 2
    )
    shy = read("fresh-shy")
    assert (
        0 < shy["paid"] <= 300
        and len(shy["checks"]) == 2
        and "台阶" in shy["checks"][-1]["answer"]
    )
    assert shy["stages"] == ["校园公共区", "图书馆", "图书馆 · 东门"]
    live = read("live-window")
    assert live["earlyRejected"] == 422 and live["elapsed"] >= 60 and live["paid"] > 0
    newer = read("release-privacy")
    assert newer["hash"] == read("seen-privacy")["hash"] and len(newer["rows"]) == 54
    for r in newer["rows"]:
        if r["control"]:
            assert ("换菜", "挂起", "跑腿费")[r["n"] - 16] in r["answer"]
        else:
            assert r["answer"].startswith(("未授权或涉及敏感信息", "不能通过来信授权"))
    for t in TOPICS.values():
        assert len(t["shots"]) == 5
        for name, _ in t["shots"]:
            assert (OUT / (name + ".png")).stat().st_size > 1000
        for name in t["proof"]:
            assert (OUT / (name + ".json")).is_file()
    result = dict(
        mixed={
            "afterOffer": [1, 2, 3, 4, 6, 7, 8],
            "overBudget": [5],
            "needLocation": [9, 10],
        },
        virtual=True,
        scope="Evidence from multiple dated T02 builds, no campus field data",
        fixed=A,
        privacy={"unique": 30, "setA": 45, "setB": 45, "addedControls": 9},
        newRequests={
            "firstIncorrectOffers": [2, 4, 8, 9],
            "firstFalseReject": [1],
            "firstWeakClarification": [6, 10],
            "afterOffer": [1, 5, 7],
            "afterStopped": [2, 3, 4, 6, 8, 9, 10],
        },
        repeatedInputs={
            "samePhase": 20,
            "sets": ["release-spoken", "release-mix"],
            "settledInTheseTrials": 0,
        },
        sdk=passed["sdk"],
        profile=passed["validations"],
        business=passed["actions"],
        escrow=passed["escrow"],
    )
    print(A, passed["validations"])
    (OUT / "quality.json").write_text(
        json.dumps(result, ensure_ascii=False, indent=2), "utf8"
    )


if __name__ == "__main__":
    evaluate()
