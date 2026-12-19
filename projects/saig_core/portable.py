"""Embed the same local turn as Agent without storing a second user database."""
import json
import re
import sys
from pathlib import Path

from .local import local_turn
from .memory import SENSITIVE
from .scenes import Scene, street, hotel


class Window:
    """Only the caller's window is accessible. Never substitute the oldest retained row."""
    def original(self, scope, number):
        return None

    def find_original(self, scope, q):
        return None


def advance(scene, state, q):
    _, result, route = local_turn({}, scene, state, q, Window(), None)
    if not result:
        return None
    text, refs = result
    if route == "greeting":
        text = text.split("想随便聊聊")[0].replace("住客助手助手","住客助手")
    if route == "local":
        state["topic"] = [d["id"] for d in refs if d["id"] in scene.docs]
    return dict(text=text, sources=refs, route=route)


def process(req):
    domain, q = req["domain"], req["q"]
    if SENSITIVE.search(q):
        return {"blocked":True}
    is_guest = domain == "hotel"
    rows = json.loads((Path(__file__).parent/"data"/(domain+".json")).read_text("utf8"))
    scene = Scene("住客助手" if is_guest else "江岸老街", "", rows, hotel if is_guest else street)
    index = {d["key"]:d["id"] for d in scene.docs.values()}
    state = req.get("state") or dict(facts={}, seq=0, turns=[], topic=[])
    if "prev" in req:
        state["topic"] = [index[k] for k in req["prev"] if isinstance(k,str) and k in index]
    hit = advance(scene,state,q)
    if is_guest:
        if hit and hit["route"]=="local":
            return {"ids":[s["key"] for s in hit["sources"]] or ["unknown"]}
        return {}
    state["turns"] = (state["turns"]+[dict(q=q,turn=state["seq"])])[-160:]
    if len(state["facts"])>16:
        for k in list(state["facts"]):
            if len(state["facts"])<=16:
                break
            if k not in ("预算","称呼","偏好","同行人"):
                del state["facts"][k]
    return {"state":state,"hit":hit}


if __name__=="__main__":
    print(json.dumps(process(json.load(sys.stdin)),ensure_ascii=False))
