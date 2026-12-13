"""Evaluate v1 (baseline) and v2 on the TEST split using the real TypeScript runtime.

  uv run python -m winprob_training.evaluate --name winprob-v2

v1 and v2 predictions come from packages/winprob `predict()` (dist build) via scripts/ts_predict.mjs,
so the numbers describe exactly what ships. LightGBM / uncalibrated LR come from train.py's .npy files.
"""

from __future__ import annotations

import argparse
import json
import subprocess
from pathlib import Path

import chess
import numpy as np
import pandas as pd

from .dataset import inputs_of, load_dataset

ROOT = Path(__file__).resolve().parents[2]
ARTIFACTS = ROOT / "artifacts"


def metrics(p: np.ndarray, y: np.ndarray) -> dict[str, float]:
    p = np.clip(p, 1e-15, 1)
    p = p / p.sum(axis=1, keepdims=True)
    onehot = np.eye(3)[y]
    ll = float(-np.mean(np.log(p[np.arange(len(y)), y])))
    brier = float(np.mean(np.sum((p - onehot) ** 2, axis=1)))
    ece = {c: ece_1d(p[:, k], onehot[:, k]) for k, c in enumerate("wdb")}
    return {"n": int(len(y)), "logloss": ll, "brier": brier, "ece_w": ece["w"], "ece_d": ece["d"], "ece_b": ece["b"]}


def ece_1d(conf: np.ndarray, hit: np.ndarray, bins: int = 10) -> float:
    idx = np.minimum((conf * bins).astype(int), bins - 1)
    total = 0.0
    for b in range(bins):
        m = idx == b
        if m.any():
            total += m.mean() * abs(hit[m].mean() - conf[m].mean())
    return float(total)


def reliability(conf: np.ndarray, hit: np.ndarray, bins: int = 10) -> list[dict]:
    idx = np.minimum((conf * bins).astype(int), bins - 1)
    rows = []
    for b in range(bins):
        m = idx == b
        n = int(m.sum())
        rows.append(
            {
                "bucket": f"{b * 10}-{(b + 1) * 10}%",
                "n": n,
                "predicted": float(conf[m].mean() * 100) if n else None,
                "actual": float(hit[m].mean() * 100) if n else None,
            }
        )
    return rows


def endgame(fen: str) -> bool:
    board = chess.Board(fen)
    return len(board.piece_map()) - 2 <= 6


def ts_predict(inputs: list[dict], model_path: Path, work: Path) -> dict[str, np.ndarray]:
    src = work / "test_inputs.jsonl"
    dst = work / "test_ts_out.jsonl"
    src.write_text("\n".join(json.dumps(i) for i in inputs) + "\n")
    subprocess.run(["node", str(ROOT / "scripts" / "ts_predict.mjs"), str(src), str(dst), str(model_path)], check=True)
    rows = [json.loads(l) for l in dst.read_text().splitlines() if l]
    return {k: np.array([[r[k]["w"], r[k]["d"], r[k]["b"]] for r in rows]) for k in ("v1", "v2", "raw")}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--name", default="winprob-v2")
    args = ap.parse_args()
    work = ARTIFACTS / args.name
    df = load_dataset()
    test = df[df["split"] == "test"].reset_index(drop=True)
    y = test["result"].to_numpy().astype(int)
    preds = ts_predict(inputs_of(test), work / "model.json", work)
    for extra, fname in (("lr_uncalibrated", "lr_uncal_test_proba.npy"), ("lightgbm", "lgbm_test_proba.npy")):
        if (work / fname).exists():
            preds[extra] = np.load(work / fname)
    preds.pop("raw")

    report: dict = {"overall": {k: metrics(p, y) for k, p in preds.items()}}

    # Slices
    mover_rem = np.where(test["side_to_move"] == "w", test["rem_w_ms"], test["rem_b_ms"])
    avg_rating = (test["rating_white"] + test["rating_black"]) / 2
    gap = (test["rating_white"] - test["rating_black"]).abs()
    eg = test["fen"].map(endgame).to_numpy()
    slices = {
        **{f"category={c}": (test["category"] == c).to_numpy() for c in ("bullet", "blitz", "rapid")},
        "rating<1000": (avg_rating < 1000).to_numpy(),
        "rating 1000-1500": ((avg_rating >= 1000) & (avg_rating < 1500)).to_numpy(),
        "rating 1500-2000": ((avg_rating >= 1500) & (avg_rating < 2000)).to_numpy(),
        "rating>=2000": (avg_rating >= 2000).to_numpy(),
        "mover clock <10s": mover_rem < 10_000,
        "rating gap >300": (gap > 300).to_numpy(),
        "endgame (<=6 pieces)": eg,
    }
    report["slices"] = {
        name: {k: metrics(p[m], y[m]) for k, p in preds.items() if k in ("v1", "v2", "lightgbm")}
        for name, m in slices.items()
        if m.sum() >= 50
    }

    # Calibration tables for v1 and v2: P(White wins), P(draw), and P(side to move wins).
    onehot = np.eye(3)[y]
    stm_w = (test["side_to_move"] == "w").to_numpy()
    report["reliability"] = {}
    for k in ("v1", "v2"):
        p = preds[k]
        mover_p = np.where(stm_w, p[:, 0], p[:, 2])
        mover_hit = np.where(stm_w, onehot[:, 0], onehot[:, 2])
        report["reliability"][k] = {
            "white_wins": reliability(p[:, 0], onehot[:, 0]),
            "draw": reliability(p[:, 1], onehot[:, 1]),
            "mover_wins": reliability(mover_p, mover_hit),
        }
        dev = [
            abs(r["predicted"] - r["actual"])
            for tbl in report["reliability"][k].values()
            for r in tbl
            if r["n"] >= 1000
        ]
        report["reliability"][k]["max_dev_points_buckets_ge_1000"] = max(dev) if dev else None
        dev200 = [
            abs(r["predicted"] - r["actual"])
            for tbl in ("white_wins", "draw", "mover_wins")
            for r in report["reliability"][k][tbl]
            if r["n"] >= 200
        ]
        report["reliability"][k]["max_dev_points_buckets_ge_200"] = max(dev200) if dev200 else None

    (work / "report.json").write_text(json.dumps(report, indent=1))
    pd.set_option("display.width", 200)
    print(pd.DataFrame(report["overall"]).T.round(4).to_string())
    print()
    for name, s in report["slices"].items():
        row = {k: f"{v['logloss']:.4f}/{v['brier']:.4f}" for k, v in s.items()}
        print(f"{name:22} n={s['v1']['n']:6}  " + "  ".join(f"{k}={v}" for k, v in row.items()))
    for k in ("v1", "v2"):
        r = report["reliability"][k]
        print(k, "max |pred-actual| (buckets n>=1000):", r["max_dev_points_buckets_ge_1000"],
              "(n>=200):", r["max_dev_points_buckets_ge_200"])  # fmt: skip


if __name__ == "__main__":
    main()
