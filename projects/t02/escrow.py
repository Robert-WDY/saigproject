"""Virtual liabilities. Dr reduces one balance, Cr increases another.
All quantities are integer hundredths of one point. No real payment integration.
"""

from campus import require


def must(test):
    require(test, "托管流水不平或操作已处理，资金没有转出。", 422)


def entry(o, at, kind, source, credits, note):
    rows = o.setdefault("journal", [])
    total = sum(credits.values())
    must(
        total > 0
        and source not in credits
        and all(type(n) is int and n >= 0 for n in credits.values())
    )
    lines = [dict(account=source, debit=total, credit=0)]
    lines.extend(dict(account=k, debit=0, credit=n) for k, n in credits.items() if n)
    rows.append(
        dict(id=f"{o['id']}:{len(rows) + 1}", at=at, kind=kind, note=note, lines=lines)
    )


def migrate(o, at):
    """Open old in-flight orders without replaying any money movement."""
    if "journal" in o or not o.get("ledger"):
        return
    for j, (reason, refund, paid, held) in enumerate(o["ledger"]):
        if not j:
            entry(o, o.get("agreed", at), "lock", "owner", dict(escrow=held), reason)
        elif refund or paid:
            entry(
                o,
                at,
                "adjust" if held else ("release" if paid else "refund"),
                "escrow",
                dict(owner=refund, helper=paid),
                reason,
            )
        else:
            continue
        o["journal"][-1]["legacy"] = True
    if o.get("phase") in ("issue", "arbitration") and o["held"]:
        freeze(o, at)


def lock(s, n, at, note):
    o = s["order"]
    must(
        type(n) is int
        and 0 < n <= s["balance"][0]
        and not o.get("ledger")
        and not o.get("held")
    )
    entry(o, at, "lock", "owner", dict(escrow=n), note)
    s["balance"][0] -= n
    o["held"] = n
    o["ledger"].append([note, 0, 0, n])


def adjust(s, diff, at, note):
    o = s["order"]
    must(type(diff) is int and 0 <= diff < o["held"] and not o.get("disputed"))
    migrate(o, at)
    if diff:
        entry(o, at, "adjust", "escrow", dict(owner=diff), note)
    s["balance"][0] += diff
    o["held"] -= diff
    o["returned"] += diff
    o["ledger"].append([note, diff, 0, o["held"]])


def freeze(o, at):
    if o.get("disputed"):
        return
    if "journal" not in o:
        migrate(o, at)
        if o.get("disputed"):
            return
    entry(
        o, at, "dispute", "escrow", dict(dispute=o["held"]), "暂停常规放款，转争议冻结"
    )
    o["disputed"] = True


def close(s, refund, at, why):
    o = s["order"]
    migrate(o, at)
    held = o["held"]
    must(
        type(refund) is int and 0 <= refund <= held and held > 0 and not o.get("closed")
    )
    paid = held - refund
    must(not paid or o.get("peer") in range(1, len(s["balance"])))
    kind = "split" if paid and refund else "refund" if not paid else "release"
    entry(
        o,
        at,
        kind,
        "dispute" if o.get("disputed") else "escrow",
        dict(owner=refund, helper=paid),
        why,
    )
    if paid:
        s["balance"][o["peer"]] += paid
    s["balance"][0] += refund
    o.update(held=0, paid=paid, returned=o["returned"] + refund, closed=at)
    o["ledger"].append([why, refund, paid, 0])
    return paid


def check_order(o):
    if not o.get("journal"):
        return
    accounts = dict(owner=0, escrow=0, dispute=0, helper=0)
    for i, txn in enumerate(o["journal"], 1):
        must(txn["id"] == f"{o['id']}:{i}")
        delta = 0
        for line in txn["lines"]:
            k, d, c = line["account"], line["debit"], line["credit"]
            must(
                k in accounts
                and type(d) is type(c) is int
                and min(c, d) == 0
                and max(c, d) > 0
            )
            delta += c - d
            accounts[k] += c - d
        must(
            delta == 0
            and min(accounts["escrow"], accounts["dispute"], accounts["helper"]) >= 0
        )
    must(
        accounts["dispute"] + accounts["escrow"] == o["held"]
        and accounts["helper"] == o["paid"]
    )
    must(
        accounts["owner"] == -o["paid"] - o["held"]
        and o["returned"] - o["ledger"][0][-1] == accounts["owner"]
    )
    must(accounts["dispute"] == (o["held"] if o.get("disputed") else 0))


def book_row(o):
    # Keep no images, invitations, addresses, free text, or chat in the long statement.
    return dict(
        id=o["id"],
        phase=o["phase"],
        journal=o["journal"],
        paid=o["paid"],
        returned=o.get("returned", 0),
        held=o.get("held", 0),
    )


def statement(s):
    recent = [book_row(o) for o in [s["order"], *s["past"]] if o.get("journal")]
    records = recent + s.get("olderBooks", [])
    totals = {key: sum(r[key] for r in records) for key in ("paid", "held", "returned")}
    net = 0
    balanced = True
    for r in records:
        flow = 0
        for j in r["journal"]:
            lines = j["lines"]
            if sum(x["debit"] - x["credit"] for x in lines):
                balanced = False
            flow += sum(
                x["debit"] - x["credit"] for x in lines if x["account"] == "owner"
            )
        net += flow
        if flow != r["paid"] + r["held"]:
            balanced = False
    balance = s["balance"][0]
    return dict(
        orders=records,
        balance=balance,
        initial=10000,
        balanced=balanced and 10000 - net == balance,
        **totals,
    )
