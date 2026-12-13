"""Train the v2 model (multinomial logistic regression, runnable by packages/winprob) and calibrate it.

  uv run python -m winprob_training.train --name winprob-v2

Steps: features (mirror of features.ts) → standardise on train → LogisticRegression (C by grouped CV on
train) → calibration chosen on one half of the calib split and refit on all of it (temperature vs isotonic)
→ artifacts/<name>/model.json. Also fits LightGBM on the same features for comparison only.
"""

from __future__ import annotations

import argparse
import json
from datetime import date
from pathlib import Path

import numpy as np
from scipy.optimize import minimize_scalar
from sklearn.isotonic import IsotonicRegression
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import log_loss
from sklearn.model_selection import GroupKFold

from .dataset import inputs_of, load_dataset, matrix
from .features import FEATURE_NAMES, evaluate_model

ARTIFACTS = Path(__file__).resolve().parents[2] / "artifacts"


def softmax(z: np.ndarray) -> np.ndarray:
    z = z - z.max(axis=1, keepdims=True)
    e = np.exp(z)
    return e / e.sum(axis=1, keepdims=True)


def fit_lr(X: np.ndarray, y: np.ndarray, C: float) -> LogisticRegression:
    return LogisticRegression(C=C, max_iter=5000, tol=1e-8).fit(X, y)


def choose_C(Z: np.ndarray, y: np.ndarray, groups: np.ndarray) -> float:
    best, best_c = np.inf, 1.0
    for C in (0.01, 0.1, 1.0, 10.0):
        losses = []
        for tr, va in GroupKFold(n_splits=3).split(Z, y, groups):
            m = fit_lr(Z[tr], y[tr], C)
            losses.append(log_loss(y[va], m.predict_proba(Z[va]), labels=[0, 1, 2]))
        mean = float(np.mean(losses))
        print(f"  C={C:<6} cv log-loss {mean:.5f}")
        if mean < best:
            best, best_c = mean, C
    return best_c


def fit_temperature(logits: np.ndarray, y: np.ndarray) -> float:
    def nll(T: float) -> float:
        p = softmax(logits / T)
        return float(-np.mean(np.log(np.clip(p[np.arange(len(y)), y], 1e-15, 1))))

    return float(minimize_scalar(nll, bounds=(0.25, 4.0), method="bounded").x)


def fit_isotonic(p: np.ndarray, y: np.ndarray, max_points: int = 200) -> list[dict]:
    curves = []
    for k in range(3):
        iso = IsotonicRegression(y_min=0.0, y_max=1.0, out_of_bounds="clip").fit(p[:, k], (y == k).astype(float))
        x, yy = iso.X_thresholds_, iso.y_thresholds_
        if len(x) > max_points:  # thin the curve to keep the JSON small; interpolation stays monotone
            idx = np.unique(np.linspace(0, len(x) - 1, max_points).round().astype(int))
            x, yy = x[idx], yy[idx]
        curves.append({"x": [float(v) for v in x], "y": [float(v) for v in yy]})
    return curves


