"""If one party leaves, only a trusted desk can issue a short-lived, case-specific court ticket."""

from judge_rules import ready, act, deliver, denied, m, ROOT
from types import SimpleNamespace as NS
from pathlib import Path
from tempfile import TemporaryDirectory
import json, sqlite3
from contextlib import closing
import duty


def run():
    with TemporaryDirectory() as td:
        path = Path(td) / "sandbox.db"
        app = m.Meals(path, NS(model=NS(key=None), limits=NS(take=lambda *a: None)))

        def go(token, op, **kw):
            return app.call(token, dict(op=op, **kw), "local")

        owner = go("", "new")["token"]
        with closing(sqlite3.connect(path)) as db:
            r = db.execute("select id from meals").fetchone()[0]
        s = ready()
        deliver(s)
        act(s, "owner", "issue", reason="漏菜", refund=300)
        o = s["order"]
        app.save(r, s)
        assert not duty.queue(path)
        try:
            duty.issue(path, o["id"])
        except ValueError:
            pass
        else:
            raise AssertionError("premature duty access")
        o["due"] = 1
        m.progress(s)
        app.save(r, s)
        assert o["phase"] == "arbitration"
        assert duty.queue(path) == [(o["id"], 1725)]
        assert denied(
            lambda: go(
                owner,
                "rule",
                case=o["id"],
                refund=1725,
                held=1725,
                basis="未能履约",
                code="0",
            )
        )
        old, _ = duty.issue(path, o["id"])
        second, code = duty.issue(path, o["id"])
        assert denied(lambda: go(old, "docket", code=code))
        assert denied(lambda: go(second, "docket", code="wrong"))
        assert denied(lambda: go(second, "state", code=code))
        with closing(sqlite3.connect(path)) as db, db:
            db.execute("update court_duty set expires=0")
        assert denied(lambda: go(second, "docket", code=code))
        ticket, code = duty.issue(path, o["id"])
        f = go(ticket, "docket", code=code)
        assert f["case"] == o["id"] and f["held"] == 1725
        assert not {
            "bill",
            "guest",
            "photo",
            "settings",
            "address",
            "permission",
            "ask",
            "quote",
        } & set(f)
        terms = dict(case=f["case"], held=1725, refund=325, basis="部分履约", code=code)
        assert denied(lambda: go(ticket, "rule", **dict(terms, case="stale")))
        assert denied(lambda: go(ticket, "rule", **dict(terms, held=1700)))
        assert denied(lambda: go(ticket, "rule", **dict(terms, refund=1726)))
        assert go(ticket, "rule", **terms)["submitted"]
        assert denied(lambda: go(ticket, "rule", **terms))
        assert not duty.queue(path)
        v = go(owner, "state")
        order = v["order"]
        assert v["balance"] == 8600 and order["ruling"]["source"] == "值班席"
        assert (
            order["held"] == 0 and order["paid"] == 1400 and order["returned"] == 1100
        )
        out = dict(
            scope="isolated SQLite and service",
            before="arbitration",
            held=f["held"],
            final=order["phase"],
            ruling=order["ruling"],
            checks=[
                "before escalation denied",
                "party cannot rule",
                "replacement",
                "wrong code",
                "no state",
                "expiry",
                "no contact or photos",
                "stale case",
                "stale held",
                "excess",
                "no repeat",
                "money balanced",
            ],
        )
        (ROOT / "evidence/loop/duty.json").write_text(
            json.dumps(out, ensure_ascii=False, indent=2), "utf8"
        )
        print("duty desk", len(out["checks"]), "checks, paid", out["ruling"]["paid"])


if __name__ == "__main__":
    run()
