"""Observable contract scoring. Unknown annotations are N/A, never inferred Gold."""
from __future__ import annotations

import math
import re
import statistics
from collections import Counter, defaultdict
from typing import Any

SCORER_VERSION = "2.1.0"
FAILURE_CODES = ("wrong_video", "empty", "same_video_iou0", "partial_iou",
                 "negative_false_positive", "must_not_violation")
PLAN_FIELDS = ("slot_id", "modality", "asset_role", "required_count")


def safe_div(a, b):
    return a / b if b else 0.0


def mean(values):
    values = [v for v in values if v is not None]
    return statistics.fmean(values) if values else None


def percentile(values, pct):
    if not values:
        return None
    values = sorted(values)
    position = (len(values) - 1) * pct
    lo, hi = math.floor(position), math.ceil(position)
    return values[lo] + (values[hi] - values[lo]) * (position - lo)


def normalize_text(value):
    return re.sub(r"[\W_]+", "", str(value or "").lower(), flags=re.UNICODE)


def normalize_sql(value):
    return re.sub(r"\s+", " ", str(value or "").strip().rstrip(";").lower())


def iou(a, b, c, d):
    if not (0 <= a < b and 0 <= c < d):
        return 0.0
    return safe_div(max(0, min(b, d) - max(a, c)), max(b, d) - min(a, c))


def service_names(calls):
    return [c if isinstance(c, str) else c.get("service") for c in calls or []
            if isinstance(c, str) or isinstance(c, dict) and c.get("service")]


def ranges(gold):
    result = list(gold.get("accepted_time_ranges") or [])
    if "start_ms" in gold and "end_ms" in gold:
        result = [{"start_ms": gold["start_ms"], "end_ms": gold["end_ms"]}, *result]
    return result


def temporal_match(candidate, gold):
    windows = ranges(gold)
    if not windows:
        return True, None, None
    a, b = candidate.get("start_ms"), candidate.get("end_ms")
    if not isinstance(a, (int, float)) or not isinstance(b, (int, float)) or not 0 <= a < b:
        return False, 0.0, None
    outcomes = []
    for window in windows:
        c, d = window["start_ms"], window["end_ms"]
        overlap = iou(a, b, c, d)
        tolerance = window.get("temporal_tolerance_ms", gold.get("temporal_tolerance_ms", 0))
        boundary_ok = abs(a-c) <= tolerance and abs(b-d) <= tolerance
        passed = overlap >= window.get("temporal_iou_min", gold.get("temporal_iou_min", .5)) or boundary_ok
        outcomes.append((passed, overlap, (abs(a-c) + abs(b-d)) / 2))
    # A signed alternative window is sufficient. Prefer passing windows, then IoU.
    return max(outcomes, key=lambda x: (x[0], x[1], -x[2]))


def observed(candidate, field):
    return candidate.get(field, (candidate.get("provenance") or {}).get(field))


def observed_ids(candidate, kind):
    values = set(candidate.get(f"{kind}_ids") or [])
    fields = ("event_id", "parent_event_id") if kind == "event" else ("evidence_id", "matched_evidence_id")
    for field in fields:
        value = observed(candidate, field)
        if value:
            values.add(value)
    values.update((candidate.get("provenance") or {}).get(f"{kind}_ids") or [])
    return values


def layer_match(candidate, gold, kind):
    ids = gold.get(f"accepted_{kind}_ids") or []
    types = gold.get("required_evidence_types") or [] if kind == "evidence" else []
    if not ids and not types:
        return None
    if candidate.get("asset_id") != gold.get("asset_id"):
        return False
    if ids and not set(ids) & observed_ids(candidate, kind):
        return False
    if types:
        actual = set(observed(candidate, "evidence_types") or [])
        if observed(candidate, "evidence_type"):
            actual.add(observed(candidate, "evidence_type"))
        if not set(types).issubset(actual):
            return False
    return True


