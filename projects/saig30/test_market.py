import unittest
from unittest.mock import patch

import market as m


class TestMarket(unittest.TestCase):
    def setUp(self):
        self.s = m.SAMPLES["paper"]
        self.mem = {}
        mock = patch("market.model", return_value={})
        self.model = mock.start()
        self.addCleanup(mock.stop)

    def test_guard(self):
        for s in [
            "全网最低价",
            "百分之百治愈",
            "特 效",
            "包治百病",
            "全市最好",
            "保证瘦身",
            "降糖茶",
            "无添加",
            "永久有效",
        ]:
            with self.assertRaises(ValueError):
                m.shop({**self.s, "note": s})
            with self.assertRaises(ValueError):
                m.draft(s)
        with self.assertRaises(ValueError):
            m.shop({**self.s, "items": [dict(name="茶", price="0")]})

    def test_draft(self):
        d, mode = m.draft("我叫桃桃。卖花茶九元，果汁12.50元。西街口，周日十点到六点。")
        self.assertEqual([i["price"] for i in d["items"]], ["9", "12.5"])
        self.assertEqual(mode, "rule")

    def test_extract(self):
        self.model.return_value = dict(
            name="猫猫",
            items=[dict(name="果汁", price="18"), dict(name="茶", price="9")],
            note="免费赠送礼物",
        )
        d, _ = m.draft("我叫猫猫。果汁八块。东街，周日9点到六点。")
        self.assertEqual(d["items"], [dict(name="果汁", price="")])
        self.assertFalse(d["note"])

    def test_sample_data(self):
        self.assertEqual(len(m.SAMPLES), 5)
        for s in m.SAMPLES.values():
            self.assertEqual(s, m.shop(s))


if __name__ == "__main__":
    unittest.main()
