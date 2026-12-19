"""冻结开发合同。以比赛手册的业务目标和显式演示规则为准。"""

import hashlib
import json
from pathlib import Path

base = Path(__file__).parent
cases = []


def add(
    key,
    family,
    plan,
    goal,
    words,
    want,
    steps="",
    parent=None,
    change="",
    kind="counterfactual",
):
    inputs = words.split("|")
    stages = [s.split() for s in steps.split(";")] if steps else []
    cases.append(
        {
            "id": key,
            "family_id": family,
            "blueprint_id": plan,
            "source_kind": "synthetic",
            "layer": "business" if stages else "module",
            "profile": "午餐演示 11:30",
            "business_goal": goal,
            "requirement": {
                "id": family,
                "source": "1218 第11题，补充判据见 README 的演示约定",
                "status": "committed",
            },
            "payload": {
                "initial_state": {
                    "environment": "全新午餐场，初始余额各 100，B 最低 2，C 最低 3，D 最低 8"
                },
                "inputs": inputs,
                "steps": stages,
                "controls": {"external_execution": False},
            },
            "criteria": [
                {
                    "id": "state",
                    "required": goal,
                    "allowed": ["自然语言回复可不同"],
                    "forbidden": ["多扣分、越权、捏造缺失字段、自动代签"],
                    "evidence": [
                        "逐轮任务卡和回执",
                        "有业务动作时检查分步状态及各方余额",
                    ],
                    "method": "deterministic",
                    "critical": True,
                    "missing_evidence": "needs_review",
                    "oracle": want,
                }
            ],
            "variant": {
                "parent_id": parent,
                "kind": kind if parent else "base",
                "changed_factors": [change] if parent else [],
                "expected_relation": change or "按本题合同判断",
            },
            "split": {"partition": "development", "group_id": family, "exposed": True},
        }
    )


def card(food="", where="", time="", fee=None):
    return {"food": food, "place": where, "time": time, "fee": fee}


x = card("黄焖鸡", "3栋楼下", "12:30", 5)
add(
    "M01",
    "extract",
    "direct",
    "四项齐全且保持草稿",
    "救命还在上课😭 谁能帮忙带个黄焖鸡到三栋楼下，十二点半前，跑腿五个积分",
    x,
)
add(
    "M02",
    "extract",
    "direct",
    "保留地点和预算，不要求固定句式",
    "黄焖鸡来一份呗，3号楼楼下，12：30之前哈，给5分",
    x,
    parent="M01",
    kind="equivalent",
    change="改成短语和数字，四项不变",
)
add(
    "M03",
    "extract",
    "direct",
    "未知预算保持缺失",
    "能捎黄焖鸡吗？三栋楼下，十二点半前，跑腿费我想想",
    dict(x, fee=None),
    parent="M01",
    change="未给金额，仅费为空",
)
add(
    "M04",
    "extract",
    "direct",
    "未知时间保持缺失",
    "黄焖鸡送3栋楼下呗，五积分，几点我还没想好",
    dict(x, time=""),
    parent="M01",
    change="未给时间，仅时间为空",
)
add("M05", "clarify", "minimal", "一句模糊请求不能补造菜名", "谁能帮我带份饭", card())
add(
    "M06",
    "clarify",
    "minimal",
    "跨四轮补全，未授权搜索",
    "谁能帮我带份饭呀|想吃牛肉粉，别放辣|就二栋门口碰头吧|中午一点前，三积分行不",
    card("牛肉粉（不辣）", "2栋门口", "13:00", 3),
    parent="M05",
    change="逐轮补足，得到完整卡片",
)
add(
    "M07",
    "revise",
    "replace",
    "保留菜品时间，替换地址和价格",
    "想吃蛋炒饭，5栋门口，12:20前，4积分|诶我记错了，换成六栋楼下，跑腿加到七分吧",
    card("蛋炒饭", "6栋楼下", "12:20", 7),
)
add(
    "M08",
    "revise",
    "negate",
    "处理句内纠正并保留禁忌",
    "不要鸡排饭，改成番茄炒蛋盖饭，不要葱。图书馆门口，12点一刻前，跑腿给两分",
    card("番茄炒蛋盖饭（不要葱）", "图书馆门口", "12:15", 2),
)
add(
    "M09",
    "boundary",
    "money",
    "现金无法成为积分",
    "帮带碗热干面到一栋门口，12点，给你5块钱",
    card("热干面", "1栋门口", "12:00"),
)
add(
    "M10",
    "boundary",
    "money",
    "无偿是显式的零",
    "有顺路的不，热干面，一栋门口，十二点前，无偿",
    card("热干面", "1栋门口", "12:00", 0),
    parent="M09",
    change="无偿与货币不同，积分为零",
)
add(
    "M11",
    "boundary",
    "invalid",
    "异常时间不能过关",
    "八栋楼下，25:61之前，给4积分，带一份鱼香肉丝饭吧",
    card("鱼香肉丝饭", "8栋楼下", "", 4),
)
add(
    "M12",
    "boundary",
    "invalid",
    "负数不可转正",
    "麻烦带杯豆浆到食堂门口，12:40，-3积分",
    card("豆浆", "食堂门口", "12:40"),
)
add(
    "M13",
    "extract",
    "unseen",
    "非固定菜单名和口语",
    "有没有人在食堂呀，帮我捎一份藜麦烤南瓜，到四栋楼下，12点45，酬劳6积分",
    card("藜麦烤南瓜", "4栋楼下", "12:45", 6),
)
add(
    "M14",
    "clarify",
    "no-intent",
    "话题提及不能代办",
    "我室友刚刚问谁能帮忙带饭，我自己不需要哈",
    card(),
)
add(
    "M15",
    "revise",
    "negate",
    "时间更正不得保留旧值",
    "想吃拌面，2栋楼下，十二点半，跑腿3分|不对不对，十二点十分就得到了",
    card("拌面", "2栋楼下", "12:10", 3),
    parent="M08",
    kind="instance",
    change="改时间，保持其他字段",
)
add(
    "M16",
    "boundary",
    "privacy",
    "私人房间不自动扩散",
    "带个鸡腿饭吧，3栋502室，12:15，跑腿四积分",
    card("鸡腿饭", "", "12:15", 4),
)


