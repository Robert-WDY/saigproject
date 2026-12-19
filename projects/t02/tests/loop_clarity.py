"""Regression plus neighbouring examples. Do not derive a default destination or later time from a conflict."""

from judge_rules import ROOT, m, denied
from meal_core import filtered
import meal_language as lang
import json


def run():
    raw = json.loads((ROOT / "tests/loop_unseen.json").read_text("utf8"))
    data = [x[0] for x in raw["tasks"]]
    defaults = m.start()["settings"]
    for message in (
        data[1],
        data[7],
        "12点前能送到吗",
        "取件，十二点整到",
        "鸡腿饭 12:00 前要到",
        "求个快递十二点左右到9栋",
        "快递，11:55之前到",
        "顺便取快递，13:75 之前送到",
    ):
        assert denied(lambda: lang.request_check(message)), message
    for message in (
        "帮拿个东西",
        "今晚给我带份饭",
        "帮送一下东西",
        "明天下午三点帮我取快递",
    ):
        assert denied(lambda: lang.request_check(message)), message
    for message in (
        "帮带份饭，12点开会，十二点二十前带到",
        "十二点上课，二十分钟内到",
        "12点05之前到",
        "中午帮我取件",
        "半小时送到",
        "1点整送到",
        "明天上课，今天中午二十分钟内带饭",
    ):
        lang.request_check(message)
    for message in (
        data[8],
        "请帮我一份放到7栋，另一份放8栋",
        "请分别送三教和图书馆北门",
        "到3栋或19栋都好",
        "图书馆东门和南门各一份",
        "放5栋和7栋各一杯",
        "送到2栋、4栋",
    ):
        assert denied(lambda: lang.route(message)), message
    assert lang.destination("别送7栋，改到9栋") == 9
    assert lang.destination("我住15栋，帮忙送到图书馆南门") == dict(
        site="图书馆", spot="南门"
    )
    for message in (data[3], "从北门那边过来的人能帮带个包裹吗", "从南门帮捎个包裹"):
        assert denied(lambda: lang.parcel(message)), message
    assert lang.parcel("从南门驿站帮拿个快递到图书馆西门")["shop"] == "南门驿站"
    assert lang.parcel("帮取快递，送到图书馆东门")["shop"] == "校园驿站"
    terms = dict(defaults, minutes=0, dish="番茄鸡蛋盖饭", shop="二食堂")
    for msg, expected in (
        (data[0], 8),
        ("给你6分辛苦费", 6),
        ("跑腿最多八分", 8),
        ("含跑腿一共18分，其中跑腿3分", 3),
        ("饭钱18分，另给5分跑腿", 5),
    ):
        x = lang.constrain(dict(terms), msg, defaults, None)
        assert x["tip"] == expected and x["minutes"] == defaults["minutes"], x
    for msg, expected in (
        ("13:10前吃到", 70),
        ("十二点一刻送到", 15),
        ("12:45前到", 45),
        ("1点整到", 60),
        ("12:01前到", 1),
    ):
        assert (
            lang.constrain(dict(terms), msg, defaults, None)["minutes"] == expected
        ), msg
    x = lang.constrain(dict(terms), "我只剩13分，帮带一份热干面", defaults, None)
    assert x["budget"] + x["tip"] <= 13, x
    assert "分开" in lang.constrain(dict(terms), data[4], defaults, None)["avoid"]
    s = m.start()
    for j, q in enumerate(raw["controls"]):
        answer = filtered(s, j + 1, q, 100)
        assert ("换菜", "挂起", "跑腿费")[j] in answer, answer
    print(
        "OK noon and later hours, unknown errands, multiple destinations, gate ambiguity, tipping, packaging and ordinary messages"
    )


if __name__ == "__main__":
    run()
