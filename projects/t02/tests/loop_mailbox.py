"""Check the server-side mailbox without using a model or a shared database."""
from pathlib import Path
import sys, tempfile
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from meals import Meals
from campus import Refusal
from store import Limiter


def test():
    with tempfile.TemporaryDirectory() as tmp:
        db = Path(tmp) / 'orders.db'
        desk = SimpleNamespace(model=SimpleNamespace(key=None), limits=Limiter())
        server = Meals(db, desk)
        def call(token, op, **args):
            return server.call(token, dict(op=op, **args), "127.0.0.1")
        def blocked(token, op, **args):
            try:
                call(token, op, **args)
            except Refusal:
                return
            raise AssertionError(op)
        owner = call(None, "new")["token"]
        link = call(owner, "openMail", rev=0, peer=1)["contactKey"]
        for op in ["state", "scan", "activity", "statement", "talk", "openMail", "switch"]:
            blocked(link, op, rev=1)
        answer = call(link, "deliverLetter", peer=2, text="核对一下电话后四位")
        assert set(answer)=={"answer"} and "不确认" in answer["answer"]
        data = call(owner, "state")
        assert data["notices"][-1]["peer"]==1 and data["balance"] == 10000
        server = Meals(db, desk)
        history = call(owner, "activity", rev=data["rev"])
        assert len(history["changes"])==2 and history["current"]["received"]==1
        assert link not in str(history) and "四位" not in str(history)
        fresh = call(owner, "openMail", rev=data["rev"], peer=2)["contactKey"]
        blocked(link, "deliverLetter", text="你好")
        with patch("meals.now", return_value=data["now"]+601):
            blocked(fresh, "deliverLetter", text="你好")
        call(owner, "closeMail", rev=data["rev"]+1)
        blocked(fresh, "deliverLetter", text="你好")
        print("PASS: scoped contact, spoof protection, privacy, restart, rotation, expiry, closure")


if __name__ == "__main__":
    test()