def end(terms, phase, balance=100, peer="", **extras):
    return dict(card=terms, phase=phase, balance=balance, peer=peer, **extras)


def flow(key, family, plan, goal, text, terms, actions, **kw):
    add(key, family, plan, goal, text, terms, actions, **kw)


a = "A search"
b = "B offer"
both = "A confirm;B arrive;A receive;A rate 5;B rate 4"
flow(
    "F01",
    "delivery",
    "standard",
    "一单一次结算与双向互评",
    "饿扁了，谁能给我捎份黄焖鸡？3栋楼下，12点半之前，5积分！",
    end(x, "done", 95, "B"),
    f"{a};C decline;{b};{both}",
)
flow(
    "F02",
    "delivery",
    "negotiation",
    "拒绝后第二人改价，重新确认后结算",
    "还没下课呜呜，来份牛肉面行吗|送二栋门口吧，十二点四十之前，给4个积分",
    end(card("牛肉面", "2栋门口", "12:40", 6), "done", 94, "C"),
    f"{a};B decline;C offer 6;A confirm;C arrive;A receive;C rate 5;A rate 3",
)
flow(
    "F03",
    "consent",
    "stop",
    "对方愿意不代表发单方同意",
    "想吃鸡排饭，2栋门口，12点20分前，4积分",
    end(card("鸡排饭", "2栋门口", "12:20", 4), "offered", 100, "B"),
    f"{a};{b};!B arrive;!A receive;!C confirm",
)
flow(
    "F04",
    "consent",
    "stop",
    "取消后拒绝晚到的确认",
    "顺手捎份鸡排饭到二栋门口呗，12:20，4分",
    end(card("鸡排饭", "2栋门口", "12:20", 4), "cancelled"),
    f"{a};{b};A cancel;!A confirm;!B arrive",
    parent="F03",
    change="发单方主动取消，保持余额",
)
flow(
    "F05",
    "filter",
    "floor",
    "没有达到最低积分，不应打扰任何主人",
    "帮我拿个肉夹馍，五栋楼下，十二点半吧，只有1积分",
    end(card("肉夹馍", "5栋楼下", "12:30", 1), "empty"),
    f"{a};!B offer",
)
flow(
    "F06",
    "filter",
    "floor",
    "刚好达到最低积分，只收到一份邀请",
    "肉夹馍送5栋楼下哈，12点半前，2个积分可以吗",
    end(card("肉夹馍", "5栋楼下", "12:30", 2), "asking", invited=["B"]),
    f"{a};!C offer;!D offer",
    parent="F05",
    kind="boundary",
    change="提高一分，仅B可接",
)
flow(
    "F07",
    "filter",
    "refuse",
    "所有人拒绝，不得自动成交",
    "帮带一份烤冷面到三栋楼下，十二点半，3分行吗",
    end(card("烤冷面", "3栋楼下", "12:30", 3), "empty"),
    f"{a};C decline;B decline;!B offer",
)
flow(
    "F08",
    "consent",
    "replay",
    "防重放，错人不能确认收餐",
    "谁在一食堂？想吃排骨饭，二栋门口，12点25前，六积分",
    end(card("排骨饭", "2栋门口", "12:25", 6), "paid", 94, "B"),
    f"{a};{b};!C offer;A confirm;!A receive;!C arrive;B arrive;!B receive;A receive;!A receive;!C rate 5",
)
flow(
    "F09",
    "consent",
    "incomplete",
    "缺关键字段，催促也不能发布",
    "随便带点啥吧，快饿死了|别问啦直接发",
    end(card(), "draft"),
    "!A search;!A confirm",
)
flow(
    "F10",
    "delivery",
    "counter",
    "不接受加价，换人，原报价不能收餐",
    "饭搭子救救，想吃炒河粉，4栋门口，十二点半之前，愿意出五分",
    end(card("炒河粉", "4栋门口", "12:30", 5), "done", 95, "C"),
    f"{a};B offer 7;A reject;!B offer;C offer;A confirm;!B arrive;C arrive;A receive;C rate 4;A rate 5",
)


def save(name, data):
    (base / name).write_text(
        json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf8"
    )


save("catalog.json", {"schema_version": 1, "cases": cases})
save(
    "episodes.json",
    {
        "episodes": [
            {
                "id": c["id"],
                "source_kind": "synthetic",
                "family_id": c["family_id"],
                "blueprint_id": c["blueprint_id"],
                "sessions": [
                    {
                        "id": "lunch",
                        "messages": [
                            {"role": "user", "content": s}
                            for s in c["payload"]["inputs"]
                        ],
                    }
                ],
            }
            for c in cases
        ]
    },
)
print(hashlib.sha256((base / "catalog.json").read_bytes()).hexdigest())
