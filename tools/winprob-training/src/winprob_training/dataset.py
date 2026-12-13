"""Join positions with engine evals, build feature matrices, and split by game."""

from __future__ import annotations

import hashlib
from pathlib import Path

import numpy as np
import pandas as pd

from .features import FEATURE_NAMES, build_features, row_to_input
from .reanalyse import load_evals

DATA = Path(__file__).resolve().parents[2] / "data"
SPLITS = {"train": (0.0, 0.70), "calib": (0.70, 0.85), "test": (0.85, 1.0)}


def split_of(game_id: str) -> str:
    """Deterministic split by game id hash: all positions of one game land in the same split."""
    u = int.from_bytes(hashlib.sha256(("split:" + game_id).encode()).digest()[:8], "big") / 2**64
    for name, (lo, hi) in SPLITS.items():
        if lo <= u < hi:
            return name
    return "test"


def load_dataset() -> pd.DataFrame:
    pos = pd.read_parquet(DATA / "positions.parquet")
    ev = load_evals(DATA / "evals")
    df = pos.merge(ev, on=["game_id", "ply"], how="inner")
    df = df[df["sf_cp"].notna() | df["sf_mate"].notna()].reset_index(drop=True)
    df["split"] = df["game_id"].map(split_of)
    return df


def inputs_of(df: pd.DataFrame) -> list[dict]:
    return [row_to_input(r) for r in df.itertuples(index=False)]


def matrix(inputs: list[dict], names: list[str] = FEATURE_NAMES) -> np.ndarray:
    return np.array([build_features(i, names) for i in inputs], dtype=np.float64)