def candidate_match(predicted, gold):
    # Exact node identity must NEVER override an inconsistent parent asset.
    if not gold.get("asset_id") or predicted.get("asset_id") != gold["asset_id"]:
        return False, None
    timing, overlap, _ = temporal_match(predicted, gold)
    explicit = [layer_match(predicted, gold, kind) for kind in ("event", "evidence")]
    if False in explicit:
        return False, overlap
    identity = predicted.get("node_id") in {gold.get("node_id"), *(gold.get("accepted_node_ids") or [])}
    explicit_identity = True in explicit
    products = set(observed(predicted, "product_ids") or [])
    if gold.get("required_product_ids") and not set(gold["required_product_ids"]).issubset(products):
        return False, overlap
    attrs = observed(predicted, "attributes") or {}
    if any(attrs.get(k) != v for k, v in (gold.get("required_attributes") or {}).items()):
        return False, overlap
    return bool(timing and (identity or explicit_identity or ranges(gold))), overlap


def group_candidates(slot):
    groups = defaultdict(list)
    for i, item in enumerate(slot.get("gold_candidates") or []):
        # Representative video windows are alternative answers to ONE real-world task.
        default = "alternatives" if slot.get("search_mode") == "representative" else f"candidate:{i}"
        groups[item.get("equivalence_group", default)].append(item)
    return groups


def candidate_key(candidate, registry=None):
    node = (registry or {}).get(candidate.get("node_id"), {})
    return (candidate.get("asset_id"), node.get("canonical_id") or candidate.get("node_id"),
            candidate.get("start_ms"), candidate.get("end_ms"))


def product_ids(item):
    result = set(item.get("product_ids") or [])
    if item.get("product_id"):
        result.add(item["product_id"])
    return result


def binding_check(candidate, registry=None, gold=None):
    errors = []
    provenance = candidate.get("provenance") or {}
    node_id, asset_id = candidate.get("node_id"), candidate.get("asset_id")
    node = (registry or {}).get(node_id)
    service = "video" if str(asset_id).startswith("video:") else "nonvideo"
    if node is not None and node.get("asset_id") != asset_id:
        errors.append("registry_asset_mismatch")
    if registry is not None and node is None:
        # Runtime Event/Evidence IDs may change, but must still resolve to a frozen asset.
        if not (service == "video" and asset_id in registry and str(node_id).startswith(str(asset_id) + "#")):
            errors.append("unregistered_source")
        elif not provenance.get("retrieval_chunk_id") and not provenance.get("source_uri"):
            errors.append("runtime_lineage_missing")
    if not provenance:
        errors.append("provenance_missing")
    if provenance.get("source_service") != (node or {}).get("source_service", service):
        errors.append("source_service_mismatch_or_missing")
    if provenance.get("asset_id") != asset_id:
        errors.append("provenance_asset_mismatch_or_missing")
    if provenance.get("source_node_id") != node_id:
        errors.append("provenance_node_mismatch_or_missing")
    for field in ("document_id", "page", "section"):
        expected = ((node or {}).get("provenance") or {}).get(field)
        actual = provenance.get(field)
        if expected is not None and str(actual).removeprefix("nv:") != str(expected).removeprefix("nv:"):
            errors.append(f"provenance_{field}_mismatch_or_missing")
    expected_products = product_ids(node or {})
    if not expected_products and registry and node:
        expected_products = product_ids(registry.get(asset_id, {}))
    if gold:
        expected_products = set(gold.get("required_product_ids") or []) or expected_products
    actual_products = product_ids(candidate) | product_ids(provenance)
    product_ok = None
    if expected_products:
        product_ok = expected_products.issubset(actual_products) and actual_products.issubset(expected_products)
        if not product_ok:
            errors.append("product_binding_mismatch_or_missing")
    return {"ok": not errors, "errors": errors, "product_binding": product_ok}


def key_point_score(points, answer):
    if not points:
        return None
    text = normalize_text(answer)
    return mean([float(bool(normalize_text(p)) and normalize_text(p) in text) for p in points])


def ranked_group_recall(candidates, groups, needed, registry=None):
    """Recall@10 over unique observable candidates and Gold equivalence groups."""
    found, seen = set(), set()
    for candidate in (candidates or [])[:10]:
        key = candidate_key(candidate, registry)
        if key in seen:
            continue
        seen.add(key)
        for name, alternatives in groups.items():
            if name not in found and any(candidate_match(candidate, gold)[0] for gold in alternatives):
                found.add(name)
                break
    return min(1., len(found) / needed)


def rejected_candidate(candidate):
    """V2.1 final lists may contain admitted candidates only."""
    return (candidate.get("admitted") is False
            or candidate.get("threshold_passed") is False
            or bool(candidate.get("rejection_reason_codes")))


