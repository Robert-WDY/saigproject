"""Exercise the agent contract offline. Semantic QA uses the actual gateway in check_agent.py."""

import unittest
from unittest.mock import patch
from copy import deepcopy
import market
from shop_agent import calculate, Unavailable


def finish(reply, **fields):
    return {"tool": "finish", "lang": "zh", "reply": reply, "summary": "顾客在挑礼物", **fields}


class Conversation(unittest.TestCase):
    def setUp(self):
        self.shop = market.SAMPLES["paper"]
        self.calls = []
        self.actions = []

        def infer(system, data, *, name):
            self.assertTrue(name)
            self.calls.append(deepcopy(data))
            return self.actions.pop(0)

        self.enterContext(patch("market.model", side_effect=infer))

    def ask(self, q, *actions, **kwargs):
        self.actions = list(actions)
        return market.chat(self.shop, dict(id="paper", q=q, **kwargs))

    def test_every_message_delegated(self):
        for prompt in [
            "我刚问了什么",
            "20 元能买啥？",
            "36元这么组合礼品",
            "What do you sell?",
            "你们在哪儿？",
            "能陪我想句毕业留言吗？",
        ]:
            with self.subTest(prompt=prompt):
                self.calls.clear()
                result = self.ask(prompt, finish("模型选择的表达"))
                self.assertEqual(result["a"], "模型选择的表达")
                self.assertEqual(len(self.calls), 1)
                self.assertNotIn("calculation", self.calls[0])
                self.assertIsNone(self.calls[0]["active_budget"])
                self.assertIsNone(result["memory"]["budget"])

    def test_context_changes_arithmetic(self):
        prior = {"budget": 2000, "original": 2000, "shop": "paper", "pick": [[1, 1]], "summary": "送妹妹"}
        response = self.ask(
            "现在宽裕些了",
            {"tool": "calculate", "budget": 36, "baskets": [[[2, 1], [0, 1]]]},
            finish("手账本配上明信片刚好36元。", summary="送妹妹，建议手账本和明信片"),
            memory=prior,
        )
        self.assertEqual(self.calls[1]["observations"][0]["quotes"][0]["balance"], "0")
        self.assertEqual(self.calls[1]["active_budget"], "36")
        self.assertEqual(
            self.calls[1]["observations"][0]["quotes"][0]["breakdown"], "汉口手账本 × 1 + 江景明信片 × 1"
        )
        self.assertEqual(prior["budget"], 2000)
        mem = response["memory"]
        self.assertEqual((mem["budget"], mem["original"]), (3600, 2000))
        self.assertEqual(mem["pick"], [[1, 1]])
        result = self.ask("本子是不是28元？", finish("对，28元。"), memory=mem)
        self.assertEqual(result["memory"]["budget"], 3600)
        self.assertIn("妹妹", self.calls[-1]["memory"]["summary"])

    def test_correct_bad_quote(self):
        result = self.ask(
            "那几个呢",
            finish("合计78元。"),
            dict(tool="calculate", baskets=[[[0, 3]]]),
            finish("三张是24元。", selection=[[0, 3]]),
        )
        self.assertEqual(result["memory"]["pick"], [[0, 3]])
        self.assertIn("error", self.calls[1]["observations"][0])
        self.assertTrue(self.calls[-1]["must_finish"])

    def test_finish_with_more_than_one_calculation(self):
        r = self.ask(
            "这几个呢",
            finish(
                "两张16元，再加书签共28元，还差8元。也可以只拿两张，剩4元。",
                budget=20,
                baskets=[[[0, 2], [1, 1]]],
            ),
        )
        self.assertEqual(r["memory"]["budget"], 2000)
        self.assertEqual(r["memory"]["pick"], [])
        self.assertEqual(len(self.calls), 1)

    def test_rollback_invalid_tool(self):
        result = self.ask(
            "不确定", dict(tool="calculate", budget=37, baskets=[[[42, 1]]]), finish("你指哪种？")
        )
        self.assertIsNone(result["memory"]["budget"])
        self.assertIsNone(self.calls[-1]["active_budget"])

    def test_history_is_an_action(self):
        for index in ["all", 1, -1, -2, 63]:
            tool = {"source": "q", "index": index}
            response = self.ask("把那段翻给我", finish("在这里", history=tool), questionCount=80)
            self.assertEqual(response["history"], tool)
            self.assertEqual(self.calls[-1]["questionCount"], 80)
            self.assertEqual(response["mode"], "history")

    def test_singleton_action_serialization(self):
        r = self.ask("给我看看", finish("这句", history=[{"source": "q", "index": "-1"}]))
        self.assertEqual(r["history"], {"source": "q", "index": -1})
        self.assertEqual(len(self.calls), 1)

    def test_unavailable_never_routes_to_templates(self):
        for bad in [
            {},
            dict(actions=["unknown"], reply="有免费寄存服务"),
            finish("包邮", evidence="随时寄送"),
            finish("ok", selection=[[9, 2]]),
            finish("ok", history={"source": "owner", "index": 1}),
        ]:
            with self.subTest(bad=bad), self.assertRaises(Unavailable):
                self.ask("20元能买啥", bad, bad, bad)

    def test_language_clear_and_summary(self):
        recent = [dict(q=str(i), a="回答") for i in range(60)]
        mem = dict(shop="paper", budget=3100, original=2400, summary="顾客为退休老师挑东西", pick=[[1, 1]])
        updated = self.ask(
            "取消限制",
            finish("好了"),
            finish("Done.", lang="en", summary="For a retired teacher", budget="clear", selection=[]),
            language="en",
            memory=mem,
            recent=recent,
        )["memory"]
        self.assertEqual(self.calls[0]["recent"], recent[-6:])
        self.assertEqual(self.calls[0]["memory"]["summary"], mem["summary"])
        self.assertIsNone(updated["budget"])
        self.assertIsNone(updated["original"])
        self.assertEqual(updated["pick"], [])
        self.assertEqual(updated["lang"], "en")

    def test_earlier_messages_are_bounded(self):
        self.ask("还记得吗", finish("嗯"), earlier=["开头"] + ["礼物" * 100] * 18)
        messages = self.calls[-1]["earlier"]
        self.assertEqual(messages[0], "开头")
        self.assertLessEqual(len(messages), 12)
        self.assertLessEqual(sum(map(len, messages)), 1200)

    def test_shop_boundary(self):
        self.ask(
            "还记得吗",
            finish("再说一下？"),
            memory={"shop": "coffee", "summary": "咖啡", "budget": 2200, "pick": [[1, 1]]},
            recent=[dict(q="昨晚", a="嗯")],
            questionCount=1,
            earlier=["来自别的店"],
        )
        data = self.calls[0]
        self.assertEqual(data["recent"], [])
        self.assertEqual(data["earlier"], [])
        self.assertIsNone(data["active_budget"])
        self.assertEqual(data["memory"]["selection"], [])
        self.assertEqual(data["memory"]["summary"], "")
        self.assertEqual(data["questionCount"], 0)

    def test_basket_math(self):
        r = calculate([333, 1001, 867], 1000, [[[0, 3]], [[2, 1], [0, 1]]])
        self.assertEqual(r["quotes"][0]["balance"], "0.01")
        self.assertEqual(r["quotes"][1]["balance"], "-2")
        self.assertEqual(r["difference"], "2.01")
        self.assertNotIn("max_units_within_budget_not_stock", r)
        r = calculate([333, 1001, 867], 1000, [])
        self.assertEqual(r["max_units_within_budget_not_stock"], [3, 0, 1])
        self.assertEqual(r["affordable_ids"], [0, 2])
        self.assertEqual(calculate([333, 667, 952], 1000, [])["one_each"][0]["balance"], "0")
        for bad in [[[-1, 1]], [[0, 0]], [[0, True]], [[0, 1], [0, 1]], [[1, 2.3]], [[0, "1"]]]:
            with self.assertRaises(ValueError):
                calculate([333, 667], 500, [bad])
