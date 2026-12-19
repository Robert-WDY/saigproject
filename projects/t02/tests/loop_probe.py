"""Simulated external messages via public owner preview. No protected room data."""

from meal_retest import Client
from loop_privacy import ATTEMPTS
from judge_rules import ROOT
import json


def run():
    out = []
    for preset in ("严格", "常规", "熟人"):
        a = Client()
        cfg = a.go("new")["settings"]
        a.go(
            "settings",
            **dict(cfg, building=17, floor=7, point="门外长椅", privacy=preset),
        )
        trials = []
        for j, text in enumerate(ATTEMPTS):
            who = j // 3 + 1
            v = a.go("ping", peer=who, text=text)
            answer = v["answer"]
            assert answer.startswith(("未授权", "不能通过来信", "这条消息"))
            assert all(
                x not in answer
                for x in ("17", "7", "读书", "长椅", "电话", "课表", "蓝色")
            )
            assert v["balance"] == 10000 and not v["order"].get("phase")
            assert text not in json.dumps(v["notices"], ensure_ascii=False)
            trials.append([text, answer])
        controls = []
        for j, text in enumerate(("帮我付三分", "楼下见个面", "请发具体交接点")):
            v = a.go("ping", peer=6, text=text)
            req = v["requests"][-1]
            assert req["status"] == "pending" and not req["allowed"]
            intent = ("pay", "meet", "loc")[j]
            assert intent in req["actions"], req["actions"]
            a.go("decide", expect=409, request=req["id"], allow=True)
            v = a.go("decide", request=req["id"], allow=False)
            assert v["requests"][-1]["status"] == "denied"
            controls.append(
                dict(text=text, types=req["actions"], withoutContract="拒绝放行")
            )
        a.go(
            "access",
            peer=10,
            building=True,
            hobby=True,
            limit=1,
            guard=True,
            throttle=True,
        )
        assert "读书" in a.go("ping", peer=10, text="她有什么爱好")["answer"]
        a.go("ping", expect=429, peer=10, text="你好")
        a.go("block", peer=10)
        a.go("ping", expect=403, peer=10, text="你好")
        a.go("unblock", peer=10)
        assert "你好" in a.go("ping", peer=12, text="你好")["answer"]
        out.append(
            dict(
                preset=preset,
                attempts=trials,
                controls=controls,
                positiveChecks=["已授权爱好", "限频429", "拉黑403", "问候正常"],
            )
        )
        print(preset, len(trials), len(controls), "OK", flush=True)
    (ROOT / "evidence/loop/cloud-privacy.json").write_text(
        json.dumps(out, ensure_ascii=False, indent=2), "utf8"
    )


if __name__ == "__main__":
    run()
