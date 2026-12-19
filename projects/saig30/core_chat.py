"""Stateless adapter. Product data always comes from the currently published revision."""
import re
import sys
from decimal import Decimal
from pathlib import Path

import market
import shop_agent
if not (Path(__file__).parent/"saig_core").is_dir():
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from saig_core.memory import PINNED, SENSITIVE, money_text, HYPOTHETICAL
from saig_core.portable import advance
from saig_core.scenes import Scene, shop


def catalog(s):
    items = s["items"]
    rows = [dict(key="shop", title="摊主登记", text="，".join(s[k] for k in ("name","place","stall","hours","note") if s.get(k)))]
    for item in items:
        name = item["name"]
        rows.append(dict(key=name, aliases=[name,name[-2:]], title="商品标价 · "+name,
                         text=f"{name} {item['price']} 元/{item.get('unit','件')}"+(" · "+item["spec"] if item.get("spec") else ""),price=item["price"]))
    if s.get("paused"):
        rows[0]["text"]="暂停营业，通常营业安排如下。"+rows[0]["text"]
    return Scene(s["name"],"",rows,shop)


def answer(s, req):
    q=market.clean(req.get("q"),220)
    market.check(not SENSITIVE.search(q),"请去掉隐私信息后再问。")
    data,budget,original=shop_agent.prepare(s,req,q)
    mem=req.get("memory")
    if not isinstance(mem,dict) or mem.get("shop")!=req.get("id"):
        mem={}
    scene=catalog(s)
    n=data["questionCount"]
    state=dict(seq=n, topic=[], turns=[], facts={})
    for k,f in (mem["facts"] if isinstance(mem.get("facts"),dict) else {}).items():
        if (k in PINNED and isinstance(f,dict) and isinstance(f.get("value"),str)
                and isinstance(f.get("quote"),str) and type(f.get("turn")) is int and 0<f["turn"]<=n):
            state["facts"][k]=dict(value=f["value"][:60],quote=f["quote"][:220],turn=f["turn"])
    if budget is not None and "预算" in state["facts"]:
        state["facts"]["预算"]["value"]=market.money(budget)+" 元"
    last=data["recent"][-1]["a"] if data["recent"] else ""
    shown=sorted((last.find(d["key"]),i) for i,d in scene.docs.items() if i!="S1" and d["key"] in last)
    state["topic"]=[i for _,i in shown]
    state["turns"]=[dict(turn=n-len(data["recent"])+i+1,q=t["q"]) for i,t in enumerate(data["recent"])]
    hit=advance(scene,state,req["q"].strip())
    facts={k:v for k,v in state["facts"].items() if k in PINNED}
    if "预算" in facts and facts["预算"]["turn"]==n+1:
        amount=int(Decimal(facts["预算"]["value"].split()[0])*100)
        if 0<=amount<10**9:
            budget=amount
            if original is None:original=budget
    # Currency in a price check is not a declaration of spending power.
    if not HYPOTHETICAL.search(q) and re.match(r"^\s*\d+(?:\.\d+)?\s*(元|块).*(能买|组合|能拿|以内|能选)",money_text(q)):
        amount=int(Decimal(re.match(r"^\s*(\d+(?:\.\d+)?)",money_text(q))[1])*100)
        if amount<10**9:
            budget=amount
            if original is None:original=budget
            facts["预算"]=dict(value=market.money(budget)+" 元",quote=req["q"].strip(),turn=n+1)
    memory=dict(shop=req["id"],lang="zh",budget=budget,original=original,
                pick=data["memory"]["selection"],summary=data["memory"]["summary"],facts=facts)
    english=req.get("language")=="en" or (req.get("language")!="zh" and (not re.search("[一-鿿]",q) or re.search("英文|英语",q)))
    if not english and re.search("我.*(?:第.{1,6}(?:轮|句|条)|刚刚|刚才|上句|上一句|最初|最开始).*(?:说|问)|第.{1,6}轮我说",q):
        from saig_core.memory import arabic
        m=re.search(r"第([一二三四五六七八九十百两零\d]+)(?:轮|句|条)",q)
        number=(int(m[1]) if m[1].isdigit() else arabic(m[1])) if m else 1 if re.search('最初|最开始',q) else n
        if number>0:
            return dict(a=f"你第 {number} 轮的原话是",mode="history",history=dict(source="q", index=number),memory=memory,core="saig_core")
    if hit and not english and not re.search("组合|怎么搭|送给|送同|想送|挑个|礼物|读书|搭配|几份|加上|一共|之前.*现在|原来.*现在|适合|推荐|帮我选|毕业|寄语",q):
        # For follow-ups, keep the order of products actually named in the latest answer.
        return dict(a=hit["text"],mode="core",memory=memory,core="saig_core",sources=hit["sources"])
    try:
        res=market.chat(s,dict(req,memory=memory))
    except shop_agent.Unavailable:
        card=scene.docs["S1"]
        return dict(a=("I can't verify that right now. Please ask the seller. " if english else
                       "这次没能核实，建议向摊主确认。以下是摊主登记的信息。\n")+card["text"]+" [S1]",
                    mode="fallback",memory={**memory,"lang":"en" if english else "zh"},core="saig_core",sources=[card])
    res["core"]="saig_core"
    if HYPOTHETICAL.search(q):
        res["memory"].update(budget=budget,original=original)
    if res["memory"]["budget"]!=budget:
        if res["memory"]["budget"] is None:facts.pop("预算",None)
        else:facts["预算"]=dict(value=market.money(res["memory"]["budget"])+" 元",quote=q,turn=n+1)
    res["memory"]["facts"]=facts
    if res["mode"]!="history":
        res["sources"]=[d for i,d in scene.docs.items() if i!="S1" and d["key"] in res["a"]]
        note_used=res.pop("note_used",False)
        if not res["sources"] or note_used or any(k in res["a"] for k in ("自取","代写","摊位","营业","打包")):
            res["sources"].append(scene.docs["S1"])
        if "预算" in facts and re.search("预算|budget|以内|还剩|推荐|想送|挑个",q+res["a"],re.I):
            f=facts["预算"]
            res["sources"].append(dict(id="M1",title=f"第 {f['turn']} 轮 · 预算",text=f["quote"]))
    return res
