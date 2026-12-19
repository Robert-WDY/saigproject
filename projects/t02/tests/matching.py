"""Deterministic request suite. Scripted human choices never count as actual student data."""

import sys, json
from pathlib import Path
from statistics import mean
from client import Client, LOCAL, CLOUD, fail

HERE = Path(__file__).resolve().parents[1]


def scenarios(base, client_class=Client):
    rows = json.loads((HERE / "tests/requests.json").read_text("utf8"))
    result = []
    for index, (label, source, kind, item, place, tm, fee, *pickup) in enumerate(
        rows, 1
    ):
        c = client_class(base).create()
        draft = c.act(0, "draft", text=source, model=False)["order"]["draft"]
        assert {k: draft[k] for k in ("kind", "item", "place", "time", "fee")} == dict(
            kind=kind, item=item, place=place, time=tm, fee=fee
        ), (source, draft)
        assert draft.get("pickup", {}).get("place") == next(iter(pickup), None)
        state = c.send(draft)
        invited = []
        actors = []
        first_ready = 0
        chosen = None
        parts = []
        while True:
            o = state["order"]
            r = o["round"]
            group = [p for p in o["candidates"] if p["round"] == r]
            assert 1 <= len(group) <= 3
            ids = [p["peer"] for p in group]
            assert not set(ids).intersection(invited)
            invited.extend(ids)
            ranked = o["ranking"]
            assert [n["peer"] for n in ranked[: len(invited)]] == invited
            assert all(round(sum(x["parts"]), 1) == x["score"] for x in ranked)
            waiting = [p for p in group if p["state"] == "waiting"]
            if waiting and not first_ready:
                first_ready = r
            parts.append(
                dict(round=r, peers=ids, ownerPrompts=[p["peer"] for p in waiting])
            )
            if waiting:
                fail(lambda: c.act(0, "next", share=True), 409)
            for p in waiting:
                i = p["peer"]
                c.grant(i)
                # Artificial unavailability in every fourth scenario.
                if index % 4 == 0 and r == 1:
                    c.act(i, "decline", version=p["version"])
                    actors.append([i, "scripted decline"])
                    continue
                c.offer(i)
                state = c.choose(i)
                assert state["order"]["phase"] == "paired"
                chosen = i
                actors.append([i, "scripted accept"])
                if pickup:
                    c.act(i, "collect", collected=True, noAdvance=True)
                c.act(i, "arrive", present=True)
                final = c.act(0, "receive", received=True, release=True)
                assert (
                    final["order"]["phase"] == "settled" and not final["order"]["jobs"]
                )
                break
            if chosen is not None:
                break
            if not o["more"] or r == 7:
                end = c.act(0, "cancel")
                assert end["balance"] == 10000 and end["order"]["winner"] is None
                break
            state = c.act(0, "next", share=True)
        result.append(
            dict(
                name=label,
                request=source,
                draft=draft,
                firstAgentInterest=first_ready or None,
                scriptedMatchRound=r if chosen else None,
                roundsTried=r,
                asked=len(invited),
                roles=actors,
                rounds=parts,
            )
        )
        print(label, r, chosen, flush=True)
    matched = [r["scriptedMatchRound"] for r in result if r["scriptedMatchRound"]]
    return dict(
        scope="synthetic_only",
        base=base,
        n=len(rows),
        exact=len(result),
        matches=len(matched),
        meanRoundsForMatches=round(mean(matched), 2) if matched else None,
        maxPerRound=max(len(g["peers"]) for row in result for g in row["rounds"]),
        policy="Every fourth request has first-round human refusals. Otherwise the first eligible candidate accepts. No real users.",
        cases=result,
    )


def none(base):
    c = Client(base).create()
    for i in range(1, 22):
        c.grant(i)
        c.act(i, "policy", settings={"quiet": True})
    state = c.send()
    for n in range(1, 8):
        o = state["order"]
        assert o["phase"] == "empty" and all(
            p["state"] == "veto" for p in o["candidates"]
        )
        assert len(set(p["peer"] for p in o["candidates"])) == n * 3
        if n < 7:
            state = c.act(0, "next", share=True)
    fail(lambda: c.act(0, "next", share=True), 409)
    s = c.act(0, "cancel")
    assert s["balance"] == 10000 and not s["order"]["winner"]
    return {
        "rounds": 7,
        "agents": 21,
        "notified": 0,
        "status": s["order"]["phase"],
        "balance": s["balance"],
    }


if __name__ == "__main__":
    url = sys.argv[1] if len(sys.argv) > 1 else LOCAL
    assert url in (CLOUD, LOCAL)
    if url == CLOUD:
        import httpx
        import acceptance

        # Reuse the TLS session. Never replay a write after an uncertain response.
        with httpx.Client(
            trust_env=False, timeout=25, transport=httpx.HTTPTransport(retries=2)
        ) as connection:
            acceptance.pool = connection
            try:
                report = scenarios(url, acceptance.TestClient)
            finally:
                acceptance.pool = None
    else:
        report = scenarios(url)
        report["allDnd"] = none(url)
    print({k: v for k, v in report.items() if k != "cases"})
    (
        HERE
        / "evidence"
        / ("match-" + ("cloud" if url == CLOUD else "local") + ".json")
    ).write_text(json.dumps(report, ensure_ascii=False, indent=2), "utf8")
