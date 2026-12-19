"""Replay choices made in an independent synthetic role-play. Not human acceptance.
Only the first utterance was unseen in v1. Later repetitions are regression tests.
"""

from pathlib import Path
import sys, json
from client import Client, LOCAL, slot, fail

first = "豚豚，帮我问问今晚有没有同学顺路去东门的蓝鲸打印店？我有两本装订好的课程报告，已经付过钱了，店里八点就关门。我在排练，今晚最晚八点四十能在活动中心门口接。给 8 个积分吧，取件码等有人接了我自己发。"
second = "我最早 20:25 能出来，20:25 到 20:40 都可以在活动中心门口接。"
card = dict(
    kind="送资料",
    item="两本装订好的课程报告",
    place="活动中心门口",
    time="20:40",
    fee="8",
    after="20:25",
    pickup=dict(place="东门", counter="蓝鲸打印店", by="20:00", prepaid=True),
)
agreed = {**card, "plan": {"collect": "19:53", "meet": "20:30", "wait": 5}}


def play(base, success):
    c = Client(base).create()
    model = success and base != LOCAL
    one = c.act(0, "draft", text=first, model=model)
    two = c.act(0, "draft", text=second, model=model, card=one["order"]["draft"])
    draft = two["order"]["draft"]
    print("Draft", draft)
    assert draft == card
    route = [t["route"] for t in two["order"]["texts"]]
    print(route)
    s = c.send(draft)
    assert s["order"]["frozen"] == 800
    states = {p["peer"]: p["state"] for p in s["order"]["candidates"]}
    assert states == {13: "veto", 11: "waiting", 5: "waiting"}, states
    for i in (5, 11):
        c.grant(i)
    c.act(5, "decline", version=slot(s, 5)["version"])
    c.offer(11, {"plan": agreed["plan"]})
    s = c.state()
    chosen = slot(s, 11)
    assert chosen["proposal"] == agreed
    fail(
        lambda: c.act(
            0,
            "choose",
            peer=11,
            quote=chosen["quote"],
            version=chosen["version"],
            terms=card,
            meet=True,
            price=True,
        ),
        409,
    )
    s = c.choose(11)
    assert s["order"]["phase"] == "paired" and s["order"]["deal"] == agreed
    fail(lambda: c.act(11, "arrive", present=True), 409)
    if success:
        s = c.act(11, "collect", collected=True, noAdvance=True)
        assert (
            s["order"]["frozen"] == 800
            and s["order"]["phase"] == "paired"
            and not s["order"]["jobs"]
        )
        fail(lambda: c.act(0, "receive", received=True, release=True), 409)
        c.act(11, "arrive", present=True)
        c.act(0, "receive", received=True, release=True)
        c.act(0, "rate", stars=5)
        c.act(11, "rate", stars=5)
    else:
        c.act(11, "dispute", reason="未备好、需补款或已过取件时间")
        c.grant(-1)
        fail(lambda: c.act(11, "resolve", checked=True, verdict="refund"), 403)
        c.act(-1, "resolve", checked=True, verdict="refund")
    s = c.state()
    o = s["order"]
    wire = c.wire()
    compact = json.dumps(wire, ensure_ascii=False)
    for secret in ("取件码", "排练", "手机号", "20:20", "minFee", "quiet"):
        assert secret not in compact
    assert (
        not o["jobs"]
        and o["frozen"] == 0
        and o["phase"] == ("done" if success else "refunded")
    )
    assert s["balance"] == (9200 if success else 10000)
    assert c.state(11)["balance"] == (10800 if success else 10000)
    return dict(
        route=route,
        summary=states,
        terms=o["deal"],
        phase=o["phase"],
        ledger=o["ledger"],
        steps=c.trace,
        protocol=[
            dict(
                purpose=r["purpose"],
                sender=r["sender"],
                dest=r["dest"],
                request=r["req"],
                response=r["res"],
            )
            for r in wire
        ],
    )


if __name__ == "__main__":
    base = sys.argv[1] if len(sys.argv) > 1 else LOCAL
    outcome = dict(
        base=base,
        origin="synthetic-agent-roleplay-replayed; outcomes after agreement are scripted",
        success=play(base, True),
        notReady=play(base, False),
    )
    scope = "local" if base == LOCAL else "cloud"
    (
        Path(__file__).resolve().parents[1]
        / "evidence"
        / ("roleplay-" + scope + ".json")
    ).write_text(json.dumps(outcome, ensure_ascii=False, indent=2), "utf8")
    print(scope, "PASS", outcome["success"]["phase"], outcome["notReady"]["phase"])
