"""Finding a delivered lunch should not require a refund amount or a personal conversation."""

from judge_rules import ready, act, deliver, denied, m, ROOT, img
import json


def run():
    s = ready()
    assert denied(lambda: act(s, "owner", "locate"))
    act(s, "helper", "buy", item="鸡腿饭", image=img, cost=1425)
    act(s, "helper", "near")
    assert denied(lambda: act(s, "helper", "drop", image=img, spot="虚构一号楼"))
    assert not s["order"].get("photo")
    act(s, "helper", "drop", image=img, spot="取餐架中层")
    assert m.view(s, "owner")["order"]["spot"] == "取餐架中层"
    assert denied(lambda: act(s, "helper", "locate"))
    act(s, "owner", "locate")
    o = s["order"]
    until = o["due"]
    assert (
        o["phase"] == "issue"
        and not o.get("by")
        and o["held"] == 1725
        and not o["paid"]
    )
    assert denied(lambda: act(s, "owner", "locate"))
    assert denied(lambda: act(s, "owner", "receive"))
    assert denied(lambda: act(s, "helper", "hint", spot="请发手机号"))
    assert denied(lambda: act(s, "owner", "hint", spot="取餐架上层"))
    act(s, "helper", "hint", spot="取餐架上层")
    assert o["spot"] == "取餐架上层" and o["due"] == until and o["held"] == 1725
    assert denied(lambda: act(s, "helper", "hint", spot="取餐架中层"))
    assert denied(lambda: act(s, "helper", "found", held=1725))
    assert denied(lambda: act(s, "owner", "found", held=1700))
    act(s, "owner", "found", held=1725)
    assert o["paid"] == 1725 and not o["held"] and o["phase"] == "paid"
    assert denied(lambda: act(s, "owner", "found", held=1725))
    assert all(m.events.valid(x) for x in o["events"])
    stages = [x["stage"] for x in o["events"] if x["type"] == "ProgressEvent"]
    assert stages[-3:] == ["locate", "hint", "found"]
    assert "取餐架上层" not in json.dumps(o["events"], ensure_ascii=False)
    out = dict(stages=stages, paid=o["paid"], returned=o["returned"], held=o["held"])
    s = ready()
    deliver(s)
    act(s, "owner", "locate")
    act(s, "owner", "issue", reason="没收到", refund=1725)
    assert denied(lambda: act(s, "owner", "found", held=1725))
    act(s, "helper", "resolve", refund=1725)
    assert s["order"]["phase"] == "void" and not s["order"]["paid"]
    out["alternate"] = "full refund"
    s = ready()
    deliver(s)
    act(s, "owner", "locate")
    s["order"]["due"] = 1
    assert m.progress(s) and s["order"]["phase"] == "arbitration"
    out["silence"] = "arbitration"
    (ROOT / "evidence/loop/arrival.json").write_text(
        json.dumps(out, ensure_ascii=False, indent=2), "utf8"
    )
    print(out)


if __name__ == "__main__":
    run()
