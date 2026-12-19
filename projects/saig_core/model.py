"""One pooled streaming client per service. Only validated lines leave the engine."""
import json
import os

import httpx


class Flash:
    def __init__(self, key=None, model=None):
        self.key = key if key is not None else os.environ.get("SAIG_API_KEY")
        self.name = model or os.getenv("SAIG_MODEL", "qwen3.8-flash")
        self.client = httpx.AsyncClient(timeout=httpx.Timeout(16, connect=5), trust_env=False)

    async def close(self):
        await self.client.aclose()

    async def chunks(self, messages):
        body = dict(model=self.name, messages=messages, temperature=0.15, stream=True,
                    enable_thinking=False, chat_template_kwargs={"enable_thinking": False},
                    max_tokens=1000)
        async with self.client.stream(
            "POST", "https://llm.markyin.com/v1/chat/completions",
            headers={"Authorization": "Bearer " + self.key}, json=body
        ) as response:
            response.raise_for_status()
            finished = False
            async for line in response.aiter_lines():
                if not line.startswith("data:"):
                    continue
                raw = line[5:].strip()
                if raw == "[DONE]":
                    finished = True
                    break
                obj = json.loads(raw)
                if "error" in obj:
                    raise ValueError("上游异常")
                for c in obj.get("choices", []):
                    if c.get("finish_reason") == "length":
                        raise ValueError("回答未完成")
                    if c.get("finish_reason") == "stop":
                        finished = True
                    text = c.get("delta", {}).get("content")
                    if text:
                        yield text
            if not finished:
                raise ValueError("上游提前结束")

    async def lines(self, messages):
        from contextlib import aclosing
        buf = ""
        async with aclosing(self.chunks(messages)) as stream:
            async for text in stream:
                buf += text
                while "\n" in buf:
                    part, buf = buf.split("\n", 1)
                    if part.strip():
                        yield part.strip()
        if buf.strip():
            yield buf.strip()
