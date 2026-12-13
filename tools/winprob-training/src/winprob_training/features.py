"""Mirror of packages/winprob/src/features.ts (extractFeatures). Keep 1:1 — the golden parity test checks it.

Also mirrors the model runtime (packages/winprob/src/model.ts evaluateModel) so export can write expected outputs.
"""

from __future__ import annotations

import math
from typing import Any

FEATURE_NAMES = [
    "wdlW", "wdlD", "wdlB", "cpClamped", "mateFlag", "mateDistance",
    "ratingWhite", "ratingBlack", "ratingDiff", "logTimeW", "logTimeB", "timeShareW",
    "incSec", "baseSec", "sideToMove", "ply", "phase", "materialDiff",
    "inTimeTroubleW", "inTimeTroubleB", "secPerMoveW", "secPerMoveB",
    "cpXPhase", "cpXTimeShare", "ratingDiffXTimeShare",
]  # fmt: skip

RATING_MIN, RATING_MAX = 400, 2800
PIECE_VALUE = {"p": 1, "n": 3, "b": 3, "r": 5, "q": 9, "k": 0}
START_NON_PAWN = 62
CP_CEILING = 1000


def clamp_cp(cp: float) -> float:
    return max(-CP_CEILING, min(CP_CEILING, cp))


def eval_to_cp(ev: dict[str, Any]) -> float:
    mate = ev.get("mate")
    if mate is not None:
        return CP_CEILING if mate > 0 else -CP_CEILING
    cp = ev.get("cp")
    return clamp_cp(cp if cp is not None else 0)


def from_engine_wdl(wdl: dict[str, float] | None) -> tuple[float, float, float] | None:
    if not wdl:
        return None
    total = wdl["w"] + wdl["d"] + wdl["l"]
    if not (total > 0) or wdl["w"] < 0 or wdl["d"] < 0 or wdl["l"] < 0:
        return None
    return wdl["w"] / total, wdl["d"] / total, wdl["l"] / total


def material_from_fen(fen: str) -> tuple[int, int, int]:
    placement = fen.strip().split()[0] if fen.strip() else ""
    white = black = non_pawn = 0
    for ch in placement:
        lower = ch.lower()
        v = PIECE_VALUE.get(lower)
        if v is None:
            continue
        if ch == lower:
            black += v
        else:
            white += v
        if lower not in ("p", "k"):
            non_pawn += v
    return white, black, non_pawn


def clamp_rating(r: float) -> float:
    return max(RATING_MIN, min(RATING_MAX, r))


def extract_features(inp: dict[str, Any]) -> dict[str, float]:
    """`inp` has the PredictionInput shape used by the TS code (camelCase keys)."""
    ev = inp["eval"]
    cp = eval_to_cp(ev)
    wdl = from_engine_wdl(ev.get("wdl"))
    p_white = (1 + (2 / (1 + math.exp(-0.00368208 * cp)) - 1)) / 2
    wdl_w = wdl[0] if wdl else p_white
    wdl_d = wdl[1] if wdl else 0
    wdl_b = wdl[2] if wdl else 1 - p_white
    mate = ev.get("mate") or 0
    rw = clamp_rating(inp["ratingWhite"])
    rb = clamp_rating(inp["ratingBlack"])
    inc = max(0, inp.get("incrementMs") or 0)
    base = max(0, inp.get("baseMs") or 0)
    t = inp.get("remainingMs")
    rem_w = max(0, t["w"]) if t else 0
    rem_b = max(0, t["b"]) if t else 0
    time_share_w = rem_w / (rem_w + rem_b) if rem_w + rem_b > 0 else 0.5
    move_number = inp["ply"] // 2 + 1
    expected_moves_left = max(10, 40 - move_number / 2)

    def trouble(rem: float) -> int:
        return (1 if rem < 10_000 + 2 * inc else 0) if t else 0

    white, black, non_pawn = material_from_fen(inp["fen"])
    phase = 1 - min(1, non_pawn / START_NON_PAWN)
    rating_diff = rw - rb
    return {
        "wdlW": wdl_w,
        "wdlD": wdl_d,
        "wdlB": wdl_b,
        "cpClamped": cp,
        "mateFlag": 1 if mate != 0 else 0,
        "mateDistance": mate,
        "ratingWhite": rw,
        "ratingBlack": rb,
        "ratingDiff": rating_diff,
        "logTimeW": math.log1p(rem_w / 1000),
        "logTimeB": math.log1p(rem_b / 1000),
        "timeShareW": time_share_w,
        "incSec": inc / 1000,
        "baseSec": base / 1000,
        "sideToMove": 1 if inp["sideToMove"] == "w" else 0,
        "ply": inp["ply"],
        "phase": phase,
        "materialDiff": white - black,
        "inTimeTroubleW": trouble(rem_w),
        "inTimeTroubleB": trouble(rem_b),
        "secPerMoveW": rem_w / 1000 / expected_moves_left,
        "secPerMoveB": rem_b / 1000 / expected_moves_left,
        "cpXPhase": cp * phase,
        "cpXTimeShare": cp * time_share_w,
        "ratingDiffXTimeShare": rating_diff * time_share_w,
    }


