"""Optional build step. Run from workspace root: python -m saig_core.import_examples."""
import json
import subprocess
import sys
from pathlib import Path

from saig32.knowledge import FACTS, SOURCES


def save(name, data):
    path = Path(__file__).parent / "data" / f"{name}.json"
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False), "utf8")
    print(name, len(data))


def main():
    raw = subprocess.check_output([
        "node", "--input-type=module", "-e",
        "import {sources, places} from './saig23/chat/library.mjs';"
        "console.log(JSON.stringify({sources,places}))",
    ], cwd=Path(__file__).resolve().parents[1])
    streets = json.loads(raw)
    places = {p["id"]: p for p in streets["places"]}
    save("street", [{
        "title": s["zh"] + " · " + s["label"], "url": s["url"],
        "aliases": [s["zh"], s["en"], *places[s["id"]]["aliases"]],
        "text": s["text"], "key": k,
    } for k, s in streets["sources"].items()])
    save("hotel", [{
        "key": key, "text": f.zh, "en": f.en, "pattern": f.pattern,
        "title": " / ".join(SOURCES[r][0] for r in f.refs),
        "url": next((SOURCES[r][2] for r in f.refs if SOURCES[r][2].startswith("https://")), ""),
    } for key, f in FACTS.items() if key not in {"privacy", "help", "unknown"}])
    plans = json.loads(subprocess.check_output([
        "node", "-e",
        "const e=require('./saig31/www/engine.js');"
        "console.log(JSON.stringify(e.choices[1].map((q,i)=>[q,e.diagnose(['示例',5,i,3,3,4,2]).first])))"
    ], cwd=Path(__file__).resolve().parents[1]))
    save("consult", [dict(key=p["title"], start=p["start"], title="问策 · 通用试点模板 · "+p["title"],
                          aliases=[label, p["title"]], text=f"{label}。{p['flow']}{p['start']}{p['test']}")
                     for label,p in plans])
    shops = json.loads(subprocess.check_output([
        sys.executable, "-c", "import json,market;print(json.dumps(market.SAMPLES))"
    ], cwd=Path(__file__).resolve().parents[1] / "saig30"))
    for key, shop in shops.items():
        base = {"title": shop["name"] + " · 示例摊主登记表", "url": ""}
        rows = [dict(base, key="shop", text="，".join(shop[k] for k in ("name", "place", "hours", "note")),
                     aliases=["地址", "营业", "几点", "在哪", "自取", "包装", "open", "where"])]
        for item in shop["items"]:
            rows.append(dict(base, key=item["name"], text=f"{item['name']} {item['price']} 元",
                             aliases=[item["name"],item["name"][-2:]], price=item["price"]))
        save("shop_" + key, rows)


if __name__ == "__main__":
    main()
