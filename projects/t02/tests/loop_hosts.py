"""No model fixtures on this path. Check the actual four HTTP workers both directions."""

from judge_rules import ready, act, deliver
from peers import Cluster
from tempfile import TemporaryDirectory
from meal_events import prepare, send
import socket


def run():
    with TemporaryDirectory() as td:
        sockets = [socket.socket() for _ in range(4)]
        for sock in sockets:
            sock.bind(("127.0.0.1", 0))
        ports = [sock.getsockname()[1] for sock in sockets]
        for sock in sockets:
            sock.close()
        cluster = Cluster(td, ports).start()
        try:
            s = ready()
            deliver(s)
            act(s, "owner", "receive")
            o = s["order"]
            prepare(o)
            send(o, cluster, 1)
            assert len(o["events"]) == len(o["notifications"]) > 5, (
                len(o["events"]),
                len(o["notifications"]),
            )
            assert {w["skill"] for w in o["notifications"]} == {"campus.events"}
            assert {bool(w["dest"]) for w in o["notifications"]} == {True, False}
            print("4 HTTP hosts", len(o["events"]), "event receipts")
        finally:
            cluster.close()


if __name__ == "__main__":
    run()
