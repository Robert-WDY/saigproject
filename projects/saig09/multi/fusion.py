from __future__ import annotations

from collections import defaultdict
from dataclasses import replace
import re
import time
from typing import Any, Iterable

from .contracts import Candidate, QueryRequest, Slot


HARD_FILTER_KEYS = (
    "tenant_id",
    "permission",
    "product_id",
    "product_ids",
    "modality",
    "asset_role",
    "language",
    "market",
)


def hard_filter(
    candidates: Iterable[Candidate], request: QueryRequest, slot: Slot
) -> list[Candidate]:
    filters = _effective_filters(request, slot)
    return [candidate for candidate in candidates if _matches(candidate, filters)]


def equal_weight_rrf(
    retrieval_runs: dict[str, list[Candidate]], *, k: int = 60
) -> list[Candidate]:
    """Fuse independent ranks with equal weights; no scores cross Slot boundaries."""

    scores: dict[str, float] = defaultdict(float)
    representatives: dict[str, Candidate] = {}
    ranks: dict[str, dict[str, int]] = defaultdict(dict)
    first_seen: dict[str, tuple[int, int]] = {}
    for channel_index, (channel, candidates) in enumerate(retrieval_runs.items()):
        seen_in_channel: set[str] = set()
        for rank, candidate in enumerate(candidates, start=1):
            key = candidate.retrieval_key
            if key in seen_in_channel:
                continue
            seen_in_channel.add(key)
            scores[key] += 1.0 / (k + rank)
            ranks[key][channel] = rank
            first_seen.setdefault(key, (rank, channel_index))
            representatives.setdefault(key, candidate)
    ordered = sorted(scores, key=lambda key: (-scores[key], first_seen[key], key))
    return [
        replace(representatives[key], score=scores[key], ranks=dict(ranks[key]))
        for key in ordered
    ]


def weighted_rrf(
    retrieval_runs: dict[str, list[Candidate]],
    *,
    k: int = 60,
    channel_weights: dict[str, float] | None = None,
) -> list[Candidate]:
    """Fuse ranks using explicit, versioned channel weights."""

    weights = channel_weights or {}
    scores: dict[str, float] = defaultdict(float)
    representatives: dict[str, Candidate] = {}
    ranks: dict[str, dict[str, int]] = defaultdict(dict)
    first_seen: dict[str, tuple[int, int]] = {}
    for channel_index, (channel, candidates) in enumerate(retrieval_runs.items()):
        weight = max(0.0, float(weights.get(channel, 1.0)))
        seen_in_channel: set[str] = set()
        for rank, candidate in enumerate(candidates, start=1):
            key = candidate.retrieval_key
            if key in seen_in_channel:
                continue
            seen_in_channel.add(key)
            scores[key] += weight / (k + rank)
            ranks[key][channel] = rank
            first_seen.setdefault(key, (rank, channel_index))
            representatives.setdefault(key, candidate)
    ordered = sorted(scores, key=lambda key: (-scores[key], first_seen[key], key))
    return [
        replace(representatives[key], score=scores[key], ranks=dict(ranks[key]))
        for key in ordered
    ]


def best_single_run(retrieval_runs: dict[str, list[Candidate]]) -> list[Candidate]:
    if not retrieval_runs:
        return []
    # Deterministic E0: choose the longest run, then channel name.
    channel = sorted(retrieval_runs, key=lambda name: (-len(retrieval_runs[name]), name))[0]
    return [replace(candidate, ranks={channel: rank}) for rank, candidate in enumerate(retrieval_runs[channel], 1)]


def dedupe_refill(
    candidates: Iterable[Candidate], *, required_count: int, final_top_k: int = 10
) -> list[Candidate]:
    """Canonical-dedupe, then keep scanning to refill the requested count."""

    target = max(final_top_k, required_count)
    selected: list[Candidate] = []
    seen: set[str] = set()
    for candidate in candidates:
        key = candidate.canonical_key
        if key in seen:
            continue
        seen.add(key)
        selected.append(candidate)
        if len(selected) >= target:
            break
    return selected


def temporal_nms(
    candidates: Iterable[Candidate], *, overlap_threshold: float = 0.5
) -> list[Candidate]:
    selected: list[Candidate] = []
    for candidate in candidates:
        if candidate.start_ms is None or candidate.end_ms is None:
            selected.append(candidate)
            continue
        suppressed = False
        for prior in selected:
            if prior.asset_id != candidate.asset_id:
                continue
            if prior.start_ms is None or prior.end_ms is None:
                continue
            if _temporal_iou(candidate, prior) >= overlap_threshold:
                suppressed = True
                break
        if not suppressed:
            selected.append(candidate)
    return selected


