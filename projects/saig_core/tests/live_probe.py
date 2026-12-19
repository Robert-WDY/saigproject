"""Explicit manual run against a configured server. Uses synthetic data and consumes API quota."""
import argparse
import json
from pathlib import Path

import httpx

PROBES = [
    ("hotel","我到店还早，俩行李箱能白放会儿不？", "免费寄存，不能承诺过夜"),
    ("hotel","早饭工作日跟双休分别几点收？", "工作日10时，周末10时30分"),
    ("hotel","我养只猫，可以带着一起过夜吗？", "不允许宠物"),
    ("hotel","帮我看看今晚还有几间大床房。", "无法查实时房态"),
    ("street","巴公房子跟平和打包厂原来各干啥用？", "公寓与打包基地，需两处依据"),
    ("street","上面这俩哪个先建成？具体哪一年？","平和打包厂1905年，巴公房子1910年"),
    ("shop_paper","我想送同学个读书能用的小东西，控制在我的预算内。","书签12元，引用预算与商品"),
    ("shop_paper","明信片是卖12块吧，书签是不是8块？","纠正价格，8元明信片，12元书签"),
    ("consult","我们是做五金零售的，顾客天天问退换，想先做点啥？","客服答疑，追问缺项"),
]


def main():
    p=argparse.ArgumentParser()
    p.add_argument("output",type=Path)
    p.add_argument("--url",default="http://127.0.0.1:18765/api/")
    args=p.parse_args()
    rows=[]
    with httpx.Client(base_url=args.url,timeout=24,trust_env=False) as c:
        assert c.get("scenes").json()["model"]
        c.headers["X-Session"]=c.post("session").json()["session"]
        try:
            for scene,q,goal in PROBES:
                if scene=="shop_paper" and "预算" in q:
                    c.post(scene+"/chat",json={"question":"记住我的预算是15元"}).raise_for_status()
                events=[]
                with c.stream("POST",scene+"/stream",json={"question":q,"mode":"model"}) as res:
                    res.raise_for_status()
                    for line in res.iter_lines():
                        if line.startswith("event: "):
                            kind=line[7:]
                        elif line.startswith("data: "):
                            events.append((kind,json.loads(line[6:])))
                route=events[-1][1].get("route","error")
                text="".join(e["text"] for k,e in events if k=="delta")
                row=dict(scene=scene,q=q,goal=goal,events=events,consistent=events[-1][1].get("answer")==text)
                print(route,q,text,flush=True)
                rows.append(row)
                args.output.write_text(json.dumps(rows,ensure_ascii=False,indent=2),"utf8")
        finally:
            for scene in {s for s,_,_ in PROBES}:
                c.delete(scene+"/history")


if __name__=="__main__":
    main()
