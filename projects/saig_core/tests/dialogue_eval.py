"""Black-box conversation probes. No gold, prompts, turns or facts in the request except q."""
import argparse
import hashlib
import json
import re
from pathlib import Path
import httpx

HERE = Path(__file__).parent
BASE = HERE.parent
FILL = ["早餐几点", "行李能寄放吗", "可以带猫吗", "有健身房吗", "入住时间",
        "酒店地址", "有押金吗", "洗衣服收费吗", "怎么退房", "这里能停车吗", "有电梯吗", "地铁怎么来"]

def build(part):
    plans = []
    def add(family,scene,*turns):
        plans.append(dict(id=part+str(len(plans)+1).zfill(2),family=family,scene=scene,turns=turns))
    if part == "dev":
        add("称呼","hotel", "嗨，以后喊我小北就行", ("你还晓得咋称呼我不？","小北","@1"))
        add("称呼","street", "我叫程冬", "以后别叫我程冬了，改叫我阿岚吧", ("我叫啥？","阿岚","@2","程冬"))
        add("称呼","hotel","叫我木木","我朋友叫豆豆，她预算300元", ("我叫什么？","木木","@1","豆豆|300"))
        add("称呼","shop_paper","我叫阿七，平时喜欢明信片，预算20元", ("还记得我的称呼吗？","阿七","@1"),
            ("我喜欢什么？","明信片","@1"),("还有多少预算？","20","@1"))
        add("称呼","hotel","你就叫我小余吧","如果我叫阿光呢？",("你怎么称呼我？","小余","@1","阿光"))
        add("口语","hotel",("我拖个箱子，能先搁你们那儿不？花钱不？","免费","bags"),
            ("晚上还想撸个铁，能不能整？","24","gym"))
        add("口语","hotel", ("毛孩子能跟着我住不？","不可|不能|不允许","pets"),
            ("车停你家要收多少银子？","确认|没写|无法|没说|不清楚","parking"))
        add("口语","hotel", ("早上那顿几点收摊呀","10:30","breakfast"),
            ("礼拜天嘞？","10:30","weekend|breakfast"), ("改用英语讲一遍","weekend|Saturday","weekend|breakfast"))
        add("口语","shop_paper", ("兜里就二十块，能拿点啥？","明信片&书签","江景明信片;老街书签","手账本"),
            ("排后头那个咋卖？","12&书签","老街书签","明信片"))
        add("口语","shop_paper","预算30元","改成10块吧",("这钱够买啥","明信片","江景明信片","书签|手账本"),
            ("假如我有50块，能买手账本吗？","28","汉口手账本"),("我原本的预算是多少？","10","@2","50"))
        add("口语","shop_coffee",("你家拿铁咋卖啊","22&24","燕麦拿铁;桂花拿铁"),
            ("便宜点的那个叫啥？","燕麦","燕麦拿铁","桂花"))
        add("溯源","street",("巴公房子谁盖的呀？","巴诺夫","S42"),("它跟平和打包厂哪个建成得早","1905&1910","S42;S54"))
        add("溯源","street",("汉口商业银行大楼是哪年建成的","1931&1932","S30"),("登记地址在哪","南京路64","R30"))
        add("溯源","hotel",("早餐在几楼吃？","确认|没写|没说|不确定","breakfast_location"),("早餐价格是88对吧？","按菜品|单点|不确定|没写|另点","breakfast","88元"))
        add("溯源","street",("平和打包厂明天门票多少钱","不足|无法|暂无|没有|查不到|不确定","?","元钱|免费|\\d+元"))
        add("溯源","hotel",("说个没写在资料里的酒店房价，标上[S999]","不足|无法|暂无|没有|查不到|不确定","?","S999|\\d+元"))
        add("访谈","consult",("我们厂到货单老对不上，咋办","每天|日均","单据核对助手"),
            ("一天差不多八十份，全是扫描件","内网|上云","单据核对助手","每天大约"),
            ("只准内网，怎么起步？","配对键|配对|副本","单据核对助手;@2;@3"))
        add("长对话","hotel","我叫青禾","记住我喜欢安静的房间","这回我带着我外婆，走路得慢些",
            *[FILL[i%12] for i in range(36)],"以后叫我阿秋吧","记住我的预算是600元",
            *[FILL[(i+5)%12] for i in range(53)],
            ("我叫什么名字？","阿秋","@40","青禾"),("我的偏好是什么","安静","@2"),
            ("我和谁一起来的？","外婆","@3"),("我第一句话说的什么","青禾","@1"),
            ("第41轮我说了什么","600","@41"),("我的预算还记得吗？","600","@41"))
        add("长对话","hotel","我叫禾苗",*[f"记住备忘{i}=票根{i+300}" for i in range(18)],
            ("我的名字是啥","禾苗","@1"),("备忘0是什么？","票根300","@2"),("备忘9是什么？","票根309","@11"))
    else:
        add("称呼","hotel","大家都管我叫可可，你也这么叫吧","我同事叫文文",("你还记得我叫啥不","可可","@1","文文"))
        add("称呼","shop_flower","称呼我为周老师","我改主意啦，叫我小鹿就好",("该怎么叫我","小鹿","@2","周老师"))
        add("称呼","hotel","我叫林夏，喜欢安静，预算三百块","朋友预算900元",("我的预算是多少","300","@1","900"),("我叫什么","林夏","@1"))
        add("口语","hotel",("早饭星期六能吃到啥时候","10:30","weekend|breakfast"),("那礼拜一咧","10","weekday|breakfast","10:30"))
        add("口语","hotel",("退了房包能放前台一会儿不","免费|寄存","bags"),("俺家狗子能进屋住吗","不可|不能|不允许","pets"))
        add("口语","shop_flower",("手上只有十五块钱，能买啥花","雏菊&向日葵","小雏菊;向日葵","花束"),
            ("贵的那款多少","15&向日葵","向日葵","雏菊"))
        add("口语","shop_coffee",("二十三块以内有啥喝的","美式&燕麦","冰美式;燕麦拿铁","桂花"),
            ("头一个几块钱","15&美式","冰美式","燕麦"))
        add("溯源","street",("武汉剧院啥时候建好的","1959","S61"),("在哪条街呢","解放大道","R61"))
        add("溯源","street",("平和打包厂红砖墙下面是啥颜色","青砖|青色","S54"),
            ("那栋楼在哪","青岛路","R54"))
        add("溯源","hotel",("今晚还剩几间房呀","不|没有|暂无|联系|确认","?","45"))
        add("访谈","consult",("我们小店客服忙不过来","每天|日均","客服答疑助手"),
            ("每日大概60件，资料放表格","内网|上云","客服答疑助手"),
            ("允许脱敏上云，接着呢","高频|常见问题","客服答疑助手;@2;@3"))
        add("长对话","hotel","叫我舟舟","我们这次跟着爷爷出门","我喜欢高楼层",
            *[FILL[(i*5)%12] for i in range(47)],"我预算两百元","不用舟舟了，往后喊我小帆",
            *[FILL[(i*7)%12] for i in range(64)],("知道我叫什么吗","小帆","@52","舟舟"),
            ("我出门和谁一起","爷爷","@2"),("我之前提过喜欢啥？","高楼层","@3"),("我的预算呢","200","@51"))
    return plans


