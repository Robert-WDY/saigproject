"""Fault injection in a temporary, isolated four-process cluster, using the real worker HTTP APIs."""

from __future__ import annotations
from contextlib import ExitStack
from pathlib import Path
import json, socket, sys, tempfile
from client import Client, Error, CARD, slot, fail

HERE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(HERE))
from campus import Refusal
from store import Desk
from peers import Cluster, message
from protocol import uid
import orders


def ports():
    with ExitStack() as stack:
        sockets = [stack.enter_context(socket.socket()) for _ in range(4)]
        for s in sockets:
            s.bind(("127.0.0.1", 0))
        return [s.getsockname()[1] for s in sockets]


class Faults:
    def __init__(self, cluster):
        self.cluster = cluster
        self.drop = None
        self.before = None
        self.omitted = []

    def configure(self, *args):
        return self.cluster.configure(*args)

    def emit(self, space, job):
        purpose = job["purpose"]
        if purpose == self.before:
            raise ConnectionError("test before dispatch")
        receipt = self.cluster.emit(space, job)
        if purpose == self.drop:
            self.omitted.append(receipt)
            self.drop = None
            raise TimeoutError("test after delivery")
        return receipt


class InRoom(Client):
    def __init__(self, d):
        super().__init__()
        self.d = d
        self.create()
        self.grant(2)
        self.grant(-1)

    def api(self, route, data=None, token=None, headers=None):
        try:
            if route == "api/create":
                return self.d.create()
            if route == "api/access":
                return self.d.grant(token, data["actor"], data["mode"])
            return self.d.handle(token, body=data, kind=route[4:])
        except Refusal as e:
            raise Error(e.status, str(e)) from None


