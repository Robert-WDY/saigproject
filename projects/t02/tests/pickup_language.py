"""Additional regression for spoken package descriptions. No model or network required."""

from pathlib import Path
import sys, json

HERE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(HERE))

from understand import parse
from campus import terms, Refusal

FLOWER = "豚豚，帮我问问今天中午有没有同学顺路经过东门花店，能把我订好付过钱的那束向日葵带到图书馆门口吗？十二点四十之前送到就行，我出 9 个积分。"
CASES = [
    (FLOWER, "花店", "一束向日葵", True),
    (
        "午休去西门乐器店取我预订的那支竹笛，13:40之前送到南门，6积分。",
        "乐器店",
        "一支竹笛",
        False,
    ),
    (
        "帮我从北门运动用品店取那副护膝，我已付过钱了，17:50前东门接，我给五分。",
        "运动用品店",
        "一副护膝",
        True,
    ),
    (
        "西门美术用品店，顺便捎两块橡皮到北门，18:25 前，给 6 积分。",
        "美术用品店",
        "两块橡皮",
        False,
    ),
    (
        "东门那家手工店取那个木雕，我付过钱了吗？16:00 前送到体育馆门口，9 分。",
        "手工店",
        "一个木雕",
        False,
    ),
    (
        "帮我从西门的乐器店捎这支口琴，没付过钱，14:35到东门，5分。",
        "乐器店",
        "一支口琴",
        False,
    ),
]


def run():
    checks = []
    for text, shop, obj, paid in CASES:
        card, route = parse(text, {})
        assert card.get("item") == obj and card.get("kind") == "取件", (text, card)
        assert (
            card["pickup"]["counter"] == shop and card["pickup"]["prepaid"] is paid
        ), (text, card)
        assert terms(card) == card
        checks.append(dict(text=text, card=card, route=route))
    old = checks[0]["card"]
    note = parse("麻烦提醒一下，花束别压着了。", old)[0]
    assert note == dict(old, item="一束向日葵（请勿挤压）"), note
    assert parse("请勿挤压", note)[0] == note
    assert parse("去掉搬运备注", note)[0] == old
    assert (
        parse("请轻拿轻放，记得竖着拿，别折弯", old)[0]["item"]
        == "一束向日葵（请勿折叠、轻拿轻放、保持直立）"
    )
    assert terms(note) == note
    for phrase in (
        "12:20 才能取",
        "12:20 后可取货",
        "最早可取时间是12:20",
        "12:20 起才可以取",
        "12:20 开始才可以取",
    ):
        ready = parse(phrase, note)[0]
        assert ready["pickup"]["ready"] == "12:20" and ready["time"] == "12:40", ready
    both = parse("12:20 才能拿，12:28 之前要取走，12:40 送到。", note)[0]
    assert (
        both["pickup"]["ready"] == "12:20"
        and both["pickup"]["by"] == "12:28"
        and both["time"] == "12:40"
    )
    assert parse("随时可取。", ready)[0] == note
    for correction in ("取消最早取件", "随时可以取", "取件不限开始"):
        assert parse(correction, dict(ready, after="12:30"))[0] == dict(
            note, after="12:30"
        )
    for correction in [
        "说错了，我还没付钱。",
        "我不确定付过钱没有。",
        "刚才说错，是西门乐器店。",
    ]:
        changed, _ = parse(correction, old)
        assert changed["pickup"]["prepaid"] is False, changed
    assert parse("改成12:50前。", old)[0]["pickup"] == old["pickup"]
    for text in [
        "帮忙把东门的小店里那件东西带到图书馆门口，下午三点，5积分",
        "东门文具店取一件东西送到南门，20:00，8积分。",
    ]:
        d, _ = parse(text, {})
        assert not d["item"], d
    for text in [
        "从西门的店里帮我取那张学生证，送到南门",
        "北门花店已付款，取件码是五四零八。",
    ]:
        try:
            d, _ = parse(text, {})
        except Refusal:
            continue
        assert not d["item"]
    for cash in ("给你两块钱", "给你两块", "付两块五毛", "给你2元"):
        try:
            parse("取橡皮，" + cash, {})
        except Refusal:
            continue
        raise AssertionError(cash)
    return dict(
        paymentRequestsRejected=4,
        handlingNote=note,
        pickupWindow=both,
        examples=checks,
        paymentCorrections=3,
        keptPaymentOnTimeChange=True,
        withheld=4,
    )


if __name__ == "__main__":
    r = run()
    print(
        "OK", len(r["examples"]), "new drafts, payment corrections and withheld terms"
    )
    (HERE / "evidence" / "pickup-language.json").write_text(
        json.dumps(r, ensure_ascii=False, indent=2), "utf8"
    )
