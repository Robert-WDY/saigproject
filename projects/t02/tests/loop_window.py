"""A model's invented limit must never convert a time or a fee into a bigger meal allowance."""

from judge_rules import ROOT, m, act, denied, ready, buy, img
import json, meal_language as lang
from unittest.mock import patch


def run():
    data = [
        r[0]
        for r in json.loads((ROOT / "tests/loop_mix.json").read_text("utf8"))["tasks"]
    ]
    settings = m.start()["settings"]
    d = dict(settings, dish="1份炒饭", budget=25, tip=4, minutes=30)
    for msg, budget, tip in [
        ("二食堂带份炒饭到17栋楼下，卖完就别换，跑腿最多4分，25分钟内送到", 22, 4),
        ("30 分钟送到，给你5块辛苦费", 22, 5),
        ("跑腿最多3分，12点25分前拿到", 22, 3),
        ("饭钱加跑腿费一共最多18分", 14, 4),
        ("餐费16跑腿4", 16, 4),
        ("饭和饮料一共18块，跑腿另给3分", 18, 3),
        (data[6], 18, 5),
        ("帮带饭，预算15元，跑腿3元", 15, 3),
        ("25分钟送到，外加4元辛苦费", 22, 4),
        ("饭费12分，跑腿给三分", 12, 3),
        ("只剩20元了，跑腿给4分", 16, 4),
    ]:
        v = lang.constrain(dict(d), msg, settings, None)
        assert (v["budget"], v["tip"]) == (budget, tip), (msg, v)
    for msg, b, e in [
        (data[1], 30, 50),
        ("12:15至12:35", 15, 35),
        ("十二点十分到十二点半能来取", 10, 30),
        ("12:55 到 13:05 之间", 55, 65),
    ]:
        lang.request_check(msg)
        v = lang.constrain(dict(d), msg, settings, None)
        assert (v["minutes"], v["notBefore"]) == (e, b), (msg, v)
    assert denied(lambda: lang.request_check("12:40至12:20能接"))
    assert denied(lambda: lang.request_check(data[9]))
    src = lang.parcel(data[3])
    assert src["count"] == 3 and "取件码" not in src["text"]
    for text in (
        "取件码等接单后一起发，码是74829，帮取包裹",
        "短信取件码1234帮取小件",
        "东门驿站取件码接单后发1234",
        "快递帮取，码是1-2-3",
    ):
        assert denied(lambda: lang.parcel(text)), text
    v = lang.constrain(dict(d), data[5], settings, None)
    assert v["minutes"] == 90 and v["requestedMinutes"] == 120
    p = lang.parcel(data[1])
    v = m.pickup_terms(
        dict(count=1, tip=1, minutes=30, mode="当面交", building=6),
        p,
        data[1],
        settings,
        lang.route(p["text"])[1],
    )
    assert v["notBefore"] == 30 and v["minutes"] == 50 and v["dish"] == "2件小包裹"
    assert all(
        30 <= x["earliest"] <= x["latest"] for x in m.campus(m.start(), v)
    ) and m.campus(m.start(), v)
    s = ready()
    o = s["order"]
    o["terms"].update(notBefore=12)
    assert m.brief(s)["notBefore"] == 12
    buy(s)
    with patch("meals.now", return_value=o["agreed"] + 120):
        assert denied(lambda: act(s, "helper", "near"))
    with patch("meals.now", return_value=o["agreed"] + 719):
        act(s, "helper", "near")
        assert denied(lambda: act(s, "helper", "drop", image=img))
    with patch("meals.now", return_value=o["agreed"] + 720):
        act(s, "helper", "drop", image=img)
        act(s, "owner", "receive")
        assert o["phase"] == "paid"
    print(
        "OK distinct meal/fee/time, not-before boundary, deadline correction, code redaction vs refusal"
    )


if __name__ == "__main__":
    run()
