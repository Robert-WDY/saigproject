"""Opt-in integration check using only an isolated synthetic shop on the supplied T03 server."""

import argparse, json, urllib.request as http, urllib.error
from concurrent.futures import ThreadPoolExecutor


def probe(base, subset):
    def req(path, p=None, t=""):
        headers = {"Content-Type": "application/json"}
        if t:
            headers["Authorization"] = "Bearer " + t
        q = http.Request(
            base + "api/" + path, data=json.dumps(p).encode() if p is not None else None, headers=headers
        )
        with http.urlopen(q, timeout=49) as r:
            return json.load(r)

    o = req("create", {"sample": True})
    shop = o["shop"] + "/"
    owner = o["token"]
    user = req(shop + "enter", {})["token"]
    s = req(shop + "owner/state", None, owner)
    cases = {
        "order": dict(text="两碗鱼籽炸酱面，其中一碗换粉不要辣，另加一杯绿豆汤"),
        "ask": dict(text="两个人过早，总共不超过20块，每人要一碗主食。"),
        "ledger": dict(text="今个搞了二十斤面条六十块，房租三百块，临时工八十块，现金收哒五百块。"),
        "prep": {},
        "report": dict(period=7),
        "review": dict(id=s["reviews"][0]["id"]),
        "weekly": {},
        "impact": {},
        "recall": dict(count=1),
        "campaign": dict(id=s["deals"][0]["id"]),
        "promo": dict(id=s["menu"][0]["id"]),
    }

    def run(k):
        try:
            role = "guest" if k in ("order", "ask") else "owner"
            r = req(shop + role + "/model", dict(task=k, **cases[k]), user if role == "guest" else owner)
            print(
                k,
                r["model"],
                r["elapsed"],
                r.get("lines") or r.get("items") or r.get("target") or len(r.get("groups", [])),
                r["text"][:150],
                flush=True,
            )
            if k == "order":
                assert sum(i["qty"] for i in r["items"]) == 3 and sum(i["rice"] for i in r["items"]) == 1
            if k == "ledger":
                assert any(i["name"] == "现金" and i["kind"] == "sale" for i in r["lines"])
                assert sorted(i["cents"] for i in r["lines"]) == [6000, 8000, 30000, 50000]
            if k == "weekly":
                assert r["groups"]
            if k == "prep":
                assert r["target"] == r["plan"]["target"]
            if k == "promo":
                assert r["dp"]["body"] != r["xhs"]["body"]
            return True
        except urllib.error.HTTPError as err:
            print(k, err.code, err.read().decode()[:130])
        except Exception as e:
            print(k, type(e).__name__)
        return False

    with ThreadPoolExecutor(2) as ex:
        result = list(ex.map(run, subset or cases))
    assert all(result)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--url", required=True)
    p.add_argument("tasks", nargs="*")
    a = p.parse_args()
    probe(a.url, a.tasks)
