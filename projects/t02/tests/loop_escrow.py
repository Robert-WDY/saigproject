"""Exercise order actions and both users' statements, in hundredths of sandbox points."""

from judge_rules import ready, act, deliver, denied, m, ROOT
import json


def run():
    s = ready()
    assert m.view(s, "owner")["limits"]["single"] == 50
    deliver(s)
    act(s, "owner", "receive")
    v = m.view(s, "owner")
    o = v["order"]
    assert v["balance"] == 8275 and m.view(s, "helper")["balance"] == 11725
    assert o.get("journal"), "No double-entry statement for the owner"
    assert [e["kind"] for e in o["journal"]] == ["lock", "adjust", "release"]
    expected = [
        ("owner", "escrow", 2500),
        ("escrow", "owner", 775),
        ("escrow", "helper", 1725),
    ]
    for entry, (src, dst, n) in zip(o["journal"], expected):
        assert entry["lines"] == [
            {"account": src, "debit": n, "credit": 0},
            {"account": dst, "debit": 0, "credit": n},
        ]
    assert m.view(s, "helper")["order"]["journal"] == o["journal"]
    assert denied(lambda: act(s, "owner", "receive"))
    out = {"release": o["journal"]}
    s = ready()
    deliver(s)
    act(s, "owner", "issue", reason="漏菜", refund=300)
    o = s["order"]
    assert o["journal"][-1]["kind"] == "dispute"
    o["due"] = 1
    assert (
        m.progress(s)
        and o["phase"] == "arbitration"
        and not o["due"]
        and o["held"] == 1725
        and not o["paid"]
    )
    assert not m.progress(s) and denied(lambda: act(s, "owner", "receive"))
    assert denied(lambda: act(s, "helper", "resolve", refund=300))
    assert denied(lambda: act(s, "owner", "rule", refund=300))
    out["frozen"] = list(o["journal"])
    from tempfile import TemporaryDirectory
    from pathlib import Path
    from types import SimpleNamespace as NS
    from contextlib import closing
    import sqlite3

    with TemporaryDirectory() as td:
        path = Path(td) / "sandbox.db"
        app = m.Meals(path, NS(model=NS(key=None), limits=NS(take=lambda *a: None)))

        def go(token, op, **kw):
            return app.call(token, dict(op=op, **kw), "local")

        owner = go("", "new")["token"]
        with closing(sqlite3.connect(path)) as db:
            room = db.execute("select id from meals").fetchone()[0]
        helper = m.capability()
        o["guest"] = m.key(helper)
        app.save(room, s)
        invitation = go(owner, "court", rev=s["rev"])["court"]
        assert denied(lambda: go(invitation, "docket", code="not-ready"))
        code = go(helper, "court", rev=go(helper, "state")["rev"])["code"]
        assert denied(lambda: go(invitation, "docket", code="wrong"))
        facts = go(invitation, "docket", code=code)
        assert facts["held"] == 1725 and "photo" not in facts and "address" not in facts
        args = dict(
            code=code, case=facts["case"], refund=325, basis="部分履约", held=1725
        )
        assert denied(lambda: go(invitation, "rule", **dict(args, refund=1726)))
        assert denied(lambda: go(invitation, "rule", **dict(args, held=1425)))
        assert denied(lambda: go(owner, "rule", rev=go(owner, "state")["rev"], **args))
        assert go(invitation, "rule", **args)["submitted"]
        assert denied(lambda: go(invitation, "rule", **args))
        end = go(owner, "state")
        assert end["balance"] == 8600 and go(helper, "state")["balance"] == 11400
        assert end["order"]["ruling"]["basis"] == "部分履约"
        out["ruling"] = end["order"]["journal"]
    from judge_rules import buy

    for timed in (True, False):
        s = ready(sign=False)
        o = s["order"]
        o.update(phase="preview", limit=m.now() + 150, asked=[])
        assert denied(lambda: act(s, "owner", "fund", version=o["id"], lock=1))
        act(s, "owner", "fund", version=o["id"], lock=2600)
        assert s["balance"][0] == 7400 and o["held"] == 2600
        if timed:
            o.update(phase="offer", offered=m.now(), due=1, limit=1)
            assert m.progress(s) and o["held"] == 0 and s["balance"][0] == 10000
            out["timeout"] = o["journal"]
        else:
            o.update(phase="confirm", quote=dict(fee=3, cost=14, eta=15, item="鸡腿饭"))
            act(
                s,
                "owner",
                "agree",
                version=o["id"],
                lock=2500,
                mode="楼下自取",
                share="常规",
            )
            assert s["balance"][0] == 7500 and o["returned"] == 100
            buy(s)
            assert s["balance"][0] == 8275
            out["fund"] = o["journal"]
    import escrow

    s = m.start()
    for n in range(8):
        o = s["order"] = dict(
            id="book-" + str(n),
            phase="preview",
            ledger=[],
            log=[],
            held=0,
            paid=0,
            returned=0,
            wire=[],
            ratings={},
        )
        escrow.lock(s, 400, m.now(), "测试预锁")
        act(s, "owner", "cancel")
        act(s, "owner", "clear")
    assert len(s["past"]) == 6 and s.get("olderBooks"), (
        "Full journals must survive the diary window"
    )
    books = escrow.statement(s)
    assert len(books["orders"]) == 8 and books["balanced"] and books["balance"] == 10000
    out["history"] = dict(
        count=len(books["orders"]), returned=books["returned"], balance=books["balance"]
    )
    return out


if __name__ == "__main__":
    out = run()
    (ROOT / "evidence/loop/escrow.json").write_text(
        json.dumps(out, ensure_ascii=False, indent=2), "utf8"
    )
    print("OK", list(out))
