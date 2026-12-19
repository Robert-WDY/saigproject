"""Aggregate review flags without receiving filenames, images or provenance text."""

def summarize(rows):
    if not isinstance(rows, list) or len(rows) > 5000:
        raise ValueError("每批最多汇总 5000 项")
    fields = ("rights", "source", "visible", "implicit")
    counts = {"all": len(rows), **dict.fromkeys(fields, 0)}
    result = []
    seen = set()
    for row in rows:
        if not isinstance(row, dict) or set(row) != {"index", *fields}:
            raise ValueError("复核字段无效")
        idx = row["index"]
        if type(idx) is not int or idx < 0 or idx in seen:
            raise ValueError("无效的作品序号")
        seen.add(idx)
        if not all(type(row[key]) is bool for key in fields):
            raise ValueError("复核状态应为布尔值")
        flags = [key for key in fields if not row[key]]
        for key in flags:
            counts[key] += 1
        result.append({"index": idx, "flags": flags})
    return {"rows": result, "counts": counts}