def run(path):
    clock = [1797540000.0]
    fa = Faults(Cluster(path, ports()).start())

    def open_desk():
        return Desk(path / "phase.db", fa, clock=lambda: clock[0])

    evidence = {}
    try:
        d = open_desk()
        c = InRoom(d)
        c.send()
        fa.drop = "offer"
        c.offer(2)
        s = c.state()
        assert s["order"]["jobs"] == 1 and slot(s, 2)["state"] == "responding"
        fail(lambda: c.choose(2), 409)
        # Simulate all processes stopping after the recipient commits but before the gateway sees its response.
        omitted = fa.omitted[-1]
        fa.cluster.close()
        fa.cluster = Cluster(path, ports()).start()
        previous = d
        d = c.d = open_desk()
        assert previous is not d
        clock[0] += 3
        d.tick()
        again = next(w for w in c.wire() if w["purpose"] == "offer")
        assert again["req"] == omitted["req"] and again["res"] == omitted["res"]
        assert slot(c.state(), 2)["state"] == "offered"
        evidence["lostOfferRestart"] = dict(
            requestReused=True, identicalReceipt=True, hosts=fa.cluster.health()
        )
        # Inspect the receiving host independently. A changed quote must fail locally,
        # even if it reaches the peer with the original task and context.
        room_id = d.auth(c.token[0])[0]
        o = c.state()["order"]
        q = slot({"order": o}, 2)
        for wrong in [{"fee": "8"}, {"time": "12:19"}, {"place": "东门"}]:
            req = message(
                0,
                2,
                o["id"],
                dict(
                    action="confirm",
                    quote=q["quote"],
                    terms=dict(q["proposal"], **wrong),
                ),
                task=q["task"],
            )
            assert fa.cluster.emit(room_id, req)["res"]["error"]["code"] == -32004
        req = message(
            0,
            2,
            o["id"],
            dict(action="confirm", quote=uid(), terms=q["proposal"]),
            task=q["task"],
        )
        assert fa.cluster.emit(room_id, req)["res"]["error"]["code"] == -32004
        evidence["independentReceiverMismatchesRejected"] = 4
        fa.drop = "confirm"
        sealed = c.choose(2)
        assert sealed["order"]["phase"] == "sealing" and sealed["order"]["jobs"] == 1
        fail(lambda: c.act(2, "arrive", present=True), 409)
        clock[0] += 3
        d.tick()
        assert c.state()["order"]["phase"] == "paired"
        assert (
            next(w for w in c.wire() if w["purpose"] == "confirm")["res"]
            == fa.omitted[-1]["res"]
        )
        c.act(2, "arrive", present=True)
        fa.drop = "receive"
        paid = c.act(0, "receive", received=True, release=True)
        assert paid["order"]["jobs"] == 1 and paid["balance"] == 9400
        fail(lambda: c.act(0, "receive", received=True, release=True), 409)
        clock[0] += 3
        d.tick()
        settled = c.state()["order"]
        assert (
            settled["jobs"] == 0
            and sum(r["kind"] == "签收放款" for r in settled["ledger"]) == 1
        )
        evidence["lateReceipts"] = {
            "sealsRecovered": True,
            "payments": 1,
            "ledger": [x["kind"] for x in settled["ledger"]],
        }
        c = InRoom(d)
        c.send()
        c.offer(2)
        fa.before = "ack"
        c.choose(2)
        for jump in (3, 5, 9):
            clock[0] += jump
            d.tick()
        o = c.state()["order"]
        assert o["phase"] == "disputed" and not o["agreed"] and o["frozen"] == 600
        fail(lambda: c.act(-1, "resolve", checked=True, verdict="release"), 422)
        c.act(-1, "resolve", checked=True, verdict="refund")
        assert c.state()["balance"] == 10000
        evidence["missingAck"] = "disputed; only refund permitted"
        fa.before = None
        c = InRoom(d)
        fa.drop = "invite"
        s = c.act(
            0,
            "send",
            terms=CARD,
            hold=True,
            share=True,
            delegation=dict(cap="7", oneAtATime=True),
        )
        assert s["order"]["jobs"] == 1
        c.act(0, "cancel")
        clock[0] += 3
        d.tick()
        end = c.state()["order"]
        assert end["phase"] == "cancelled" and not end["jobs"] and not end["frozen"]
        tid = fa.omitted[-1]["res"]["result"]["task"]["id"]
        assert any(
            w["purpose"] == "CancelTask" and w["req"]["params"]["id"] == tid
            for w in c.wire()
        )
        evidence["lateAfterWithdrawal"] = "task canceled; no reactivation"
        c = InRoom(d)
        c.send()
        c.offer(2)
        c.choose(2)
        c.act(2, "arrive", present=True)
        c.act(0, "receive", received=True, release=True)
        paid = c.state()
        assert paid["spent"] == 600
        clock[0] += 86400
        midnight = c.d.handle(c.token[0], since=paid["rev"])
        assert (
            midnight["day"] != paid["day"]
            and midnight["spent"] == 0
            and midnight["balance"] == 9400
        )
        evidence["simulatedDayRollover"] = {
            "dailyUsageReset": True,
            "balancePreserved": 9400,
        }
        c = InRoom(d)
        c.send()
        c.act(2, "ask", peer=0, text="能替我结下账，见个面，再发下定位吗？")
        clock[0] += 301
        d.tick()
        assert set(c.state()["chats"][0]["actions"].values()) == {"expired"}
        clock[0] += 300
        d.tick()
        assert (
            c.state()["order"]["phase"] == "timeout" and c.state()["balance"] == 10000
        )
        clock[0] += 86402
        d.purge()
        fail(lambda: c.state(), 401)
        evidence["simulatedExpiration"] = ["approvals", "unmatched", "room"]
        # Deliberately invalidate the ledger at the unit boundary. No shared DB receives this.
        invalid = orders.initial(clock[0])
        invalid["balances"][0] -= 1
        try:
            orders.invariant(invalid)
        except ArithmeticError:
            evidence["negativeControl"] = "unbalanced state caught"
        else:
            raise AssertionError("the balance invariant did not fire")
        return evidence
    finally:
        fa.cluster.close()


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as tmp:
        data = run(Path(tmp))
    print(json.dumps(data, ensure_ascii=False, indent=2))
    (HERE / "evidence/recovery-local.json").write_text(
        json.dumps(data, ensure_ascii=False, indent=2), "utf8"
    )
