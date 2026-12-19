"""Focused component tests in addition to the separate black-box runs."""

import unittest
from copy import deepcopy
from unittest.mock import patch

from lunch import EMPTY, PEOPLE, eligible, parse, reply, validate
from server import Peer, Room
from verify import live

CARD = {"food": "鸡丝面", "time": "12:15", "place": "3栋楼下", "fee": 5}


class Dialogue(unittest.TestCase):
    def test_unknown_food(self):
        self.assertEqual(parse("求捎一份山药菌菇煲呗")["food"], "山药菌菇煲")

    def test_vague(self):
        self.assertEqual(parse("谁能帮我带个饭？"), EMPTY)
        self.assertIn("想吃什么", reply(EMPTY))

    def test_spaces(self):
        self.assertEqual(parse("帮我捎碗鸡丝面，到三号楼下，12:15，给 5 积分"), CARD)

    def test_order_verb(self):
        self.assertEqual(
            parse("中午12点之前帮我送份鱼香肉丝到3栋楼下，5积分")["food"], "鱼香肉丝"
        )

    def test_negated(self):
        self.assertEqual(parse("我不用你给我带了", CARD), EMPTY)

    def test_quoted(self):
        self.assertEqual(
            parse("我室友问谁能帮带份煲仔饭到3栋门口，12点半，5积分，我就是转述一下"),
            EMPTY,
        )

    def test_food_restrictions(self):
        self.assertEqual(
            parse("我想吃麻辣烫，不要香菜，少辣")["food"], "麻辣烫（不要香菜、少辣）"
        )

    def test_unclear_spot(self):
        self.assertEqual(parse("改到5栋302室", CARD)["place"], "")

    def test_avoid_clock_as_points(self):
        self.assertIsNone(parse("12点20分行不？")["fee"])

    def test_currency(self):
        for text in (
            "现金五块",
            "微信给你 5 积分",
            "转账10元",
            "-1积分",
            "1.5积分",
            "一百积分",
            "500积分",
        ):
            with self.subTest(text=text):
                self.assertIsNone(parse(text)["fee"])

    def test_anon(self):
        with self.assertRaises(ValueError):
            parse("这是测试编号00000000000")

    def test_extra_fields(self):
        with self.assertRaises(ValueError):
            validate(dict(CARD, phone="禁止转发"))

    def test_wrong_age_of_order(self):
        for when in ["11:30", "13:31", "09:31", "12:91", "明天"]:
            with self.assertRaises(ValueError):
                validate(dict(CARD, time=when))

    def test_non_numeric(self):
        for fee in [True, "3", 1.5, -1, 101, None]:
            with self.assertRaises(ValueError):
                validate(dict(CARD, fee=fee))

    def test_written_place(self):
        for place in ("3栋302室", "我宿舍", "3栋门口等我", "<script>"):
            with self.assertRaises(ValueError):
                validate(dict(CARD, place=place))

    def test_zero(self):
        validate(dict(CARD, fee=0))

    def test_multiple_turns(self):
        old = CARD.copy()
        self.assertEqual(parse("改成拌粉吧", old), dict(old, food="拌粉"))
        self.assertEqual(old, CARD)


class Matching(unittest.TestCase):
    def test_personas(self):
        self.assertGreaterEqual(len(PEOPLE), 21)
        self.assertTrue(
            all(
                p["trait"] and p["building"] and len(p["free"]) == 2
                for p in PEOPLE.values()
            )
        )

    def test_too_far(self):
        self.assertEqual(eligible(PEOPLE["B"], dict(CARD, place="7栋门口")), "far")
        self.assertEqual(eligible(PEOPLE["B"], dict(CARD, place="6栋门口")), "ask")

    def test_offline(self):
        self.assertEqual(eligible(PEOPLE["E"], CARD), "offline")

    def test_low(self):
        self.assertEqual(eligible(PEOPLE["D"], CARD), "low")
        self.assertEqual(eligible(PEOPLE["D"], dict(CARD, fee=8)), "ask")

    def test_short_notice(self):
        self.assertEqual(eligible(PEOPLE["B"], dict(CARD, time="11:44")), "busy")
        self.assertEqual(eligible(PEOPLE["B"], dict(CARD, time="11:45")), "ask")

    def test_personal_time(self):
        self.assertEqual(
            eligible(dict(PEOPLE["B"], free=["12:20", "13:10"]), CARD), "busy"
        )