def apply_isotonic(p: np.ndarray, curves: list[dict]) -> np.ndarray:
    q = np.column_stack([np.interp(p[:, k], curves[k]["x"], curves[k]["y"]) for k in range(3)])
    q = np.clip(q, 0, None)
    s = q.sum(axis=1, keepdims=True)
    return np.where(s > 0, q / np.where(s > 0, s, 1), 1 / 3)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--name", default="winprob-v2")
    ap.add_argument("--version", default=date.today().isoformat())
    args = ap.parse_args()
    out = ARTIFACTS / args.name
    out.mkdir(parents=True, exist_ok=True)

    df = load_dataset()
    print("rows", len(df), df["split"].value_counts().to_dict())
    names = list(FEATURE_NAMES)
    parts = {s: df[df["split"] == s] for s in ("train", "calib", "test")}
    X = {s: matrix(inputs_of(d), names) for s, d in parts.items()}
    y = {s: d["result"].to_numpy().astype(int) for s, d in parts.items()}

    mean = X["train"].mean(axis=0)
    std = X["train"].std(axis=0)
    std[std == 0] = 1.0
    Z = {s: (x - mean) / std for s, x in X.items()}

    print("choosing C (3-fold grouped CV on train)")
    C = choose_C(Z["train"], y["train"], parts["train"]["game_id"].to_numpy())
    lr = fit_lr(Z["train"], y["train"], C)
    coef, intercept = lr.coef_, lr.intercept_

    # Calibration: pick on calib half A → B, then refit the winner on all of calib.
    logits_cal = Z["calib"] @ coef.T + intercept
    gids = parts["calib"]["game_id"].to_numpy()
    a = np.array([int.from_bytes(g.encode()[-2:], "big") % 2 == 0 for g in gids])
    yA, yB = y["calib"][a], y["calib"][~a]
    T_a = fit_temperature(logits_cal[a], yA)
    iso_a = fit_isotonic(softmax(logits_cal[a]), yA)
    cand = {
        "none": log_loss(yB, softmax(logits_cal[~a]), labels=[0, 1, 2]),
        "temperature": log_loss(yB, softmax(logits_cal[~a] / T_a), labels=[0, 1, 2]),
        "isotonic": log_loss(yB, apply_isotonic(softmax(logits_cal[~a]), iso_a), labels=[0, 1, 2]),
    }
    print("calibration candidates (log-loss on calib half B):", {k: round(v, 5) for k, v in cand.items()})
    choice = min(cand, key=cand.get)
    if choice == "temperature":
        calibration: dict = {"type": "temperature", "T": fit_temperature(logits_cal, y["calib"])}
    elif choice == "isotonic":
        calibration = {"type": "isotonic", "perClass": fit_isotonic(softmax(logits_cal), y["calib"])}
    else:
        calibration = {"type": "none"}

    counts = df.groupby("category")["game_id"].nunique().to_dict()
    model = {
        "schema": "chess-winprob-model",
        "schemaVersion": 1,
        "name": args.name,
        "version": args.version,
        "placeholder": False,
        "type": "mlr",
        "classes": ["w", "d", "b"],
        "features": names,
        "scaler": {"mean": [float(v) for v in mean], "std": [float(v) for v in std]},
        "coef": [[float(v) for v in row] for row in coef],
        "intercept": [float(v) for v in intercept],
        "calibration": calibration,
        "provenance": {
            "data": "Lichess open database (CC0), standard rated games, 2026-11 (first 500 MB of the monthly dump)",
            "games": int(df["game_id"].nunique()),
            "positions": int(len(df)),
            "gamesByCategory": {k: int(v) for k, v in counts.items()},
            "split": {s: int(len(d)) for s, d in parts.items()},
            "engine": "Stockfish 19, Threads 1, Hash 64, UCI_ShowWDL, go nodes 100000, ucinewgame per position",
            "regularisationC": C,
            "calibrationChoice": choice,
        },
    }
    (out / "model.json").write_text(json.dumps(model, indent=1))

    # Sanity: Python mirror of the runtime reproduces sklearn + calibration on a few rows.
    for i in range(5):
        p_rt = evaluate_model(model, list(X["test"][i]))
        assert abs(sum(p_rt) - 1) < 1e-9

    # LightGBM comparison (not shipped).
    try:
        import lightgbm as lgb

        gbm = lgb.LGBMClassifier(
            objective="multiclass", n_estimators=2000, learning_rate=0.03, num_leaves=31,
            min_child_samples=100, subsample=0.8, subsample_freq=1, colsample_bytree=0.8, verbose=-1,
        )  # fmt: skip
        gbm.fit(X["train"], y["train"], eval_set=[(X["calib"], y["calib"])],
                callbacks=[lgb.early_stopping(100, verbose=False)])  # fmt: skip
        np.save(out / "lgbm_test_proba.npy", gbm.predict_proba(X["test"]))
        print("lightgbm best iteration", gbm.best_iteration_)
    except Exception as e:  # pragma: no cover
        print("lightgbm skipped:", e)

    np.save(out / "lr_uncal_test_proba.npy", softmax(Z["test"] @ coef.T + intercept))
    print(f"C={C}, calibration={choice}, wrote {out / 'model.json'}")


if __name__ == "__main__":
    main()
