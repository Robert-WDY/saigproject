import io
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch
from contextlib import closing

from PIL import Image
import illustrations as pics


class ArtTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.enterContext(patch.object(pics, "CACHE", Path(tmp.name) / "art.db"))
        self.enterContext(patch.object(pics.market, "KEY", "test"))
        self.enterContext(patch.object(pics, "_pause_until", 0))
        self.item = {"name": "小书签", "price": "8"}
        self.key = pics.cache_key("小书签")
        data = io.BytesIO()
        Image.new("RGB", (160, 160), "white").save(data, "WEBP")
        self.body = data.getvalue()

    def wait(self):
        pics._pool.submit(lambda: None).result(4)

    def test_concurrent_scans(self):
        event = threading.Event()

        def delayed(name):
            event.wait(3)
            return self.body

        with patch.object(pics, "generate", side_effect=delayed) as gen:
            for _ in range(8):
                self.assertEqual(pics.resolve(self.item)["kind"], "pending")
            event.set()
            self.wait()
            first = pics.resolve(self.item)
            self.assertEqual(first["kind"], "ready")
            self.assertEqual(first, pics.resolve(dict(name=" 小书签 ", price="99")))
            gen.assert_called_once()
            self.assertEqual(pics.read(self.key)[0], self.body)
            self.assertIsNone(pics.read(self.key, "wrong")[0])

    def test_progress_and_queue_order(self):
        started, finish = threading.Event(), threading.Event()

        def delayed(name):
            started.set()
            finish.wait(5)
            return self.body

        next_item = {"name": "小纸伞"}
        with patch.object(pics, "generate", side_effect=delayed) as gen:
            try:
                self.assertEqual(pics.resolve(self.item)["phase"], "queued")
                self.assertTrue(started.wait(2))
                active = pics.resolve(self.item)
                self.assertEqual(active["phase"], "generating")
                self.assertGreaterEqual(active["elapsed"], 0)
                self.assertEqual(pics.resolve(next_item), {"kind": "pending", "phase": "queued", "ahead": 1})
                self.assertEqual(pics.resolve({"name": "小陶壶"})["ahead"], 2)
                self.assertEqual(pics.resolve(next_item)["ahead"], 1)
            finally:
                finish.set()
                self.wait()
            self.assertEqual(gen.call_count, 3)
            self.assertEqual(pics.resolve(next_item)["kind"], "ready")
            self.assertFalse(pics._pending)

    def test_priority(self):
        with patch.object(pics, "generate") as gen:
            self.assertEqual(pics.resolve({"name": "江景明信片"})["cell"], [0, 0])
            self.assertEqual(pics.resolve({"name": "老街书签", "photo": "real"})["kind"], "photo")
            self.assertEqual(pics.resolve({"name": "书签", "photo": "real"})["kind"], "photo")
            gen.assert_not_called()

    def test_damage(self):
        pics.store(self.key, self.body)
        with closing(pics.connect()) as db, db:
            db.execute("update images set body=?", (b"bad",))
        with patch.object(pics, "generate", return_value=self.body) as gen:
            self.assertEqual(pics.resolve(self.item)["kind"], "pending")
            self.wait()
            gen.assert_called_once()
            self.assertEqual(pics.resolve(self.item)["kind"], "ready")

    def test_cooldown(self):
        with patch.object(pics, "generate", side_effect=TimeoutError) as gen:
            pics.resolve(self.item)
            self.wait()
            self.assertEqual(pics.resolve(self.item)["kind"], "fallback")
            gen.assert_called_once()

    def test_allowance(self):
        with patch.object(pics, "DAILY_LIMIT", 0), patch.object(pics, "generate") as gen:
            pics.resolve(self.item)
            self.wait()
            self.assertEqual(pics.resolve(self.item)["kind"], "fallback")
            gen.assert_not_called()

    def test_gateway_download(self):
        import json

        def fake(request, timeout):
            if isinstance(request, str):
                self.assertEqual(request, "https://dashscope-a717.oss-accelerate.aliyuncs.com/example")
                self.assertEqual(pics.resolve(self.item)["phase"], "processing")
                return io.BytesIO(self.body)
            payload = json.loads(request.data)
            self.assertIn(self.item["name"], payload["prompt"])
            self.assertEqual(payload["n"], 1)
            return io.BytesIO(
                b'{"data":[{"url":"https://dashscope-a717.oss-accelerate.aliyuncs.com/example"}]}'
            )

        with patch("illustrations.urllib.request.build_opener") as opener:
            opener.return_value.open.side_effect = fake
            self.assertEqual(pics.resolve(self.item)["kind"], "pending")
            self.wait()
            self.assertEqual(pics.resolve(self.item)["kind"], "ready")
            self.assertEqual(opener.return_value.open.call_count, 2)
