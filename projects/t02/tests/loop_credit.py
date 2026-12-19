"""Independent credit calculations on the exact visible row set, never a public export."""

import json
from judge_rules import ROOT, m, ready, deliver, act
import meal_core as core


def run():
    s = m.start()
    flags = {x["label"] for x in s["risks"]}
    assert flags == {"重复互评", "三人循环", "集中收星", "极速秒完成"}, flags

    def row(i, u, v, x=1500, d=60):
        return dict(
            id="x" + str(i),
            people=[u, v],
            amount=x,
            duration=d,
            state="完成",
            stars=[0, 0],
            minute=12 * i,
        )

    def cases(rows):
        return {x["label"] for x in core.credit_flags(rows)}

    assert not cases([row(1, 1, 2)])
    assert cases([row(1, 1, 2, d=59)]) == {"极速秒完成"}
    assert cases([row(1, 1, 2), row(2, 2, 1), row(3, 1, 2)]) == {"重复互评"}
    assert cases([row(1, 1, 2), row(2, 2, 3), row(3, 3, 1, x=1550)]) == {"三人循环"}
    assert not cases([row(1, 1, 2), row(2, 2, 3), row(3, 3, 1, x=1551)])
    data = core.credit_statement(s)
    assert len(data["rows"]) == 240
    scores = []
    for peer in range(22):
        counted = [x for x in data["rows"] if peer in x["people"] and not x["excluded"]]
        done = [x for x in counted if x["state"] == "完成"]
        timed = [x for x in done if x["people"][1] == peer]
        broken = [
            x
            for x in counted
            if x["state"] == ("求助方违约" if x["people"][0] == peer else "帮忙方违约")
        ]
        response = [x["seconds"] for x in counted if x["people"][1] == peer]
        stars = [
            x["stars"][1 - x["people"].index(peer)] for x in done if all(x["stars"])
        ]
        expected = round(
            (
                45 * round(100 * sum(not x["late"] for x in timed) / len(timed))
                + 25 * (100 - round(100 * len(broken) / (len(done) + len(broken))))
                + 10 * min(len(done) * 6, 100)
                + 10 * (100 - round(sum(response) / len(response)))
                + 200 * round(sum(stars) / len(stars), 1)
            )
            / 100
        )
        assert m.reputation(s, peer)["score"] == expected, (
            peer,
            expected,
            m.reputation(s, peer),
        )
        scores.append(expected)
    s = ready()
    deliver(s)
    act(s, "owner", "receive")
    act(s, "helper", "rate", stars=1)
    assert core.credit_statement(s)["rows"][-1]["stars"] == [0, 0]
    act(s, "owner", "rate", stars=3)
    assert core.credit_statement(s)["rows"][-1]["stars"] == [3, 1]
    return dict(
        rows=len(data["rows"]),
        profiles=len(scores),
        alerts=len(data["flags"]),
        isolated=sum(x["excluded"] for x in data["rows"]),
        categories=sorted(flags),
        checks=["59/60 秒", "无星往返", "金额相差 0.50 / 0.51 的循环"],
    )


if __name__ == "__main__":
    out = run()
    print(out)
    (ROOT / "evidence/loop/credit.json").write_text(
        json.dumps(out, ensure_ascii=False, indent=2), "utf8"
    )
