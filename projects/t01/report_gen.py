"""日报按接入日期去重。历史班次只取截至班末的状态，交接清单包含前班遗留。"""

import csv
import io
from datetime import date, timedelta

from schema import ACTIONS, CAMERAS, CHANNELS, STATES, TOPICS, Invalid, stamp

SHIFTS = {
    "all": ("全天", 0, 24),
    "night": ("夜班", 0, 8),
    "day": ("白班", 8, 16),
    "evening": ("晚班", 16, 24),
}


def report(events, day, shift="all", current=None):
    current = current or stamp()
    try:
        dt = date.fromisoformat(day)
        if day != dt.isoformat() or not 2000 <= dt.year <= 2100 or shift not in SHIFTS:
            raise ValueError
    except (TypeError, ValueError):
        raise Invalid("请选择 2000 至 2100 年间有效的日期和班次") from None
    name, h1, h2 = SHIFTS[shift]
    start = f"{day}T{h1:02}:00:00"
    end = (
        (dt + timedelta(days=1)).isoformat() + "T00:00:00"
        if h2 == 24
        else f"{day}T{h2:02}:00:00"
    )
    label = f"{name} {h1:02}:00–{h2:02}:00"
    states = dict.fromkeys(STATES, 0)
    cameras = dict.fromkeys(CAMERAS, 0)
    topics = dict.fromkeys(TOPICS, 0)
    channels = dict.fromkeys(CHANNELS, 0)
    urgent = 0
    hours = [0] * 24
    todo, work, changes = [], 0, 0
    for e in events:
        if e["created"] >= end or e["created"] > current or current < start:
            continue
        logs = [r for r in e["logs"] if r["at"] < end and r["at"] <= current]
        if not logs:
            continue
        status = logs[-1]["status"]
        channel, important = e.get("channel", "desk"), e.get("urgent", False)
        changes += sum(1 for r in logs if r["at"] >= start and r["action"] != "create")
        entered = e["created"] >= start
        if entered:
            states[status] += 1
            cameras[e["camera"]] += 1
            topics[e["source"]] += 1
            channels[channel] += 1
            urgent += int(important)
            hours[int(e["created"][11:13])] += 1
        if status in ("pending", "confirmed"):
            todo.append(
                {
                    "id": e["id"],
                    "created": e["created"],
                    "camera": e["camera"],
                    "channel": channel,
                    "urgent": important,
                    "source": e["source"],
                    "title": e["title"],
                    "status": status,
                    "carried": not entered,
                }
            )
            work += int(not entered)
    total = sum(states.values())
    reviews = total - states["pending"]
    fraction = round(100 * states["false"] / reviews, 1) if reviews else None
    ratio = (
        "暂无已复核提示"
        if fraction is None
        else f"误报占已复核 {fraction:g}%（{states['false']}/{reviews}）"
    )
    lines = [
        "# 江岸值守台 · 值班日报",
        "",
        f"{day}　{label}　东八区",
        "",
        f"生成于 {current.replace('T', ' ')}。按接入时间统计，每条按本时段末或生成时的最后状态计一次。",
        "",
        f"本期接入 {total} 条，已复核 {reviews} 条，{ratio}。",
        "，".join(f"{v} {states[k]} 条" for k, v in STATES.items()) + "。",
        f"本期人工操作 {changes} 次，含补充记录及对往期提示的操作。",
        "平台接入　"
        + "，".join(f"{v} {channels[k]} 条" for k, v in CHANNELS.items())
        + f"。其中重要提示 {urgent} 条。",
        "",
        "## 点位分布",
        "",
    ]
    lines.extend(
        f"- {key} {place}　{cameras[key]} 条" for key, place in CAMERAS.items()
    )
    lines.extend(["", "## 提示来源", ""])
    lines.extend(
        f"- #{key} {topic[0]}　{topics[key]} 条" for key, topic in TOPICS.items()
    )
    lines.extend(["", f"## 待交接 {len(todo)} 条（含前期 {work} 条）", ""])
    lines.extend(
        f"- J{t['id']:04}　{t['created'].replace('T', ' ')}　{CAMERAS[t['camera']]}　"
        f"{CHANNELS[t['channel']]}　{'【重要】' if t['urgent'] else ''}{t['title']}　{STATES[t['status']]}"
        for t in todo
    )
    if not todo:
        lines.append("本时段无待交接记录。" if current >= start else "该时段尚未开始。")
    lines.extend(
        ["", "本机演练数据，仅作提示，须人工复核。未接入真实监控或外部处置系统。", ""]
    )
    return {
        "total": total,
        "date": day,
        "label": label,
        "generated": current,
        "counts": states,
        "reviews": reviews,
        "falsePercent": fraction,
        "operations": changes,
        "open": todo,
        "carried": work,
        "byCamera": cameras,
        "bySource": topics,
        "byChannel": channels,
        "urgent": urgent,
        "hours": hours,
        "markdown": "\n".join(lines),
    }


def csv_bytes(events):
    stream = io.StringIO(newline="")
    writer = csv.writer(stream)
    writer.writerow(
        [
            "流水号",
            "提示编号",
            "来源",
            "提示",
            "点位",
            "位置",
            "接入方式",
            "接入时间",
            "操作时间",
            "操作席位",
            "操作",
            "当前步骤状态",
            "人工记录",
            "记录摘要 SHA256",
            "操作摘要 SHA256",
            "来源平台",
            "优先级",
        ]
    )
    ordered = sorted(
        ((r["seq"], e, r) for e in events for r in e["logs"]), key=lambda row: row[0]
    )
    for seq, e, r in ordered:
        note = r["note"]
        if note.lstrip().startswith(("=", "-", "+", "@")):
            note = "'" + note
        writer.writerow(
            [
                seq,
                f"J{e['id']:04}",
                "#" + e["source"],
                e["title"],
                e["camera"],
                CAMERAS[e["camera"]],
                e["origin"],
                e["created"].replace("T", " "),
                r["at"].replace("T", " "),
                r["operator"],
                ACTIONS[r["action"]],
                STATES[r["status"]],
                note,
                e["fingerprint"],
                r["digest"],
                CHANNELS[e["channel"]],
                "重要" if e["urgent"] else "普通",
            ]
        )
    return stream.getvalue().encode("utf-8-sig")
