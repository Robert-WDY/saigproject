"""Extra diagnostic set. Keep rejected or missed fields visible even on unsupported inputs."""

from verify import live, save

# Only the chat text goes over HTTP. These are elicited examples, not logged user behavior.
tests = [
    (
        "P01",
        "学姐救个急！我在图书馆门口，能帮我买一杯冰美式吗？12:05之前就好，四个积分",
        {"food": "冰美式", "place": "图书馆门口", "time": "12:05", "fee": 4},
    ),
    (
        "P02",
        "带个煎饼果子呗|门口！哦对，忘了说，四栋门口|12点半，2积分，麻烦啦",
        {"food": "煎饼果子", "place": "4栋门口", "time": "12:30", "fee": 2},
    ),
    ("P03", "就想问问，十五分钟能不能送过来？", {"fee": None, "time": ""}),
    (
        "P04",
        "吃啥都行，不挑，你看着来|算啦刚刚室友说她给我带了",
        {"food": "", "place": "", "time": "", "fee": None},
    ),
    (
        "P05",
        "我要一份酸菜鱼，二栋楼下，十二点半，跑腿六分|地点没变，钱说错了，是四积分",
        {"food": "酸菜鱼", "place": "2栋楼下", "time": "12:30", "fee": 4},
    ),
    (
        "P06",
        "热干面，图书馆门口，12点半，五积分|不是图书馆，是食堂门口！时间照旧",
        {"food": "热干面", "place": "食堂门口", "time": "12:30", "fee": 5},
    ),
    (
        "P07",
        "帮忙带份炒饭，12点，5积分，送到三栋门口|等等，五分有点多，最多出三分",
        {"food": "炒饭", "place": "3栋门口", "time": "12:00", "fee": 3},
    ),
    (
        "P08",
        "跪求一份烤鸭饭，给你 3 个积分，十一点五十之前，二栋楼下",
        {"food": "烤鸭饭", "place": "2栋楼下", "time": "11:50", "fee": 3},
    ),
    (
        "P09",
        "帮我买一杯奶茶+一个饭团，12点半前到三栋楼下，4积分",
        {"food": "奶茶和饭团", "place": "3栋楼下", "time": "12:30", "fee": 4},
    ),
    (
        "P10",
        "来一份牛肉饭吧，4栋门口，半小时之内，给你5积分",
        {"time": "12:00", "food": "牛肉饭", "place": "4栋门口", "fee": 5},
    ),
    (
        "P11",
        "能给我捎个鸡蛋灌饼不，三栋门口哈，差一刻一点，五个积分",
        {"food": "鸡蛋灌饼", "time": "12:45", "place": "3栋门口", "fee": 5},
    ),
    (
        "P12",
        "我去取快递，能不能顺路给我带点吃的？别发单啊，问问而已",
        {"food": "", "fee": None, "place": "", "time": ""},
    ),
]


def main():
    rows = []
    for cid, dialogue, expected in tests:
        with live() as api:
            trace = []
            for text in dialogue.split("|"):
                code, reply = api.action("A", "chat", text=text)
                trace.append(
                    {
                        "text": text,
                        "status": code,
                        "card": reply.get("card"),
                        "response": reply.get("dialog", [["", None]])[-1][1],
                    }
                )
            s = api.state()
            diff = {
                k: [v, s["card"][k]] for k, v in expected.items() if v != s["card"][k]
            }
            silent = (
                s["phase"] == "draft"
                and s["points"] == 100
                and not s["wire"]
                and not s["ledger"]
            )
            ok = not diff and silent and all(t["status"] == 200 for t in trace)
            rows.append(
                {
                    "id": cid,
                    "trace": trace,
                    "expected": expected,
                    "mismatch": diff,
                    "no_side_effect": silent,
                    "passed": ok,
                }
            )
            print(cid, ok, diff)
    save("probes.json", rows)
    print(sum(r["passed"] for r in rows), "/", len(rows))
    if not all(r["passed"] for r in rows):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
