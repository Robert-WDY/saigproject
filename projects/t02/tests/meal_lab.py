"""Isolated synthetic meal A2A test. No order, location grant or payment."""

import json, uuid
from urllib.request import Request, urlopen

base = "https://projects.wuduoyi.cn/t02/"


def post(url, data, headers=None):
    request = Request(
        base + url,
        json.dumps(data).encode(),
        {"Content-Type": "application/json", **(headers or {})},
    )
    with urlopen(request, timeout=32) as response:
        return json.load(response)


def ident():
    return str(uuid.uuid4())


def run():
    headers = {
        "A2A-Version": "1.0",
        "X-T02-Skill": "campus.meal",
        "Authorization": "Bearer " + post("api/lab", {})["token"],
    }
    context = ident()
    brief = dict(
        dish="鸡腿饭",
        shop="一食堂",
        avoid="不辣",
        backup="不替换",
        menu=dict(dish=14, backup=0),
        mode="楼下自取",
        area="东区",
        minutes=30,
        offer=3,
    )

    def ask(peer, action, **extra):
        card = json.load(
            urlopen(base + f"agents/{peer}/.well-known/agent-card.json", timeout=10)
        )
        assert any(x["id"] == "campus.meal" for x in card["skills"])
        rpc = f"agents/{peer}/rpc"
        assert card["supportedInterfaces"][0]["url"] == base + rpc
        data = dict(action=action, brief=brief, history=[], **extra)
        msg = dict(
            role="ROLE_USER",
            messageId=ident(),
            contextId=context,
            parts=[dict(mediaType="application/json", data=data)],
        )
        req = dict(
            jsonrpc="2.0", method="SendMessage", id=ident(), params=dict(message=msg)
        )
        res = post(rpc, req, headers)
        if "error" in res:
            raise RuntimeError(res["error"])
        task = res["result"]["task"]
        assert task["contextId"] == context and res["id"] == req["id"]
        print(action, task["status"]["message"]["parts"][1]["data"]["action"])
        return dict(req=req, res=res)

    first = ask(2, "offer")
    q = first["res"]["result"]["task"]["status"]["message"]["parts"][1]["data"]
    if q["action"] == "decline":
        return [first]
    proposal = dict(
        action="offer",
        use="原菜",
        cost=14,
        fee=q["fee"],
        eta=q["eta"],
        item="鸡腿饭",
        say="请核对提议。",
    )
    return [first, ask(0, "judge", proposal=proposal)]


if __name__ == "__main__":
    run()
