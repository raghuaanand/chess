"""Evaluate sampled positions with OUR Stockfish (same binary as apps/analysis), deterministically.

Settings mirror the live-eval job (movetime 150 ms ≈ 100k nodes on the dev box, measured 2026-12-13)
but use a node limit so results are reproducible: Threads 1, Hash 64, UCI_ShowWDL, `go nodes N`,
hash cleared (ucinewgame) before every position.

Resumable: results are written in chunks to data/evals/part-*.parquet; finished (game_id, ply) pairs
are skipped on restart.

  uv run python -m winprob_training.reanalyse --nodes 100000 --workers 3
"""

from __future__ import annotations

import argparse
import multiprocessing as mp
import time
from pathlib import Path

import chess
import chess.engine
import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data"
STOCKFISH = ROOT.parents[1] / "bin" / "stockfish"

_engine: chess.engine.SimpleEngine | None = None
_nodes = 100_000


def _init(path: str, nodes: int) -> None:
    global _engine, _nodes
    _engine = chess.engine.SimpleEngine.popen_uci(path)
    _engine.configure({"Threads": 1, "Hash": 64, "UCI_ShowWDL": True})
    _nodes = nodes


def _evaluate(row: tuple[str, int, str]) -> dict:
    gid, ply, fen = row
    assert _engine is not None
    board = chess.Board(fen)
    # A fresh `game` key makes python-chess send ucinewgame: no hash carried between positions.
    info = _engine.analyse(board, chess.engine.Limit(nodes=_nodes), game=(gid, ply))
    score = info["score"].white()
    wdl = info.get("wdl")
    w = wdl.white() if wdl is not None else None
    return {
        "game_id": gid,
        "ply": ply,
        "sf_cp": None if score.is_mate() else score.score(),
        "sf_mate": score.mate() if score.is_mate() else None,
        "sf_wdl_w": w.wins if w else None,
        "sf_wdl_d": w.draws if w else None,
        "sf_wdl_l": w.losses if w else None,
        "sf_depth": info.get("depth"),
        "sf_nodes": info.get("nodes"),
    }


def done_keys(out_dir: Path) -> set[tuple[str, int]]:
    keys: set[tuple[str, int]] = set()
    for p in sorted(out_dir.glob("part-*.parquet")):
        d = pd.read_parquet(p, columns=["game_id", "ply"])
        keys.update(zip(d["game_id"], d["ply"].astype(int)))
    return keys


def load_evals(out_dir: Path = DATA / "evals") -> pd.DataFrame:
    parts = sorted(out_dir.glob("part-*.parquet"))
    return pd.concat([pd.read_parquet(p) for p in parts], ignore_index=True) if parts else pd.DataFrame()


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--positions", default=str(DATA / "positions.parquet"))
    ap.add_argument("--out", default=str(DATA / "evals"))
    ap.add_argument("--nodes", type=int, default=100_000)
    ap.add_argument("--workers", type=int, default=3)
    ap.add_argument("--chunk", type=int, default=2000)
    ap.add_argument("--engine", default=str(STOCKFISH))
    args = ap.parse_args()

    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    pos = pd.read_parquet(args.positions, columns=["game_id", "ply", "fen"])
    done = done_keys(out)
    todo = [(g, int(p), f) for g, p, f in pos.itertuples(index=False) if (g, int(p)) not in done]
    print(f"{len(done)} done, {len(todo)} to go", flush=True)
    start = time.time()
    part = len(list(out.glob("part-*.parquet")))
    with mp.Pool(args.workers, initializer=_init, initargs=(args.engine, args.nodes)) as pool:
        for i in range(0, len(todo), args.chunk):
            batch = todo[i : i + args.chunk]
            rows = pool.map(_evaluate, batch, chunksize=16)
            pd.DataFrame(rows).to_parquet(out / f"part-{part:05d}.parquet", index=False)
            part += 1
            n = i + len(batch)
            rate = n / (time.time() - start)
            print(f"{n}/{len(todo)}  {rate:.1f} pos/s  eta {(len(todo) - n) / rate / 60:.1f} min", flush=True)


if __name__ == "__main__":
    main()
