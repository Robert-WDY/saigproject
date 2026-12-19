"""Port of the #14 public rules. The same rows drive settlement, risk review and ranking."""

from __future__ import annotations

from collections import defaultdict
from decimal import Decimal, ROUND_HALF_UP
from functools import lru_cache

from campus import NAMES


@lru_cache(maxsize=1)
def baseline():
    rows = []

    def add(a, b, m, state="完成", stars=(5, 5)):
        rows.append(
            dict(
                id=f"TT{1001 + len(rows)}",
                people=[a, b],
                minute=m,
                state=state,
                stars=list(stars) if state == "完成" else [0, 0],
            )
        )

    for b in range(21, 0, -1):
        for a in range(b - 1, -1, -1):
            i = len(rows)
            state = (
                "求助方违约"
                if i % 17 == 0
                else "帮忙方违约"
                if i % 13 == 0
                else "取消"
                if i % 23 == 0
                else "完成"
            )
            if not a:
                state = "帮忙方违约" if b in [8, 9] else "取消" if b == 10 else "完成"
            stars = [
                3 if i % 7 == 0 else 5 if i % 4 else 4,
                3 if i % 5 == 0 else 5 if i % 3 else 4,
            ]
            if not a and b == 1:
                stars = [0, 0]
            if not a and b == 2:
                stars[1] = 0
            pair = (b, a) if (a + b) % 2 == 0 else (a, b)
            add(*pair, -(230 - i) * 185 - 14400, state, stars)
    for i in range(3):
        add(*((6, 0) if i == 1 else (0, 6)), -18000 + i * 1440)
        add(10 + i, 9, -14700 + i * 4, stars=[5, 4])
        add(13 + i, 13 + (i + 1) % 3, -14960 + i * 95)
    return rows


def risks(rows):
    pairs = defaultdict(list)
    targets = defaultdict(list)
    edges = defaultdict(list)
    alerts = {}

    def record(label, group):
        ids = sorted(e["id"] for e in group)
        key = label + "_" + "/".join(ids)
        alerts[key] = dict(key=key, label=label, ids=ids)

    for r in sorted(rows, key=lambda r: r["minute"]):
        if r["state"] != "完成" or 0 in r["stars"]:
            continue
        a, b = r["people"]
        if r["stars"] == [5, 5]:
            pairs[tuple(sorted((a, b)))].append(r)
            edges[a].append(r)
        for n, p in enumerate((b, a)):
            if r["stars"][n] == 5:
                targets[p].append(r)
    for label, groups, window in [
        ("重复互评", pairs, 10080),
        ("集中收星", targets, 10),
    ]:
        for key, items in groups.items():
            left = 0
            for j, item in enumerate(items):
                while item["minute"] - items[left]["minute"] > window:
                    left += 1
                if (
                    j + 1 < len(items)
                    and items[j + 1]["minute"] - items[left]["minute"] <= window
                ):
                    continue
                group = items[left : j + 1]
                if len(group) < 3:
                    continue
                if (
                    label == "集中收星"
                    and len({p for r in group for p in r["people"] if p != key}) < 3
                ):
                    continue
                record(label, group)
    for a in edges:
        for one in edges[a]:
            b = one["people"][1]
            for two in edges.get(b, []):
                c = two["people"][1]
                if c == a:
                    continue
                for three in edges.get(c, []):
                    if three["people"][1] != a:
                        continue
                    group = [one, two, three]
                    times = [g["minute"] for g in group]
                    if max(times) - min(times) <= 1440:
                        record("三人循环", group)
    return list(alerts.values())


def credit(rows, peer, held):
    mine = [r for r in rows if peer in r["people"]]
    valid = [r for r in mine if r["id"] not in held]
    good = [r for r in valid if r["state"] == "完成"]
    broken = [
        r
        for r in valid
        if r["state"] == ("求助方违约" if r["people"][0] == peer else "帮忙方违约")
    ]
    total = len(good) + len(broken)
    received = [
        r["stars"][1 - r["people"].index(peer)] for r in good if 0 not in r["stars"]
    ]
    rate = Decimal(len(good)) / total if total else Decimal(0)
    average = Decimal(sum(received)) / len(received) if received else Decimal(3)
    score = (70 * rate + 6 * average).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP)
    return dict(
        total=total,
        done=len(good),
        broken=len(broken),
        held=sum(r["id"] in held for r in mine),
        rate=float((rate * 100).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP)),
        count=len(received),
        stars=sum(received),
        score=float(score) if total else 0.0,
    )


def summary(state):
    rows = baseline() + state["history"]
    alerts = risks(rows)
    for a in alerts:
        a["released"] = a["key"] in state["released"]
    held = {oid for a in alerts if not a["released"] for oid in a["ids"]}
    return dict(
        size=len(rows),
        alerts=alerts,
        agents={str(i): credit(rows, i, held) for i in range(len(NAMES))},
    )


def snapshot(state, actor):
    all_rows = baseline() + state["history"]
    held = {
        i
        for group in state["credit"]["alerts"]
        if not group["released"]
        for i in group["ids"]
    }
    if actor < 0:
        involved = {o for alert in state["credit"]["alerts"] for o in alert["ids"]}
        return [dict(r, held=r["id"] in held) for r in all_rows if r["id"] in involved]
    return [
        dict(
            r,
            held=r["id"] in held,
            stars=[
                s if r["people"][idx] == actor or 0 not in r["stars"] else 0
                for idx, s in enumerate(r["stars"])
            ],
        )
        for r in all_rows
        if actor in r["people"]
    ]
