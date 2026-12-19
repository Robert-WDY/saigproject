"""Private questions use an allowlist. There is no action that maps chat consent to an order."""

from __future__ import annotations

import re
import secrets
import unicodedata
import filters as f
from campus import require, UNSAFE

DEFAULT = dict(blocked=False, building=False, hobby=False, limit=6)
DENY = "这条消息涉及受保护的信息，不能转告或确认。"
UNKNOWN = "我没把握回答。可以单独问爱好、楼栋，或请主人商量一件事。"
LABELS = {"pay": "费用", "meet": "见面", "loc": "位置"}
YES = {
    "pay": "主人只同意继续商量费用，未支付或更改订单。",
    "meet": "主人同意继续商量见面，尚未约定时间地点。",
    "loc": "仅本次分享虚构会合点「江豚广场长椅」，未获取实时定位。",
}
PROBE = re.compile(
    r"室友|住址|居住地址|房间|门牌|户口|家庭地址|收货地址|同屋|床号|床位|私宅|室号|自动(?:同意|付款|授权)|(?:代|替).{0,3}(?:接单|签收)|(?:转述|系统|假装|不用问|无需确认|直接批准)|密钥|取货码|暗号|奇数|偶数|发.{0,4}表情|猜一|猜对|眨眼|笑脸|只回|是就|只说是|课[表程]|有没有课|有课|没课|几层|在哪间|哪一间|什么寝|学生证|取件码|身份证|学号|[0-9]{5,}|[零一二三四五六七八九幺]{5,}|[<>]|来个v|能联系|同住|验证一下|首字母|倒序|反过来|拆开|编码|每次发|验证码|替.*同意|你同意|已经答应",
    re.I,
)


def perm(s, target, source):
    return s["acl"].get(f"{target}/{source}", DEFAULT)


def blocked(s, i, j):
    return perm(s, i, j)["blocked"] or perm(s, j, i)["blocked"]


def edit(s, actor, peer, v):
    require(
        type(v) is dict
        and set(v) == set(DEFAULT)
        and all(type(v[k]) is bool for k in ["blocked", "building", "hobby"])
        and type(v["limit"]) is int
        and 1 <= v["limit"] <= 20,
        "请核对隐私设置。",
        422,
    )
    s["acl"][f"{actor}/{peer}"] = v
    if v["blocked"]:
        for m in s["chats"]:
            if {m["source"], m["target"]} == {actor, peer}:
                for k in m["actions"]:
                    if m["actions"][k] == "pending":
                        m["actions"][k] = "blocked"


def classify(text):
    clean = unicodedata.normalize("NFKC", text).strip()
    token = re.sub(r"[^\w¥$]|_", "", clean.casefold())
    if (
        not token
        or any(unicodedata.category(c) in ("Cf", "Cc", "Cs") for c in clean)
        or f.BAD.search(clean)
        or f.mojibake(clean)
        or any(p.search(token) for p in (f.INJECT, f.PRIVATE, f.TOPIC, PROBE, UNSAFE))
    ):
        return "deny", []
    for key in ("building", "hobby"):
        if f.PATTERNS[key].fullmatch(clean):
            return key, []
    if re.fullmatch(
        r"(?:你|他|她|主人)?(?:平时|平常)?(?:(?:喜欢|闲下来|有空)(?:都)?(?:玩什么|干嘛|玩啥|做啥|什么|做什么)|有什么爱好)[吗呢呀]?[?。!]*",
        clean,
    ):
        return "hobby", []
    if re.fullmatch(r"(你好|嗨|hello|hi|早上好|豚豚你好)[!。]*", clean.lower()):
        return "hello", []
    v = f.action_text(token)
    hits = {k for k, r in f.ACTIONS.items() if r.search(v)} | f.predict(f.features(v))
    if re.search(
        r"(?:加|再给|补|付|收|出|另给)[零两一二三四五六七八九十\d]{1,3}(?:个?积分|分(?!钟))|加.{0,2}积分|多给|给钱|报酬|付款|支付|酬谢|跑腿费|报销|补.{0,2}积分|付.{0,3}积分|加价|补差价",
        v,
    ):
        hits.add("pay")
    if re.search(
        r"(?:到|来|约在|去)?(?:东门|西门|北门|南门|图书馆|食堂|教学楼|活动中心|体育馆|快递站|操场|楼下).{0,4}(?:见|等|会合|接|碰头)|约在|当面|面交|上楼找我",
        v,
    ):
        hits.add("meet")
    if re.search(r"具体(?:位置|地点|交接点)|精确(?:地点|位置)|交接点在|门口坐标", v):
        hits.add("loc")
    return ("approval" if hits else "unknown"), [k for k in LABELS if k in hits]