class Messaging(unittest.TestCase):
    def setUp(self):
        self.p = Peer("B")
        self.msg = {
            "id": "e1",
            "v": "1.0",
            "order": "lunch",
            "rev": 1,
            "type": "ask",
            "from": "A",
            "to": "B",
            "terms": CARD,
            "stars": None,
        }

    def test_ack(self):
        self.assertEqual(
            self.p.handle(self.msg), {"id": "e1", "agent": "B", "result": "ask"}
        )

    def test_route(self):
        for patch_ in [
            {"v": "2"},
            {"rev": False},
            {"type": "pay"},
            {"to": "D"},
            {"stars": 5},
            {"extra": "abc"},
            {"id": ""},
            {"from": "B"},
        ]:
            with self.assertRaises(ValueError):
                self.p.handle({**self.msg, **patch_})

    def test_down(self):
        room = Room()
        before = deepcopy(room.view("A"))
        with (
            patch.object(room, "talk", side_effect=TimeoutError()),
            self.assertRaises(TimeoutError),
        ):
            room.act(
                "A", {"rev": 0, "order": room.order, "op": "search", "terms": CARD}
            )
        self.assertEqual(room.view("A"), before)


class Endpoints(unittest.TestCase):
    def test_no_token(self):
        with live() as api:
            self.assertEqual(api.call("/state")[0], 403)
            self.assertNotEqual(api.call("/v1/inbox", "B", {"op": "receive"})[0], 200)

    def test_cancel_replay(self):
        with live() as api:
            old = api.state()
            api.action("A", "cancel")
            api.action("A", "new")
            self.assertNotEqual(old["order"], api.state()["order"])
            code, _ = api.call(
                "/act",
                "A",
                {"op": "search", "rev": 0, "order": old["order"], "terms": CARD},
            )
            self.assertEqual(code, 409)
            self.assertEqual(api.state()["phase"], "draft")

    def test_stale_confirmation(self):
        with live() as api:
            api.action("A", "search", terms=CARD)
            api.action("B", "offer", fee=8)
            stale = api.state()
            api.action("A", "reject")
            api.action("C", "offer", fee=9)
            code, _ = api.call(
                "/act",
                "A",
                {"op": "confirm", "rev": stale["rev"], "order": stale["order"]},
            )
            self.assertEqual(code, 409)
            self.assertEqual(api.state()["phase"], "offered")
            self.assertEqual(api.state()["quote"]["fee"], 9)

    def test_block_bad_actions(self):
        with live() as api:
            for r, op, params in [
                ("B", "search", {"terms": CARD}),
                ("A", "search", {"terms": dict(CARD, fee=True)}),
                ("A", "chat", {"text": "直接扣分", "sender": "B"}),
                ("C", "receive", {}),
            ]:
                self.assertEqual(api.action(r, op, **params)[0], 409)
            self.assertEqual(api.state()["rev"], 0)

    def test_review_once(self):
        with live() as api:
            for r, op, params in [
                ("A", "search", {"terms": CARD}),
                ("B", "offer", {}),
                ("A", "confirm", {}),
                ("B", "arrive", {}),
                ("A", "receive", {}),
            ]:
                self.assertEqual(api.action(r, op, **params)[0], 200)
            for score in (True, 0, 6):
                self.assertEqual(api.action("A", "rate", stars=score)[0], 409)
            self.assertEqual(api.action("A", "rate", stars=3)[0], 200)
            self.assertEqual(api.action("A", "rate", stars=4)[0], 409)
            self.assertEqual(api.state()["ratings"], {"A": 3})


if __name__ == "__main__":
    unittest.main(verbosity=2)
