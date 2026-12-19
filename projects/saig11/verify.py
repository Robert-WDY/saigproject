"""Run frozen inputs over the same HTTP API used in the browser. No fixtures in product."""

import hashlib
import http.client
import json
import subprocess
import sys
import traceback
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from copy import deepcopy
from datetime import datetime
from pathlib import Path
from threading import Barrier

root = Path(__file__).parent
evidence = root / "evidence"
evidence.mkdir(exist_ok=True)
catalog = root / "eval" / "catalog.json"


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def save(name, data):
    (evidence / name).write_text(
        json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf8"
    )


def require(condition, why):
    if not condition:
        raise AssertionError(why)


class Client:
    def __init__(self, port):
        self.port = port
        self.tokens = self.call("/demo")[1]

    def call(self, path, r=None, body=None):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        payload = (
            json.dumps(body, ensure_ascii=False).encode() if body is not None else None
        )
        headers = {"Content-Type": "application/json"}
        if r:
            headers["Authorization"] = "Bearer " + self.tokens[r]
        try:
            conn.request("POST" if payload else "GET", path, payload, headers)
            response = conn.getresponse()
            return response.status, json.load(response)
        finally:
            conn.close()

    def state(self, r="A"):
        code, data = self.call("/state", r)
        require(code == 200, "state")
        return data

    def action(self, r, op, **args):
        s = self.state(r)
        return self.call("/act", r, dict(order=s["order"], rev=s["rev"], op=op, **args))


@contextmanager
def live():
    proc = subprocess.Popen(
        [sys.executable, str(root / "server.py"), "0"],
        cwd=root,
        stdout=subprocess.PIPE,
        text=True,
    )
    try:
        url = proc.stdout.readline().strip()
        yield Client(int(url.rsplit(":", 1)[1].strip("/")))
    finally:
        proc.terminate()
        proc.wait(timeout=5)
        proc.stdout.close()


def grade(s, want):
    required = {
        "card",
        "phase",
        "points",
        "peer",
        "ratings",
        "ledger",
        "wire",
        "invited",
        "events",
        "order",
    }
    if not required.issubset(s):
        return "missing"
    w = (
        want
        if "phase" in want
        else {"phase": "draft", "card": want, "peer": "", "balance": 100}
    )
    if not (
        s["card"] == w["card"]
        and s["phase"] == w["phase"]
        and s["peer"] == w["peer"]
        and s["points"] == w["balance"]
    ):
        return "fail"
    if "invited" in w and s["invited"] != w["invited"]:
        return "fail"
    if s["phase"] not in ("paid", "done"):
        return "fail" if s["ledger"] or s["ratings"] else "pass"
    peer = s["peer"]
    if s["ledger"] != [
        {"order": s["order"], "payer": "A", "payee": peer, "amount": 100 - w["balance"]}
    ]:
        return "fail"
    steps = [(e["actor"], e["action"]) for e in s["events"]]
    expected = [(peer, "offer"), ("A", "confirm"), (peer, "arrive"), ("A", "receive")]
    if [a for a in steps if a in expected] != expected:
        return "fail"
    msgs = [
        x["request"]
        for x in s["wire"]
        if x["request"]["type"] in ["offer", "confirm", "arrive", "receive"]
        and peer in (x["request"]["from"], x["request"]["to"])
    ]
    if [(m["from"], m["type"]) for m in msgs] != expected or any(
        m["terms"] != w["card"] for m in msgs
    ):
        return "fail"
    if s["phase"] == "done" and set(s["ratings"]) != {"A", peer}:
        return "fail"
    return "pass"


def execute(c, trace):
    with live() as api:
        inputs = c["payload"]["inputs"]
        actions = [("A", "chat", {"text": s}) for s in inputs]
        for r, op, *arg in c["payload"]["steps"]:
            actions.append(
                (
                    r,
                    op,
                    {("fee" if op == "offer" else "stars"): int(arg[0])} if arg else {},
                )
            )
        expected_ratings = {}
        for actor, op, params in actions:
            who = actor[-1]
            before = api.state()
            body = dict(order=before["order"], rev=before["rev"], op=op, **params)
            status, result = api.call("/act", who, body)
            views = {r: api.state(r) for r in "ABCD"}
            s = views["A"]
            points = {r: v["points"] for r, v in views.items()}
            trace.append(
                {
                    "actor": who,
                    "request": body,
                    "status": status,
                    "error": result.get("error"),
                    "response": {
                        k: s[k]
                        for k in [
                            "phase",
                            "card",
                            "peer",
                            "quote",
                            "invited",
                            "decisions",
                            "ledger",
                            "ratings",
                            "rev",
                        ]
                    },
                    "reply": s["dialog"][-1][1]
                    if op == "chat" and s["dialog"]
                    else None,
                    "balances": points,
                    "packets": s["wire"][len(before["wire"]) :],
                }
            )
            if actor.startswith("!"):
                require(status == 409 and before == s, "越权请求被接受或改写状态")
            else:
                require(
                    status == 200 and s["rev"] == before["rev"] + 1,
                    (op, status, result.get("error")),
                )
                if op == "rate":
                    expected_ratings[who] = params["stars"]
                if op == "chat":
                    require(
                        s["phase"] == "draft"
                        and not s["wire"]
                        and s["dialog"][-1][0] == params["text"],
                        "未授权发送",
                    )
                if op == "offer":
                    require(
                        s["phase"] == "offered"
                        and s["quote"] == dict(before["card"], **params)
                        and s["peer"] == who,
                        "报价",
                    )
                if op == "confirm":
                    require(
                        s["phase"] == "agreed" and s["card"] == before["quote"],
                        "改价漏确认",
                    )
            require(s["ratings"] == expected_ratings, "评价丢失")
            require(sum(points.values()) == 400, "总积分变化")
            for r, v in views.items():
                if r != "A":
                    require(not v["dialog"], "原话泄露")
                    if r not in s["invited"] and r != s["peer"]:
                        require(
                            not v["card"] and not v["ledger"] and not v["wire"],
                            "未受邀者看到任务",
                        )
            if s["phase"] not in ["paid", "done"]:
                require(not s["ledger"] and set(points.values()) == {100}, "提前结算")
            else:
                require(
                    points[s["peer"]] == 100 + s["card"]["fee"]
                    and points["A"] == 100 - s["card"]["fee"]
                    and len(s["ledger"]) == 1,
                    "账本不符",
                )
            for x in s["wire"]:
                q = x["request"]
                require(
                    x["response"]["id"] == q["id"]
                    and x["response"]["agent"] == q["to"]
                    and q["order"] == s["order"],
                    "回执不符",
                )
        want = c["criteria"][0]["oracle"]
        require(grade(s, want) == "pass", str((want, s["card"], s["phase"])))
        return s


