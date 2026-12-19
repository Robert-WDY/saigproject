"""Small live probe on a newly created demo shop. No posting or coupon creation."""

import json, time, argparse, urllib.request, urllib.error

args = argparse.ArgumentParser()
args.add_argument("--url", required=True)
base = args.parse_args().url.rstrip("/") + "/api/"


def post(path, body, token=""):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    req = urllib.request.Request(base + path, data=json.dumps(body).encode(), headers=headers)
    with urllib.request.urlopen(req, timeout=35) as r:
        return json.load(r)


s = post("create", dict(sample=True))
starts = []
for goal in [
    "用一碗招牌面配一份销量较低的小食",
    "双人过早，价格有吸引力",
    "想带动近30天卖得少的饮品",
    "给赶地铁的上班族配一份单人餐",
]:
    start = time.monotonic()
    try:
        r = post(s["shop"] + "/owner/model", dict(task="combo", goal=goal), s["token"])
    except urllib.error.HTTPError as err:
        print(err.code, "failed", goal)
        continue
    elapsed = round(time.monotonic() - start, 2)
    for x in r["options"]:
        assert (
            x["why"]
            and sum(a["price"] * a["qty"] for a in x["items"]) == x["gross"]
            and 0 < x["cost"] < x["gross"]
        )
    starts.append(elapsed)
    print(goal, r["model"], elapsed, [(x["name"], x["cost"], x["why"]) for x in r["options"]], flush=True)
print("valid responses", len(starts), starts)
assert len(starts) == 4
