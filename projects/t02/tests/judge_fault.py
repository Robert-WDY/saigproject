"""No real credentials or model. Controlled outages and least-privilege review."""

import tempfile, time, json, sqlite3
from types import SimpleNamespace as NS
from pathlib import Path
from unittest.mock import Mock, patch
from judge_rules import ROOT, ready, act, deliver, denied, m
from meal_agent import Runner, Offline
from peers import message


def run():
    checks = []
    agent = Runner()
    agent._request = Mock(side_effect=[Offline("temporary"), ({}, {})])
    with patch("meal_agent.time.sleep"):
        assert agent.infer("chat", {})[1]["attempts"] == 2
        agent._request = Mock(side_effect=Offline())
        try:
            agent.infer("chat", {})
        except Offline:
            pass
        assert agent._request.call_count == 1
    checks.append("临时错误最多重试一次，其他失败不重试")
    w = json.loads((ROOT / "evidence/judge/before/01.json").read_text("utf8"))["wire"][
        0
    ]
    agent.infer = Mock(
        return_value=(
            dict(action="offer", say="可以报价", use="dish", fee=3, eta=23, cost=15),
            {},
        )
    )
    i = w["dest"]
    t = agent.reply(
        "meal:trial", i, 0, w["req"], dict(minFee=2, earliest=10, soldOut=False)
    )["result"]["task"]

    def close(tid):
        return message(
            0, i, t["contextId"], dict(action="close", outcome="review"), task=tid
        )["req"]

    send = lambda req: agent.reply("meal:trial", i, 0, req, {})
    assert "error" in send(close("wrong"))
    req = close(t["id"])
    end = send(req)
    assert end["result"]["task"]["status"]["state"] == "TASK_STATE_COMPLETED"
    assert (
        send(req) == end
        and "error" in send(close(t["id"]))
        and agent.infer.call_count == 1
    )
    checks.append(
        "结束回执拒绝错任务，原报文重发幂等，拒绝续写已完成任务，未重复调用模型"
    )
    desk = NS(model=NS(key=None), limits=NS(take=lambda *args: None))
    with tempfile.TemporaryDirectory() as td:
        path = Path(td) / "test.db"
        service = m.Meals(path, desk)
        service.runner.secret = True

        def go(token, op, **values):
            return service.call(token, dict(op=op, **values), "local")

        tok = go("", "new")["token"]
        service.runner.infer = Mock(
            return_value=(
                dict(m.start()["settings"], dish="鸡腿饭", backup="不替换"),
                {},
            )
        )
        service.negotiate = Mock(side_effect=Offline())
        go(tok, "talk", text="一食堂一份鸡腿饭", rev=0)
        for _ in range(50):
            v = go(tok, "state")
            if v["order"]["phase"] != "talk":
                break
            time.sleep(0.03)
        assert (
            "无法判断谁愿接单" in v["order"]["log"][-1]["text"]
            and v["balance"] == 10000
        )
        checks.append("全批回复不可用时不冒充没人顺路，未冻结")
        from contextlib import closing

        with closing(sqlite3.connect(path)) as db:
            room = db.execute("select id from meals").fetchone()[0]
        s = ready()
        deliver(s)
        act(s, "owner", "issue", reason="漏菜", refund=300)
        act(s, "owner", "consentReview")
        service.save(room, s)
        assert denied(lambda: go(tok, "inviteAdvisor", rev=s["rev"]))
        act(s, "helper", "consentReview")
        service.save(room, s)
        k = go(tok, "inviteAdvisor", rev=s["rev"])["advisor"]
        facts = go(k, "facts")
        assert set(facts) == set("cost held delivered reason due".split())
        for op in ["state", "resolve", "counter", "agree", "near", "block", "rate"]:
            assert denied(lambda: go(k, op, refund=300))
        assert denied(lambda: go(k, "advise", refund=facts["held"] + 1))
        go(k, "advise", refund=200)
        assert denied(lambda: go(k, "advise", refund=50))
        o = go(tok, "state")["order"]
        assert (
            o["suggestion"] == 200
            and o["refund"] == 300
            and o["paid"] == 0
            and o["held"] == 1725
        )
        checks.append(
            "单人授权不足，调解视图5字段，7项无权操作均拒绝，建议越界和二次提交拒绝，原提议与账目未改"
        )
    print(checks)
    (ROOT / "evidence/judge/faults.json").write_text(
        json.dumps(checks, ensure_ascii=False, indent=2), "utf8"
    )


if __name__ == "__main__":
    run()