def evaluate_slot(gold, predicted, registry=None, answer=""):
    present = predicted is not None
    predicted = predicted or {}
    candidates = predicted.get("candidates") or []
    top = candidates[:10]
    status_ok = present and predicted.get("status") == gold["expected_status"]
    forbidden = set(gold.get("must_not") or [])
    forbidden_gold = gold.get("must_not_candidates") or []
    violation = any(c.get("node_id") in forbidden or any(candidate_match(c, g)[0] for g in forbidden_gold)
                    for c in candidates)
    binding = [binding_check(c, registry) for c in candidates]
    binding_ok = all(b["ok"] for b in binding)
    admission_errors = ["rejected_candidate_in_final" for c in candidates if rejected_candidate(c)]
    raw_runs = predicted.get("retrieval_runs") or {}
    raw_candidates = []
    for raw in raw_runs.values():
        raw_candidates.extend(raw.get("candidates", []) if isinstance(raw, dict) else raw)
    result = {"passed": False, "status_ok": status_ok, "fill_rate": 0., "mrr": None,
              "ndcg_at_10": None, "must_not_ok": not violation,
              "binding_accuracy": mean([float(b["ok"]) for b in binding]),
              "product_binding_accuracy": mean([b["product_binding"] for b in binding]),
              "binding_errors": [{"node_id": c.get("node_id"), "errors": b["errors"]}
                                 for c, b in zip(candidates, binding) if b["errors"]],
              "video_hit": None, "event_hit": None, "evidence_hit": None,
              "temporal_iou": None, "matched_temporal_iou": None,
              "negative_rejection": None, "failure_reasons": [], "layer_errors": [],
              "channel_recall_at_10": {}, "rrf_recall_at_10": None, "fusion_gain": None,
              "raw_candidate_count": len(raw_candidates),
              "raw_rejected_candidate_count": sum(rejected_candidate(c) for c in raw_candidates),
              "admission_contract_errors": admission_errors,
              "channel_trace": predicted.get("retrieval_run_metadata") or {"origin": "unknown"}}
    if violation:
        result["failure_reasons"].append("must_not_violation")
    if gold["expected_status"] == "empty":
        success = status_ok and not candidates and not violation and not admission_errors
        result.update(passed=success, fill_rate=float(success), negative_rejection=float(success))
        if candidates:
            result["failure_reasons"].append("negative_false_positive")
        elif not status_ok:
            result["failure_reasons"].append("empty")
        return result
    points = key_point_score(gold.get("key_points"), predicted.get("answer", answer))
    result["key_point_recall"] = points
    groups = group_candidates(gold)
    if gold.get("gold_sql"):
        success = normalize_sql(predicted.get("sql")) == normalize_sql(gold["gold_sql"])
        if "expected_result" in gold:
            success = success and predicted.get("result") == gold["expected_result"]
        result.update(sql_exact=success, fill_rate=float(success))
    elif not groups:
        result["fill_rate"] = float(points == 1.0)
    else:
        matched, seen, gains, first_rank, matched_times, boundaries = set(), set(), [], None, [], []
        for rank, candidate in enumerate(top, 1):
            key = candidate_key(candidate, registry)
            possible = []
            if key not in seen:
                for group, alternatives in groups.items():
                    if group in matched:
                        continue
                    for alternative in alternatives:
                        ok, overlap = candidate_match(candidate, alternative)
                        if ok:
                            possible.append((alternative.get("relevance", 3), group, alternative, overlap))
            seen.add(key)
            if possible:
                relevance, group, alternative, overlap = max(possible, key=lambda x: x[0])
                matched.add(group)
                gains.append(relevance)
                first_rank = first_rank or rank
                if overlap is not None:
                    matched_times.append(overlap)
                    boundaries.append(temporal_match(candidate, alternative)[2])
            else:
                gains.append(0)
        needed = max(gold.get("required_count", 1), 1)
        result["fill_rate"] = min(1., len(matched) / needed)
        ideal = sorted((max(g.get("relevance", 3) for g in alts) for alts in groups.values()), reverse=True)[:10]
        dcg = lambda values: sum((2**g-1) / math.log2(i+2) for i, g in enumerate(values))
        result.update(mrr=1/first_rank if first_rank else 0., ndcg_at_10=safe_div(dcg(gains), dcg(ideal)),
                      matched_temporal_iou=mean(matched_times), segment_boundary_error_ms=mean(boundaries))
        all_gold = [g for alternatives in groups.values() for g in alternatives]
        is_video = gold.get("modality") == "video_segment"
        if is_video:
            same_video = [c for c in top if any(c.get("asset_id") == g.get("asset_id") for g in all_gold)]
            result["video_hit"] = float(bool(same_video))
            times = [temporal_match(c, g)[1] or 0. for c in same_video for g in all_gold
                     if c.get("asset_id") == g.get("asset_id") and ranges(g)]
            if any(ranges(g) for g in all_gold):
                result["temporal_iou"] = max(times, default=0.)
            for kind in ("event", "evidence"):
                annotated = [g for g in all_gold if g.get(f"accepted_{kind}_ids") or
                             kind == "evidence" and g.get("required_evidence_types")]
                if annotated:
                    result[f"{kind}_hit"] = float(any(layer_match(c, g, kind) is True for c in top for g in annotated))
                    if not result[f"{kind}_hit"]:
                        result["layer_errors"].append(f"{kind}_mismatch")
            if not top:
                result["failure_reasons"].append("empty")
            elif not same_video:
                result["failure_reasons"].append("wrong_video")
            elif result["fill_rate"] < 1 and result["temporal_iou"] is not None:
                if result["temporal_iou"] == 0:
                    result["failure_reasons"].append("same_video_iou0")
                elif not any(candidate_match(c, g)[0] for c in top for g in all_gold):
                    # Explicit ID/type mismatch with an acceptable time is a layer error, not partial IoU.
                    if not any(temporal_match(c, g)[0] for c in same_video for g in all_gold
                               if c.get("asset_id") == g.get("asset_id")):
                        result["failure_reasons"].append("partial_iou")
        for channel, raw in raw_runs.items():
            raw = raw.get("candidates", []) if isinstance(raw, dict) else raw
            result["channel_recall_at_10"][channel] = ranked_group_recall(raw, groups, needed, registry)
        metadata = result["channel_trace"]
        if metadata.get("origin") != "pre_fusion":
            result["mapped_channel_recall_diagnostic"] = result["channel_recall_at_10"]
            result["channel_recall_at_10"] = {}
        fusion_eligible = (metadata.get("origin") == "pre_fusion"
                           and metadata.get("complete") is True
                           and metadata.get("fusion_applied") is True
                           and not any((metadata.get("channel_errors") or {}).values()))
        if fusion_eligible and "fused_candidates" in predicted:
            result["rrf_recall_at_10"] = ranked_group_recall(
                predicted.get("fused_candidates") or [], groups, needed, registry)
        if (fusion_eligible and result["rrf_recall_at_10"] is not None
                and result["channel_recall_at_10"]):
            result["fusion_gain"] = result["rrf_recall_at_10"] - max(result["channel_recall_at_10"].values())
    result["passed"] = bool(status_ok and result["fill_rate"] == 1 and not violation and binding_ok
                            and not admission_errors and points in (None, 1.0))
    return result


