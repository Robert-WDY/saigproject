"""Regression for the default conversational entry point. No gateway usage."""
import tempfile
import unittest
from pathlib import Path

import httpx
from saig_core import Agent, Conflict, Store, examples


class Stream:
    name = "fake"

    def __init__(self, *runs):
        self.runs = list(runs)
        self.seen = []

    async def chunks(self, messages):
        self.seen.append(messages)
        for piece in self.runs.pop(0):
            if isinstance(piece, Exception):
                raise piece
            yield piece


class Chat(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.agent = Agent(examples(), Store(Path(folder.name)/"sessions.db"), Stream())

    async def test_help_does_not_require_gateway(self):
        for scene in self.agent.scenes:
            r = await self.agent.chat(scene, "a", "你有什么功能")
            self.assertEqual(r["route"], "greeting")
            self.assertIn("可以", r["answer"])
        self.assertFalse(self.agent.model.seen)

    async def test_followup_and_memory(self):
        self.agent.model = Stream(["周六", "去江边吗？"], ["周日去江边吗？"])
        await self.agent.chat("chat", "a", "叫我可可")
        await self.agent.chat("chat", "a", "改叫我小路")
        events = []
        async def collect(kind, data):
            events.append(data["text"])
        r = await self.agent.chat("chat", "a", "写一句周六去江边的邀请", collect)
        self.assertEqual("".join(events), r["answer"])
        self.assertEqual(r["sources"], [])
        r = await self.agent.chat("chat", "a", "换成周日")
        self.assertEqual(r["route"], "chat")
        seen = self.agent.model.seen[-1]
        self.assertIn("小路", seen[1]["content"])
        self.assertEqual(seen[-2]["content"], "周六去江边吗？")
        self.assertEqual(seen[-1]["content"], "换成周日")
        self.assertIn("小路", (await self.agent.chat("chat", "a", "我叫什么"))["answer"])

    async def test_retry_before_first_chunk_only(self):
        self.agent.model = Stream([httpx.ReadTimeout("late")], ["好呀"])
        r = await self.agent.chat("chat", "a", "陪我说会儿话")
        self.assertEqual(r["answer"], "好呀")
        self.agent.model = Stream(["断了",httpx.ReadError("broken")])
        with self.assertRaises(Conflict):
            await self.agent.chat("chat", "a", "接着说")
        self.assertEqual(self.agent.history("chat","a")["seq"], 1)

    async def test_local_and_business_boundary(self):
        r = await self.agent.chat("chat", "a", "随便说个冷笑话", mode="local")
        self.assertEqual(r["route"], "offline")
        r = await self.agent.chat("chat", "a", "巴公房子谁建的")
        self.assertEqual(r["sources"][0]["key"],"S42")
        self.assertIn("1910", (await self.agent.chat("chat","a","哪年建成"))["answer"])
        self.assertFalse(self.agent.model.seen)