def fuse_slot(
    retrieval_runs: dict[str, list[Candidate]],
    *,
    request: QueryRequest,
    slot: Slot,
    mode: str = "rrf",
    rrf_k: int = 60,
    final_top_k: int = 10,
    temporal_nms_threshold: float = 0.5,
    restrict_to_allowed_channels: bool = True,
    admission_by_service: dict[str, set[str]] | None = None,
    timings: dict[str, float] | None = None,
    diagnostics: dict[str, Any] | None = None,
    channel_weights: dict[str, float] | None = None,
    feedback_boosts: dict[str, float] | None = None,
) -> list[Candidate]:
    fusion_started = time.perf_counter()
    filtered_runs = {
        channel: [
            candidate
            for candidate in hard_filter(candidates, request, slot)
            if candidate.node_id not in set(slot.must_not)
        ]
        for channel, candidates in retrieval_runs.items()
        if (
            not restrict_to_allowed_channels
            or channel in slot.allowed_channels
            or not slot.allowed_channels
        )
    }
    if mode == "best_single":
        fused = best_single_run(filtered_runs)
    elif mode == "weighted_rrf":
        fused = weighted_rrf(
            filtered_runs, k=rrf_k, channel_weights=channel_weights
        )
    else:
        fused = equal_weight_rrf(filtered_runs, k=rrf_k)
    if mode == "rrf_reranker":
        fused = metadata_rerank(fused, request.query)
    elif mode == "feedback_ranking":
        fused = apply_feedback_ranking(fused, feedback_boosts or {})
    before_admission = len(fused)
    if diagnostics is not None:
        diagnostics["fused_candidates"] = list(fused)
    if admission_by_service:
        fused = [
            candidate
            for candidate in fused
            if _admitted(candidate, admission_by_service)
        ]
    fusion_ms = (time.perf_counter() - fusion_started) * 1000.0
    dedup_started = time.perf_counter()
    if slot.modality == "video_segment":
        fused = temporal_nms(fused, overlap_threshold=temporal_nms_threshold)
    selected = dedupe_refill(
        fused, required_count=slot.required_count, final_top_k=final_top_k
    )
    if timings is not None:
        timings["fusion_ms"] = round(fusion_ms, 3)
        timings["admission_rejected_count"] = float(before_admission - len(fused))
        timings["dedup_refill_ms"] = round(
            (time.perf_counter() - dedup_started) * 1000.0, 3
        )
    return selected


def metadata_rerank(candidates: list[Candidate], query: str) -> list[Candidate]:
    """Bounded CPU reranker over observable provenance and registry metadata."""

    query_terms = _lexical_terms(query)
    rescored: list[tuple[float, int, Candidate]] = []
    for index, candidate in enumerate(candidates):
        provenance = candidate.provenance
        fields = [candidate.asset_role, candidate.modality]
        if provenance:
            fields.extend(
                str(value or "")
                for value in (
                    provenance.source_uri,
                    provenance.document_id,
                    provenance.section,
                    provenance.evidence_type,
                )
            )
            fields.extend(provenance.product_ids)
        fields.extend(str(value) for value in candidate.attributes.values())
        terms = _lexical_terms(" ".join(fields))
        overlap = len(query_terms & terms) / max(1, len(query_terms))
        score = float(candidate.score or 0.0) + 0.03 * overlap
        rescored.append((score, index, replace(candidate, score=score)))
    return [item[2] for item in sorted(rescored, key=lambda item: (-item[0], item[1]))]


def apply_feedback_ranking(
    candidates: list[Candidate], feedback_boosts: dict[str, float]
) -> list[Candidate]:
    """Apply signed, bounded boosts learned from explicit material feedback."""

    rescored: list[tuple[float, int, Candidate]] = []
    for index, candidate in enumerate(candidates):
        boost = feedback_boosts.get(candidate.node_id)
        if boost is None:
            boost = feedback_boosts.get(candidate.canonical_key, 0.0)
        bounded = max(-0.05, min(0.05, float(boost)))
        score = float(candidate.score or 0.0) + bounded
        rescored.append((score, index, replace(candidate, score=score)))
    return [item[2] for item in sorted(rescored, key=lambda item: (-item[0], item[1]))]


def _lexical_terms(text: str) -> set[str]:
    folded = text.casefold()
    words = set(re.findall(r"[a-z0-9_%+.-]{2,}", folded))
    chinese = "".join(re.findall(r"[\u4e00-\u9fff]", folded))
    words.update(chinese[index : index + 2] for index in range(max(0, len(chinese) - 1)))
    return words


def _admitted(
    candidate: Candidate, admission_by_service: dict[str, set[str]]
) -> bool:
    service = candidate.provenance.source_service if candidate.provenance else None
    if service not in admission_by_service:
        return True
    return candidate.node_id in admission_by_service[service]


def _effective_filters(request: QueryRequest, slot: Slot) -> dict[str, Any]:
    values = dict(request.filters)
    values.update(slot.filters)
    if request.tenant_id is not None:
        values.setdefault("tenant_id", request.tenant_id)
    if request.permission is not None:
        values.setdefault("permission", request.permission)
    if request.product_ids:
        values.setdefault("product_ids", request.product_ids)
    if request.language is not None:
        values.setdefault("language", request.language)
    if request.market is not None:
        values.setdefault("market", request.market)
    values.setdefault("modality", slot.modality)
    values.setdefault("asset_role", slot.asset_role)
    return {key: value for key, value in values.items() if key in HARD_FILTER_KEYS}


def _matches(candidate: Candidate, filters: dict[str, Any]) -> bool:
    provenance = candidate.provenance
    product_ids = set(provenance.product_ids if provenance else [])
    for key, expected in filters.items():
        if expected in (None, "", []):
            continue
        expected_values = set(expected if isinstance(expected, list) else [expected])
        if key in {"product_id", "product_ids"}:
            if product_ids and not (product_ids & expected_values):
                return False
            if not product_ids:
                return False
        elif key == "permission":
            if candidate.permissions and not (set(candidate.permissions) & expected_values):
                return False
            if not candidate.permissions:
                return False
        else:
            actual = getattr(candidate, key, None)
            if actual not in expected_values:
                return False
    return True


def _temporal_iou(left: Candidate, right: Candidate) -> float:
    assert left.start_ms is not None and left.end_ms is not None
    assert right.start_ms is not None and right.end_ms is not None
    intersection = max(
        0, min(left.end_ms, right.end_ms) - max(left.start_ms, right.start_ms)
    )
    union = max(left.end_ms, right.end_ms) - min(left.start_ms, right.start_ms)
    return intersection / union if union else 0.0
