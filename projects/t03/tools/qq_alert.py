"""Private, opt-in Windows relay for explicitly paired T03 shops. Never included in the public service."""

import asyncio, os, json, time, sys, webbrowser, re
from pathlib import Path
import aiohttp

BASE = os.environ.get("T03_BASE", "http://127.0.0.1:8000/")
HOME = Path(os.environ.get("LOCALAPPDATA", str(Path.home()))) / "T03-private"
HOME.mkdir(exist_ok=True)
CONFIG = HOME / "store.json"
LOG = HOME / "status.txt"
SENT = HOME / "sent.json"


def status(msg):
    LOG.write_text(time.strftime("%F %T ") + msg, "utf-8")


def bot(message=None, probe=False):
    """Public source omits the machine-bound private QQ adapter."""
    if probe:
        return False
    raise RuntimeError("本地私有 QQ 适配器未配置。公开版仅发送站内通知。")


async def create():
    if CONFIG.exists():
        return
    async with aiohttp.ClientSession() as http:
        async with http.post(BASE + "api/create", json={"sample": True}, allow_redirects=False) as r:
            r.raise_for_status()
            obj = await r.json()
        CONFIG.write_text(json.dumps(dict(shop=obj["shop"], token=obj["token"])), "utf8")


def config():
    v = json.loads(CONFIG.read_text("utf8"))
    if not re.fullmatch(r"[\w-]{12}", v["shop"]) or not re.fullmatch(r"[\w-]{27}", v["token"]):
        raise ValueError()
    return v


def due_rows(items, db, now):
    due = []
    for row in items:
        last = db.get(str(row["id"]), [])
        if not last or (len(last) == 1 and now - last[0] >= 300):
            due.append(row)
    return sorted(due, key=lambda row: bool(db.get(str(row["id"]))))


def persist(db):
    tmp = SENT.with_suffix(".tmp")
    tmp.write_text(json.dumps(db), "utf8")
    tmp.replace(SENT)


async def send_notices(room, notices, db):
    # One simulated SMS per campaign, including when the WebSocket is reconnecting.
    delivered = []
    batches = {}
    for row in notices:
        ident = int(row["id"])
        key = f"sms:{room}:{ident}"
        if key in db:
            delivered.append(ident)
        else:
            batches.setdefault((row["created"], row["content"], ident if row.get("manual_test") == 1 else None), []).append(ident)
    for (_, body, test_id), ids in batches.items():
        now = time.time()
        # Keep the review alert budget independent.
        if not test_id and sum(k.startswith("sms:") and t[0] > now - 3600 and len(t) > 1 for k, t in db.items()) >= 20:
            continue
        group = " · 食客021" if test_id else (f" · 共 {len(ids)} 人" if len(ids) > 1 else "")
        result = await asyncio.to_thread(bot, "【陶仙居 · 模拟短信" + group + "】" + body)
        for i, n in enumerate(ids):
            db[f"sms:{room}:{n}"] = [now, 0] if not i else [now]
        persist(db)
        status("sms " + result)
        delivered.extend(ids)
    return delivered


async def listen(http, room, token, db, lock):
    delay = 1
    while True:
        try:
            async with http.ws_connect(BASE + "api/watch", heartbeat=15) as ws:
                await ws.send_json(dict(shop=room, token=token, role="alerts"))
                online = False
                checked = 0
                previous = None
                while not ws.closed:
                    try:
                        data = await ws.receive_json(timeout=10)
                    except asyncio.TimeoutError:
                        await ws.send_json(dict(previous or {"sent": [], "online": False}, delivered=[]))
                        data = await ws.receive_json(timeout=6)
                    items = data["items"]
                    delay = 1
                    sent_now = False
                    async with lock:
                        now = time.time()
                        due = due_rows(items, db, now)
                        if due:
                            # Limit abuse without delaying back-to-back arrivals.
                            if (
                                sum(
                                    t > now - 3600
                                    for k, logs in db.items()
                                    if not k.startswith("sms:")
                                    for t in logs
                                )
                                >= 40
                            ):
                                online = False
                                checked = now
                                status("hourly limit")
                            else:
                                row = due[0]
                                source = {"mt": "美团", "elm": "饿了么", "web": "门店"}[row["channel"]]
                                prefix = (
                                    "差评仍未回复"
                                    if str(row["id"]) in db
                                    else "高星投诉，请核对原文"
                                    if row["stars"] >= 4
                                    else "新差评"
                                )
                                # Include a separate direct URL for each alert in a burst.
                                due = due[:4]
                                urls = [BASE + "api/r/" + data["links"][str(item["id"])] for item in due]
                                msg = (
                                    f"【陶仙居 · 模拟店】{source} {int(row['stars'])} 星{prefix}，共 {len(items)} 条待处理。"
                                    "请尽快回复。链接 1 小时有效，请勿转发。打不开时复制完整网址到浏览器。\n"
                                    + "\n".join(urls)
                                )
                                result = await asyncio.to_thread(bot, msg)
                                for item in due:
                                    db.setdefault(str(item["id"]), []).append(time.time())
                                persist(db)
                                status(result)
                                online = sent_now = True
                                checked = now
                        elif now - checked >= 30:
                            online = await asyncio.to_thread(bot, probe=True)
                            checked = now
                        delivered = await send_notices(room, data.get("notices", []), db) if online else []
                    receipt = dict(
                        online=online,
                        delivered=delivered[:100],
                        sent=[i["id"] for i in items if str(i["id"]) in db][:40],
                    )
                    if previous != receipt or sent_now:
                        if not sent_now and not delivered:
                            status("connected" if online else "bot unavailable")
                        await ws.send_json(receipt)
                        previous = receipt
        except Exception as err:
            status("retry " + type(err).__name__)
        await asyncio.sleep(delay)
        delay = min(delay * 2, 8)


async def run():
    import ctypes

    kernel = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel.CreateMutexW.restype = ctypes.c_void_p
    handle = kernel.CreateMutexW(None, False, "Local\\T03PrivateAlerts")
    if not handle or ctypes.get_last_error() == 183:
        return
    db = json.loads(SENT.read_text("utf8")) if SENT.exists() else {}
    subscriptions = json.loads((HOME / "subscriptions.json").read_text("utf8"))
    lock = asyncio.Lock()
    async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=15)) as http:
        await asyncio.gather(*(listen(http, room, token, db, lock) for room, token in subscriptions.items()))


if __name__ == "__main__":
    if "setup" in sys.argv:
        print(bot())
        asyncio.run(create())
        print("private shop configured")
    elif "open" in sys.argv:
        v = config()
        webbrowser.open(BASE + "try.html#" + v["shop"] + "?k=" + v["token"])
    else:
        asyncio.run(run())