def build_features(inp: dict[str, Any], names: list[str] = FEATURE_NAMES) -> list[float]:
    rec = extract_features(inp)
    return [float(rec[n]) for n in names]


def row_to_input(r: Any) -> dict[str, Any]:
    """Dataset row (merged positions + evals) → PredictionInput dict (TS shape)."""
    ev: dict[str, Any] = {}
    if r.sf_mate is not None and not _isnan(r.sf_mate):
        ev["mate"] = int(r.sf_mate)
    else:
        ev["cp"] = int(r.sf_cp)
    if r.sf_wdl_w is not None and not _isnan(r.sf_wdl_w):
        ev["wdl"] = {"w": int(r.sf_wdl_w), "d": int(r.sf_wdl_d), "l": int(r.sf_wdl_l)}
    return {
        "eval": ev,
        "fen": r.fen,
        "ply": int(r.ply),
        "sideToMove": r.side_to_move,
        "ratingWhite": int(r.rating_white),
        "ratingBlack": int(r.rating_black),
        "remainingMs": {"w": int(r.rem_w_ms), "b": int(r.rem_b_ms)},
        "baseMs": int(r.base_ms),
        "incrementMs": int(r.inc_ms),
        "category": r.category,
    }


def _isnan(v: Any) -> bool:
    return isinstance(v, float) and math.isnan(v)


# ── model runtime mirror (packages/winprob/src/model.ts) ──


def _interpolate(curve: dict[str, list[float]], v: float) -> float:
    x, y = curve["x"], curve["y"]
    if v <= x[0]:
        return y[0]
    last = len(x) - 1
    if v >= x[last]:
        return y[last]
    lo, hi = 0, last
    while hi - lo > 1:
        mid = (lo + hi) >> 1
        if x[mid] <= v:
            lo = mid
        else:
            hi = mid
    if x[hi] == x[lo]:
        return y[lo]
    return y[lo] + (y[hi] - y[lo]) * (v - x[lo]) / (x[hi] - x[lo])


def evaluate_model(model: dict[str, Any], x: list[float]) -> tuple[float, float, float]:
    mean, std = model["scaler"]["mean"], model["scaler"]["std"]
    z = [(v - mean[i]) / std[i] for i, v in enumerate(x)]
    logits = []
    for k, row in enumerate(model["coef"]):
        acc = model["intercept"][k]
        for i, c in enumerate(row):
            acc += c * z[i]
        logits.append(acc)
    cal = model["calibration"]
    if cal["type"] == "temperature":
        logits = [l / cal["T"] for l in logits]
    mx = max(logits)
    ex = [math.exp(l - mx) for l in logits]
    s = sum(ex)
    p = [e / s for e in ex]
    if cal["type"] == "isotonic":
        p = [max(0.0, _interpolate(cal["perClass"][k], pk)) for k, pk in enumerate(p)]
        s = sum(p)
        p = [pk / s for pk in p] if s > 0 else [1 / 3, 1 / 3, 1 / 3]
    return p[0], p[1], p[2]
