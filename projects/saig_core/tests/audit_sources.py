"""Compare captured IDs and source snapshots to the scene fixtures or earlier utterances."""
from collections import Counter
from pathlib import Path
import argparse
import json
import re

def audit(files):
    cards_dir=Path(__file__).resolve().parents[1]/"data"
    counts=Counter()
    turns=0
    uncited=[]
    errors=[]
    for path in files:
        originals={}
        for row in json.loads(path.read_text("utf8"))["rows"]:
            turns+=1
            ident=(row["id"],row["turn"])
            originals[ident]=row["q"]
            ids={s["id"] for s in row["sources"]}
            if set(re.findall(r"\[([A-Z]\d+)\]",row["answer"]))!=ids:
                errors.append((ident,"tags"))
            if not ids:
                uncited.append((row["q"],row["answer"]))
            cards=json.loads((cards_dir/(row["scene"]+".json")).read_text("utf8"))
            for ref in row["sources"]:
                kind=ref["id"][0]
                counts[kind]+=1
                if kind=="S":
                    gold=cards[int(ref["id"][1:])-1]
                    if any(gold.get(k,"")!=ref.get(k,"") for k in ("key","url","title","text","en","price")):
                        errors.append((ident,ref["id"]))
                elif kind in ("M","U","H"):
                    turn=int(re.search(r"第\s*(\d+)\s*轮",ref["title"])[1])
                    if originals.get((row["id"],turn))!=ref["text"]:
                        errors.append((ident,ref["id"]))
                else:
                    errors.append((ident,"requires independent tool receipt"))
    return dict(turns=turns,sources=sum(counts.values()),types=counts,
                answers_with_refs=turns-len(uncited),uncited=uncited,mismatches=errors)


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("files",type=Path,nargs="+")
    result=audit(parser.parse_args().files)
    print(json.dumps(result,ensure_ascii=False,indent=2))
    if result["mismatches"]:
        raise SystemExit(1)