def plan_matches(expected, actual):
    if any(expected.get(k) != actual.get(k) for k in PLAN_FIELDS):
        return False
    for k in ("required_services", "search_mode", "filters"):
        if k not in expected:
            continue
        a, b = expected[k], actual.get(k)
        if k == "required_services":
            a, b = sorted(a), sorted(b or [])
        if a != b:
            return False
    return True


def citation_checks(case, prediction):
    by_node, references = {}, set()
    gold_slots = {s["slot_id"]: s for s in case["required_slots"]}
    for slot in prediction.get("slots") or []:
        for c in slot.get("candidates") or []:
            by_node[c.get("node_id")] = c
            if gold_slots.get(slot.get("slot_id"), {}).get("cross_product_reference"):
                references.add(c.get("node_id"))
    citations = prediction.get("citations") or []
    checks = [c in by_node for c in citations]
    claims = prediction.get("answer_claims") or []
    errors, claim_checks = [], []
    if case.get("answer_key_points") and by_node and not citations:
        checks.append(False)
        errors.append("answer_citations_missing")
    if case.get("answer_key_points") and by_node and not claims:
        claim_checks.append(False)
        errors.append("answer_claim_attribution_missing")
    if case.get("answer_key_points") and by_node:
        for point in case["answer_key_points"]:
            if not any(normalize_text(point) in normalize_text(claim.get("text")) for claim in claims):
                claim_checks.append(False)
                errors.append("key_point_claim_missing")
    for claim in claims:
        ids = claim.get("citations") or []
        ok = bool(ids) and all(c in by_node and c in citations for c in ids)
        ok = ok and bool(normalize_text(claim.get("text"))) and normalize_text(claim.get("text")) in normalize_text(prediction.get("answer"))
        if claim.get("usage", "fact") == "fact":
            ok = ok and not bool(set(ids) & references)
            for cid in ids:
                candidate = by_node.get(cid, {})
                products = product_ids(candidate) | product_ids(candidate.get("provenance") or {})
                if claim.get("product_id"):
                    ok = ok and claim["product_id"] in products
                elif products:
                    ok = False
            for point in case.get("answer_key_points") or []:
                if normalize_text(point) not in normalize_text(claim.get("text")):
                    continue
                fact_sources = [g for s in case["required_slots"] if not s.get("cross_product_reference")
                                and point in (s.get("key_points") or []) for g in s.get("gold_candidates") or []]
                if fact_sources:
                    ok = ok and any(candidate_match(by_node[cid], g)[0] for cid in ids if cid in by_node for g in fact_sources)
        claim_checks.append(bool(ok))
        if not ok:
            errors.append("claim_source_or_product_mismatch")
    return mean(checks), mean(claim_checks), errors