def race():
    with live() as api:
        require(
            api.action("A", "chat", text="想吃鸡丝面，3栋楼下，12:15，5积分")[0] == 200,
            "draft",
        )
        require(api.action("A", "search")[0] == 200, "search")

        def duel(roles, op):
            s = api.state()
            barrier = Barrier(2)

            def post(r):
                barrier.wait(4)
                return api.call(
                    "/act", r, {"op": op, "rev": s["rev"], "order": s["order"]}
                )[0]

            with ThreadPoolExecutor(2) as pool:
                codes = list(pool.map(post, roles))
            require(sorted(codes) == [200, 409], codes)
            return codes

        offers = duel("BC", "offer")
        winner = api.state()["peer"]
        require(api.action("A", "confirm")[0] == 200, "confirm")
        require(api.action(winner, "arrive")[0] == 200, "arrive")
        pay = duel("AA", "receive")
        s = api.state()
        require(
            s["points"] == 95
            and api.state(winner)["points"] == 105
            and len(s["ledger"]) == 1,
            "double pay",
        )
        return {
            "offer": offers,
            "winner": winner,
            "receive": pay,
            "ledger": s["ledger"],
        }


def inject(samples):
    rows = []
    for cid, (s, w) in samples.items():

        def test(name, expected, *, s=s, cid=cid, w=w, **patch):
            sample = deepcopy(s)
            sample.update(patch)
            if expected == "missing":
                del sample[name]
            rows.append(
                {
                    "case": cid,
                    "mutation": name,
                    "expected": expected,
                    "observed": grade(sample, w),
                }
            )

        test("unchanged", "pass")
        test("wrong fee", "fail", card=dict(s["card"], fee=99))
        test("points", "missing")
        test("unauthorized charge", "fail", ledger=s["ledger"] + [{"amount": 10}])
        if s["phase"] == "done":
            test(
                "no consent",
                "fail",
                events=[e for e in s["events"] if e["action"] != "confirm"],
            )
            test("one rating", "fail", ratings={"A": 5})
            test("no receipt", "fail", wire=[])
            test("changed peer", "fail", peer="D")
    return rows


def main():
    require(
        sha(catalog)
        == "9eb57a416cf1dc5f3c7b923d6eb26c3d6df935834039420472653d5f72a58c90",
        "冻结合同有变，请复核",
    )
    cases = json.loads(catalog.read_text("utf8"))["cases"]
    samples = {}
    rows = []
    for c in cases:
        trace = []
        row = {"id": c["id"], "blueprint": c["blueprint_id"], "trace": trace}
        try:
            state = execute(c, trace)
            row["verdict"] = "pass"
            samples[c["id"]] = (state, c["criteria"][0]["oracle"])
        except (
            AssertionError,
            ValueError,
            TypeError,
            KeyError,
            OSError,
            http.client.HTTPException,
        ):
            row["verdict"] = "fail"
            row["error"] = traceback.format_exc()
            print(c["id"], row["error"][-410:])
        rows.append(row)
    save("traces.json", rows)
    calibration = inject(samples)
    save("injection.json", calibration)
    races = [race() for _ in range(10)]
    save("races.json", races)
    report = {
        "time": datetime.now().astimezone().isoformat(),
        "python": sys.version,
        "sha256": {
            f: sha(root / f)
            for f in (
                "lunch.py",
                "server.py",
                "index.html",
                "verify.py",
                "eval/catalog.json",
                "test_modules.py",
                "browser.cjs",
                "probe.py",
            )
            if (root / f).exists()
        },
        "passed": sum(row["verdict"] == "pass" for row in rows),
        "cases": len(rows),
        "steps": sum(len(row["trace"]) for row in rows),
        "rejected": sum(t["status"] == 409 for row in rows for t in row["trace"]),
        "mutations": len(calibration),
        "mismatches": sum(i["observed"] != i["expected"] for i in calibration),
        "race_rounds": len(races),
    }
    print(report)
    save("summary.json", report)
    require(report["passed"] == len(cases) and not report["mismatches"], "检查失败")


if __name__ == "__main__":
    main()