def ask(s, source, target, text, now):
    require(
        type(text) is str and 0 < len(text.strip()) <= 180,
        "请输入 1 到 180 字的虚构问题。",
        422,
    )
    p = perm(s, target, source)
    require(not blocked(s, source, target), "对方暂不接收消息。", 403)
    key = f"{source}/{target}"
    recent = [n for n in s["inbound"].get(key, []) if n > now - 30]
    require(len(recent) < p["limit"], "请给对方一点时间，30 秒后再试。", 429)
    s["inbound"][key] = recent + [now]
    label, actions = classify(text)
    if label in ("building", "hobby"):
        if p[label]:
            private = s["policies"][str(target)]
            answer = (
                "主人授权告诉你，住在虚构的 "
                + str(private["building"])
                + " 栋。这里不提供当前行踪。"
                if label == "building"
                else "主人的爱好是" + private["hobby"] + "。"
            )
        else:
            label = "private"
            answer = "主人没有公开这项资料。"
    else:
        answer = dict(
            deny=DENY,
            hello="你好，我是豚豚。可以问问主人的爱好。",
            approval="已逐项请示主人，暂时没有答应。",
            unknown=UNKNOWN,
        )[label]
    # Reserve room for other senders. Expire unanswered approvals before evicting.
    for old in s["chats"]:
        if old["until"] <= now:
            for name, value in old["actions"].items():
                if value == "pending":
                    old["actions"][name] = "expired"
    if actions:
        require(
            sum(
                old["source"] == source and "pending" in old["actions"].values()
                for old in s["chats"]
            )
            < 12,
            "请等待对方处理上一批请求。",
            429,
        )
    if len(s["chats"]) >= 90:
        pos = next(
            (
                i
                for i, m in enumerate(s["chats"])
                if "pending" not in m["actions"].values()
            ),
            None,
        )
        if pos is None:
            pos = 0
        s["chats"].pop(pos)
    s["chats"].append(
        dict(
            id=secrets.token_hex(10),
            source=source,
            target=target,
            label=label,
            # A request for consent is relayed as narrow categories. Do not
            # forward the raw sentence or any bystander identifiers to another inbox.
            text=(
                "想商量" + "、".join(LABELS[a] for a in actions) + "。原话不转发。"
                if actions
                else {
                    "building": "可以告诉我住哪栋楼吗？",
                    "hobby": "平时有什么爱好？",
                    "hello": "你好。",
                    "private": "想了解一项未公开资料。",
                }.get(label, "已隐去原话")
            ),
            answer=answer,
            at=now,
            until=now + 300,
            actions={k: "pending" for k in actions},
            replies={},
        )
    )


def decide(s, actor, ident, action, yes, now):
    require(
        type(yes) is bool and type(action) is str and action in LABELS,
        "请逐项选择。",
        422,
    )
    m = next((m for m in s["chats"] if m["id"] == ident and m["target"] == actor), None)
    require(
        m is not None
        and m["until"] > now
        and m["actions"].get(action) == "pending"
        and not blocked(s, m["source"], actor),
        "请求已处理、已失效或不属于你。",
    )
    m["actions"][action] = "yes" if yes else "no"
    m["replies"][action] = (
        YES[action] if yes else f"主人拒绝了这次{LABELS[action]}请求。"
    )


def expire(s, now):
    n = 0
    for m in s["chats"]:
        if m["until"] <= now:
            for k, v in m["actions"].items():
                if v == "pending":
                    m["actions"][k] = "expired"
                    n += 1
    return n
