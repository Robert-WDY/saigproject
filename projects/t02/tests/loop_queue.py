"""Local scheduling checks without remote inference or order creation."""
import sys
import tempfile
import threading
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from types import SimpleNamespace

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from meals import Meals, now
from store import Limiter
from meal_agent import Offline


def test():
    with tempfile.TemporaryDirectory() as work:
        m = Meals(Path(work)/"rooms.sqlite", SimpleNamespace(limits=Limiter(),model=SimpleNamespace(key=None)))
        owner = m.call(None, {"op":"new"}, "local")["token"]
        scene = m.call(owner, dict(op="scene", rev=0, id=0, free=False, willing=True, soldOut=False, minFee=3), "local")
        assert not any(a["free"] for a in scene["campus"])
        res = m.call(owner, dict(op="talk", rev=scene["rev"], text="帮我从东门驿站取两件小快递，十二点半送到图书馆东门"), "local")
        assert res["order"]["phase"]=="no" and res["order"]["asked"]==[]
        assert res["order"]["screenings"][0]["sent"]==0 and res["balance"]==10000
        cleared = m.call(owner, dict(op="clear", rev=res["rev"], close=True), "local")
        assert not cleared["order"].get("phase")
        start = threading.Barrier(4)
        release = threading.Event()
        cancelled = threading.Event()
        room = dict(order=dict(due=now()+100))
        def hold(space, job):
            start.wait(timeout=5)
            assert release.wait(5)
            return job
        with ThreadPoolExecutor(5) as pool:
            busy = [pool.submit(m.dispatch_proposal, room, hold, "meal:queue", i) for i in range(3)]
            start.wait(timeout=5)
            try:
                pending = dict(room, _current=lambda: not cancelled.is_set())
                queued = pool.submit(m.dispatch_proposal, pending, lambda *_: 5, "meal:queue", 4)
                assert pool.submit(m._with_slot, .3, lambda: 7).result(timeout=1) == 7
                cancelled.set()
            finally:
                release.set()
            assert [j.result() for j in busy] == [0, 1, 2]
            try:
                queued.result(timeout=1)
            except Offline:
                pass
            else:
                raise AssertionError("cancelled proposal should not reach the model")
            assert m.dispatch_proposal(room, lambda *a: 9, "meal:queue", 9) == 9
    print("PASS: draft capacity reserved, cancelled queue entry skipped, capacity restored")


if __name__ == "__main__":
    test()