def evaluate_case(case, prediction, registry=None):
    present = prediction is not None
    prediction = prediction or {}
    expected_route = case["expected_route"]
    predicted_route = prediction.get("route") or {}
    component = case.get("evaluation_mode") == "component"
    route = None if component else float(all(predicted_route.get(k) == expected_route[k] for k in ("scope", "task")))
    expected = case["required_slots"]
    planned = prediction.get("planned_slots") or []
    matched = sum(any(plan_matches(s, p) for p in planned) for s in expected)
    recall = (matched / len(expected) if expected else float(not planned)) if not component else None
    precision = (matched / len(planned) if planned else float(not expected)) if not component else None
    errors = []
    for name in ("planned_slots", "slots"):
        ids = [s.get("slot_id") for s in prediction.get(name) or []]
        if len(ids) != len(set(ids)):
            errors.append(f"duplicate_{name}")
    if any(s.get("slot_id") not in {e["slot_id"] for e in expected} for s in prediction.get("slots") or []):
        errors.append("unexpected_output_slot")
    calls = service_names(prediction.get("service_calls"))
    required = set(expected_route["required_services"])
    services = len(set(calls) & required) / len(required) if required else 1.
    unnecessary = safe_div(sum(c not in required for c in calls), len(calls))
    trace = prediction.get("trace") or {}
    physical_calls = trace.get("physical_retriever_calls", trace.get("retriever_calls", 0))
    bypass = float(not calls and physical_calls == 0) if not required else None
    slots_by_id = {s.get("slot_id"): s for s in prediction.get("slots") or []}
    slot_results = []
    for s in expected:
        result = evaluate_slot(s, slots_by_id.get(s["slot_id"]), registry, prediction.get("answer", ""))
        result.update(slot_id=s["slot_id"], expected_status=s["expected_status"])
        slot_results.append(result)
    completeness = mean([float(s["passed"]) for s in slot_results]) if slot_results else 1.
    key_recall = key_point_score(case.get("answer_key_points"), prediction.get("answer"))
    citations, claims, citation_errors = citation_checks(case, prediction)
    errors.extend(citation_errors)
    source_checks = [s["binding_accuracy"] for s in slot_results if s.get("binding_accuracy") is not None]
    source_checks.extend(v for v in (citations, claims) if v is not None)
    source_binding = float(all(v == 1. for v in source_checks)) if source_checks else None
    latency = trace.get("total_ms", prediction.get("latency_ms"))
    passed = bool(present and route in (None, 1.) and recall in (None, 1.) and precision in (None, 1.)
                  and services == 1 and unnecessary == 0 and completeness == 1 and bypass in (None, 1.)
                  and key_recall in (None, 1.) and citations in (None, 1.) and claims in (None, 1.) and not errors)
    return {"case_id": case["case_id"], "category": case["category"], "prediction_present": present,
            "passed": passed, "evaluation_mode": "component" if component else "end_to_end",
            "route_accuracy": route, "plan_slot_recall": recall, "plan_slot_precision": precision,
            "kb_bypass_accuracy": bypass, "required_service_recall": services, "unnecessary_tool_rate": unnecessary,
            "bundle_completeness": completeness, "slot_results": slot_results, "key_point_recall": key_recall,
            "citation_accuracy": citations, "claim_binding_accuracy": claims, "contract_errors": errors,
            "source_binding_accuracy": source_binding,
            "failure_reasons": sorted({c for s in slot_results for c in s["failure_reasons"]}),
            "latency_ms": latency, "timeout": float(latency > case.get("latency_budget_ms", math.inf)) if latency is not None else None,
            "cost_usd": trace.get("cost_usd"), "http_calls": trace.get("http_calls"),
            "physical_retriever_calls": trace.get("physical_retriever_calls"),
            "annotation_status": (case.get("annotation") or {}).get("status", "unknown")}