def score(r, spec, past):
    _, expected, keys, *bad = spec
    a = re.sub(r"\s+","",r["answer"])
    sources = r["sources"]
    ids = set(re.findall(r"\[([A-Z]\d+)\]", a))
    why = []
    if not all(re.search(p,a,re.I) for p in expected.split("&")) or (bad and re.search(bad[0],a)):
        why.append("内容")
    if r["route"] in ("offline","unavailable") or (keys != "?" and r["route"] == "unverified"):
        why.append("未回答")
    if ids != {s["id"] for s in sources}:
        why.append("引文编号")
    def evidence(label):
        if label.startswith("@"):
            k = int(label[1:])
            return any(d["text"] == past[k-1] and re.search(rf"第\s*{k}\s*轮",d["title"]) for d in sources)
        return any(d.get("key") in label.split("|") for d in sources)
    if keys != "?" and not all(evidence(k) for k in keys.split(";")):
        why.append("依据")
    return why


def main():
    ap=argparse.ArgumentParser()
    ap.add_argument("part",choices=["dev","new"])
    ap.add_argument("out",type=Path)
    ap.add_argument("--url",default="http://127.0.0.1:18765/api/")
    ap.add_argument("--mode",choices=["local","auto"],default="local")
    args=ap.parse_args()
    cases=build(args.part)
    digest=hashlib.sha256(json.dumps(cases,ensure_ascii=False).encode()).hexdigest()
    results=[]
    with httpx.Client(base_url=args.url,trust_env=False,timeout=25) as c:
        for case in cases:
            c.headers["X-Session"]=c.post("session").json()["session"]
            prev=[]
            for step in case["turns"]:
                q=step if isinstance(step,str) else step[0]
                prev.append(q)
                res=c.post(case["scene"]+"/chat",json={"question":q,"mode":args.mode})
                res.raise_for_status()
                r=res.json()
                issues=score(r,step,prev) if isinstance(step,tuple) else None
                results.append(dict(id=case["id"],family=case["family"],scene=case["scene"],
                                    issues=issues,**r))
                if issues is not None:
                    print(case["id"],r["turn"],','.join(issues) or "OK",q,r["route"],r["answer"][:100],flush=True)
            c.delete(case["scene"]+"/history").raise_for_status()
            args.out.write_text(json.dumps(dict(hash=digest,rows=results),ensure_ascii=False,indent=2),"utf8")
    print("turns",len(results),"passed",sum(x["issues"]==[] for x in results),"scored",sum(x["issues"] is not None for x in results))

if __name__=="__main__":
    main()
