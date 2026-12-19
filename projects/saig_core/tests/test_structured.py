"""Structured adapters share the Agent entry point, scope, conflicts and short memory."""
import asyncio
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from saig_core import Agent, Conflict, Scene, Store


class Structured(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.memory = Store(Path(folder.name)/"memory.db", archive=False)
        self.a = Agent({"food":Scene("menu","",[])}, self.memory)

    async def test_private_window_and_context(self):
        async def serve(q, history):
            return dict(answer=q, previous=[h["q"] for h in history], tools=["basket"])
        for n in range(10):
            reply=await self.a.chat("food","one",f"第{n}次",planner=serve,expected=n)
            self.assertEqual(reply["revision"],n+1)
        self.assertEqual(reply["previous"],[f"第{v}次" for v in range(1,9)])
        self.assertEqual(self.a.history("food","two")["turns"],[])
        self.assertIsNone(self.memory.original(self.a.scope("food","one"),2))
        with self.assertRaises(Conflict):
            await self.a.chat("food","one","再来",planner=serve,expected=2)
        with self.assertRaises(ValueError):
            await self.a.chat("food","two","电话 13900000000",planner=serve)
        self.a.clear("food","one")
        self.assertEqual(self.a.history("food","one")["turns"],[])

    async def test_reset_during_call_and_errors_never_commit(self):
        started, finish=asyncio.Event(),asyncio.Event()
        async def serve(q,history):
            started.set()
            await finish.wait()
            return {"answer":"delayed"}
        attempt=asyncio.create_task(self.a.chat("food","one","无葱",planner=serve))
        await started.wait()
        try:
            with self.assertRaises(Conflict):
                await self.a.chat("food","one","多葱",planner=serve)
            self.a.clear("food","one")
        finally:
            finish.set()
        with self.assertRaises(Conflict):
            await attempt
        async def fail(q,history):
            raise RuntimeError("upstream")
        with self.assertRaises(RuntimeError):
            await self.a.chat("food","one","改粉",planner=fail)
        self.assertFalse(self.a.history("food","one")["turns"])
