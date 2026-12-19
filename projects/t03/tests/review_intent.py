"""Explicit live QA against an isolated simulated store. No real QQ subscription."""

import argparse
import json
import secrets
import time
from urllib.request import Request, urlopen

ap = argparse.ArgumentParser()
ap.add_argument("--url", required=True)
ap.add_argument("--mixed", action="store_true")
args = ap.parse_args()
base = args.url.rstrip("/") + "/api/"


def request(path, data=None, token=None):
    headers = {"Content-Type": "application/json", "X-Request-ID": secrets.token_urlsafe(16)}
    if token:
        headers["Authorization"] = "Bearer " + token
    msg = None if data is None else json.dumps(data).encode()
    with urlopen(Request(base + path, msg, headers), timeout=30) as response:
        return json.load(response)


shop = request("create", {"sample": True})
base += shop["shop"] + "/"
owner = shop["token"]


def state():
    return request("owner/state", token=owner)


assert not state()["info"]["qq_bound"]
guest = request("enter", {})["token"]
tests = [
    ("bad", "配送神速，早点送到时刚好可以当午饭，面都粘成一个饼了。"),
    ("good", "谢谢老板，没放葱，味道真好，速度也快。"),
    ("bad", "这分量真大，找了三分钟终于发现两根面，真替我省饭钱。"),
    ("good", "还以为会坨，结果面和酱分开装，拌开刚刚好，真香！"),
    ("bad", "给五星让大家看见，点的虾仁烧梅一只没收到，袋子里全是汤。"),
    ("good", "太好吃了，唯一的缺点是我只有一个胃。"),
]
cases = [(5, kind, txt) for kind, txt in tests]
if args.mixed:
    cases = [
        (5, "bad", "烧梅个头真大，两盒摞起来也就一盒的数。"),
        (4, "good", "没漏汤也没洒，扎得牢靠，下回还来。"),
        (3, "mid", "普通水平，没啥特别的。"),
        (2, "bad", "下单备注不放蒜，一开盖全是蒜。"),
        (5, "good", "第一次点粉，比想象的弹，宽度也合适。"),
        (3, "mid", "算是中规中矩，价格和附近差不多。"),
        (5, "bad", "特意点了分装，收到一整袋面糊，省了我拌面。"),
        (5, "good", "先前担心少给，这回一份四个都齐了，很满意。"),
        (3, "mid", "味道一般般，无功无过。"),
    ]
ids = {}
for j, (stars, want, txt) in enumerate(cases):
    rid = request(
        "guest/simulate", dict(channel="mt" if j % 2 == 0 else "elm", text=txt, stars=stars), guest
    )["id"]
    ids[rid] = (stars, want)
    time.sleep(0.25)
for _ in range(85):
    result = [r for r in state()["reviews"] if r["id"] in ids]
    if len(result) == len(ids) and all(r["engine"] != "pending" for r in result):
        break
    time.sleep(1)
print("expected vs observed", [(ids[r["id"]], r["kind"], r["topic"], r["engine"]) for r in result])
print("drafts", sum(bool(r["draft"]) for r in result))
pending = request("owner/pending", token=owner)["items"]
print("queue", len(pending))
assert {r["id"] for r in pending} == {i for i, w in ids.items() if w[1] == "bad"}
assert len(result) == len(ids) and all(ids[r["id"]] == (r["stars"], r["kind"]) for r in result)
assert not any(r["reply"] for r in result)
assert all(r["draft"] and r["engine"] != "failed" for r in result)
