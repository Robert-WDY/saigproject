"""Read-only release check. No room or sandbox permissions needed."""

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import hashlib, json
from pathlib import Path
from urllib.request import build_opener, ProxyHandler

ROOT = Path(__file__).resolve().parents[1]
SITE = "https://projects.wuduoyi.cn/"
BASE = SITE + "t02/"
FILES = "schema.json meal-request.json events-request.json index.html app.js icons.js style.css fin.svg bank.svg guide.html explain.html diaries.html diary-1.png diary-2.png diary-3.png protocol.html rules.html settlement.html docs.css entry.png replay.html replay.js recording.js meal.html loop.js meal.js meal.css meal-cases.html legacy-rules.html legacy-guide.html legacy-protocol.html legacy-settlement.html".split()


def get(url):
    with build_opener(ProxyHandler({})).open(url, timeout=25) as res:
        assert res.status == 200, (res.status, url)
        if url.startswith(BASE):
            cache = ", ".join(res.headers.get_all("Cache-Control", []))
            if url.startswith((BASE + "api/", BASE + "agents/", BASE + ".well-known/")):
                assert "no-store" in cache and "private" in cache
            else:
                assert "no-cache" in cache or "no-store" in cache
            assert "frame-ancestors 'none'" in res.headers.get(
                "Content-Security-Policy", ""
            )
            assert res.headers.get("Referrer-Policy") == "no-referrer"
        return res.read()


def same(name):
    data = get(BASE + ("" if name == "index.html" else name))
    expected = (ROOT / "web" / name).read_bytes()
    assert data == expected, name
    return (
        name,
        dict(
            bytes=len(data),
            sha256=hashlib.sha256(data).hexdigest(),
            byteMatch=data == expected,
        ),
    )


def card(i):
    c = json.loads(get(BASE + f"agents/{i}/.well-known/agent-card.json"))
    assert c["supportedInterfaces"] == [
        dict(
            protocolBinding="JSONRPC",
            protocolVersion="1.0",
            url=BASE + f"agents/{i}/rpc",
        )
    ]
    assert c["securityRequirements"] and not c["capabilities"]["streaming"]
    return (i, c["name"])


def prior(i):
    key = f"saig{i}/"
    from urllib.error import HTTPError

    try:
        b = get(SITE + key)
    except HTTPError as err:
        if err.code == 410:
            return (key, 410)
        raise
    assert b"<html" in b.lower() and len(b) > 500, key
    return (key, 200)


def main():
    health = json.loads(get(BASE + "api/health"))
    assert health["ok"] and (health["hosts"], health["agents"], health["protocol"]) == (
        4,
        22,
        "1.0",
    )
    assert b"t02/" in get(SITE)
    names = json.loads(get(BASE + "api/config"))["names"]
    with ThreadPoolExecutor(max_workers=4) as pool:
        files = dict(pool.map(same, FILES))
        cards = dict(pool.map(card, range(22)))
        original = dict(pool.map(prior, range(11, 17)))
    assert len(set(cards.values())) == 22
    assert all(cards[i] == name + "的豚豚" for i, name in enumerate(names))
    assert json.loads(get(BASE + ".well-known/agent-card.json"))["name"] == cards[2]
    record = dict(
        at=datetime.now(timezone.utc).isoformat(),
        url=BASE,
        health=health,
        indexLinked=True,
        assets=files,
        identityCards=cards,
        previousPages=original,
        passed=True,
    )
    (ROOT / "evidence").mkdir(exist_ok=True)
    (ROOT / "evidence" / "release.json").write_text(
        json.dumps(record, ensure_ascii=False, indent=2), "utf8"
    )
    print(
        health,
        len(files),
        "assets,",
        sum(x["byteMatch"] for x in files.values()),
        "byte-identical,",
        len(cards),
        "identity cards,",
        original,
        "prior pages (410 = retired)",
    )


if __name__ == "__main__":
    main()
