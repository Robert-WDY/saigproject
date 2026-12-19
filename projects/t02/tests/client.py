"""Black-box client. Capability strings are never printed or recorded."""

from __future__ import annotations
import json
import urllib.request
import urllib.error
import os
import sys

LOCAL = "http://127.0.0.1:19502/t02/"
CLOUD = "https://projects.wuduoyi.cn/t02/"
CARD = dict(
    kind="带饭", item="鸡腿饭（不辣）", place="图书馆门口", time="12:30", fee="4"
)


class Error(Exception):
    def __init__(self, code, message):
        self.code = code
        super().__init__(f"{code} {message}")


class Client:
    def __init__(self, base=None):
        self.base = base or os.environ.get("T02_URL", LOCAL)
        self.http = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        self.token = {}
        self.trace = []

    def api(self, route, data=None, token=None, headers=None):
        h = {"Content-Type": "application/json", **(headers or {})}
        if token:
            h["Authorization"] = "Bearer " + token
        req = urllib.request.Request(
            self.base + route,
            None if data is None else json.dumps(data).encode(),
            headers=h,
        )
        try:
            with self.http.open(req, timeout=25) as res:
                return json.load(res)
        except urllib.error.HTTPError as e:
            try:
                msg = json.load(e)["error"]
            except Exception:
                msg = "HTTP error"
            raise Error(e.code, msg) from None

    def create(self):
        r = self.api("api/create", {})
        self.host = r["host"]
        self.token = {0: r["token"]}
        return self

    def grant(self, i, mode="demo"):
        x = self.api("api/access", dict(actor=i, mode=mode), self.host)
        if mode == "demo":
            self.token[i] = x["token"]
        return x

    def state(self, i=0):
        return self.api("api/state", token=self.token[i])

    def wire(self, i=0):
        return self.api("api/wire", token=self.token[i])["wire"]

    def act(self, i, op, *, s=None, **args):
        if s is None:
            s = self.state(i)
        o = s["order"]
        body = dict(rev=s["rev"], order=o["id"], op=op, **args)
        try:
            r = self.api("api/act", body, self.token[i])
        except Error as e:
            self.trace.append(dict(actor=i, op=op, rejected=e.code))
            raise
        x = r["order"]
        self.trace.append(
            dict(
                actor=i,
                op=op,
                rev=r["rev"],
                phase=x["phase"],
                frozen=x["frozen"],
                balance=r.get("balance"),
                jobs=x["jobs"],
            )
        )
        return r

    def send(self, t=None):
        return self.act(0, "send", terms=t or CARD, share=True, hold=True)

    def offer(self, i=2, change=None):
        s = self.state(i)
        c = slot(s, i)
        return self.act(
            i,
            "offer",
            s=s,
            terms={**c["proposal"], **(change or {})},
            version=c["version"],
            meet=True,
            price=True,
        )

    def choose(self, i=2, s=None):
        s = s or self.state()
        c = slot(s, i)
        return self.act(
            0,
            "choose",
            s=s,
            peer=i,
            version=c["version"],
            quote=c["quote"],
            terms=c["proposal"],
            meet=True,
            price=True,
        )


def slot(s, i):
    return next(c for c in s["order"]["candidates"] if c["peer"] == i)


def fail(fn, code):
    try:
        fn()
    except Error as e:
        assert e.code == code, e
        return
    raise AssertionError(f"Expected a refusal with {code}")


def smoke(base=LOCAL):
    c = Client(base).create()
    c.grant(2)
    c.grant(3)
    s = c.act(0, "draft", text="谁能帮我带份饭啊？")
    assert not s["order"]["draft"]["item"]
    s = c.act(
        0,
        "draft",
        text="想吃鸡腿饭，不辣，12:30前送到图书馆门口，4积分",
        model=base == CLOUD,
    )
    assert s["order"]["draft"] == CARD, s["order"]["draft"]
    print("Draft", s["order"]["texts"][-1]["route"])
    s = c.send()
    print([(i["peer"], i["state"], i["reason"]) for i in s["order"]["candidates"]])
    assert [i["state"] for i in s["order"]["candidates"]] == [
        "veto",
        "waiting",
        "waiting",
    ], s["order"]["events"]
    fail(lambda: c.choose(2), 409)
    s = c.offer(2)
    stale = c.state()
    c.offer(2, {"fee": "7", "time": "12:20"})
    fail(lambda: c.choose(2, stale), 409)
    s = c.choose(2)
    assert s["order"]["phase"] == "paired", s["order"]["events"]
    assert s["order"]["frozen"] == 700
    fail(lambda: c.act(0, "receive", received=True, release=True), 409)
    s = c.act(2, "arrive", present=True)
    assert s["order"]["frozen"] == 700
    s = c.act(0, "receive", received=True, release=True)
    assert s["balance"] == 9300
    fail(lambda: c.act(0, "receive", received=True, release=True), 409)
    c.act(0, "rate", stars=5)
    s = c.act(2, "rate", stars=4)
    assert (
        s["balance"] == 10700
        and s["order"]["phase"] == "done"
        and s["order"]["jobs"] == 0
    )
    w = c.wire()
    print(c.trace)
    print("A2A", [(r["sender"], r["dest"], r["purpose"]) for r in w])
    assert any(r["sender"] == 2 for r in w)
    return c


if __name__ == "__main__":
    smoke(sys.argv[1] if len(sys.argv) > 1 else LOCAL)