def aggregate(results):
    slots = [s for r in results for s in r["slot_results"]]
    sm = lambda key: mean([s.get(key) for s in slots])
    rm = lambda key: mean([r.get(key) for r in results])
    channels = defaultdict(list)
    trace_origins = Counter()
    for s in slots:
        for name, value in s.get("channel_recall_at_10", {}).items():
            channels[name].append(value)
        trace_origins[(s.get("channel_trace") or {}).get("origin", "unknown")] += 1
    latency = [r["latency_ms"] for r in results if r.get("latency_ms") is not None]
    failures = Counter(c for r in results for c in r.get("failure_reasons", []))
    summary = {"case_count": len(results), "prediction_coverage": rm("prediction_present"), "pass_rate": rm("passed"),
               "route_accuracy": rm("route_accuracy"), "plan_slot_recall": rm("plan_slot_recall"),
               "plan_slot_precision": rm("plan_slot_precision"), "kb_bypass_accuracy": rm("kb_bypass_accuracy"),
               "required_service_recall": rm("required_service_recall"), "unnecessary_tool_rate": rm("unnecessary_tool_rate"),
               "retrieval_slot_recall": sm("fill_rate"), "bundle_completeness": rm("bundle_completeness"),
               "source_binding_accuracy": rm("source_binding_accuracy"), "candidate_binding_accuracy": sm("binding_accuracy"),
               "product_binding_accuracy": sm("product_binding_accuracy"),
               "citation_accuracy": rm("citation_accuracy"), "claim_binding_accuracy": rm("claim_binding_accuracy"),
               "mrr": sm("mrr"), "ndcg_at_10": sm("ndcg_at_10"), "temporal_iou": sm("temporal_iou"),
               "matched_temporal_iou": sm("matched_temporal_iou"), "segment_boundary_error_ms": sm("segment_boundary_error_ms"),
               "video_hit": sm("video_hit"), "event_hit": sm("event_hit"), "evidence_hit": sm("evidence_hit"),
               "negative_rejection": sm("negative_rejection"), "empty_retrieval_accuracy": sm("negative_rejection"),
               "key_point_recall": rm("key_point_recall"), "must_not_accuracy": sm("must_not_ok"),
               "channel_recall_at_10": {k: mean(v) for k, v in sorted(channels.items())},
               "channel_case_counts": {k: len(v) for k, v in sorted(channels.items())},
               "channel_trace_origins": dict(trace_origins), "rrf_recall_at_10": sm("rrf_recall_at_10"),
               "fusion_gain": sm("fusion_gain"),
               "failure_counts": {k: failures[k] for k in FAILURE_CODES},
               "layer_annotated_slot_counts": {k: sum(s.get(k) is not None for s in slots) for k in
                                                ("video_hit", "event_hit", "evidence_hit", "temporal_iou", "negative_rejection")},
               "annotation_status_counts": dict(Counter(r["annotation_status"] for r in results)),
               "timeout_rate": rm("timeout"), "mean_cost_usd": rm("cost_usd"),
               "mean_http_calls": rm("http_calls"),
               "mean_physical_retriever_calls": rm("physical_retriever_calls"),
               "latency_ms": {"p50": percentile(latency, .5), "p95": percentile(latency, .95), "max": max(latency) if latency else None}}
    summary["conflict_detection_accuracy"] = mean([float(s["passed"]) for s in slots if s["expected_status"] == "conflict"])
    summary["partial_answer_accuracy"] = mean([r["bundle_completeness"] for r in results
                                               if len({s["expected_status"] for s in r["slot_results"]}) > 1])
    return summary
