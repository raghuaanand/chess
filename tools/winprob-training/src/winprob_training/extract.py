"""PGN dump → sampled position rows (no engine yet).

Usage:
  uv run python -m winprob_training.extract --input ../../data/lichess/2026-11.head500M.pgn.zst --stats
  uv run python -m winprob_training.extract --input ... --rate bullet=0.02 blitz=0.02 rapid=0.1 --per-game 4

A game is sampled when hash(game id) falls under its category's rate, so the selection is
reproducible and independent of file order. Positions are chosen per game with a seeded RNG.
"""

from __future__ import annotations

import argparse
import hashlib
import random
from collections import Counter
from pathlib import Path

import chess
import pandas as pd

from .pgn_stream import RawGame, category_of, iter_games, parse_movetext, parse_time_control

KEEP_TERMINATIONS = {"Normal", "Time forfeit"}
RESULT_CLASS = {"1-0": 0, "1/2-1/2": 1, "0-1": 2}  # classes: w, d, b (White POV)
DATA = Path(__file__).resolve().parents[2] / "data"


def game_id(g: RawGame) -> str:
    return g.headers.get("Site", "").rsplit("/", 1)[-1]


def eligible(g: RawGame) -> tuple[str, int, int] | None:
    """Header-only filter. Returns (category, base_ms, inc_ms) or None."""
    h = g.headers
    if h.get("Variant", "Standard") != "Standard" or "FEN" in h:
        return None
    if h.get("Result") not in RESULT_CLASS or h.get("Termination") not in KEEP_TERMINATIONS:
        return None
    if h.get("WhiteTitle") == "BOT" or h.get("BlackTitle") == "BOT":
        return None
    if "Rated" not in h.get("Event", ""):
        return None
    tc = parse_time_control(h.get("TimeControl", "-"))
    if tc is None:
        return None
    try:
        int(h["WhiteElo"]), int(h["BlackElo"])
    except (KeyError, ValueError):
        return None
    return category_of(*tc), tc[0], tc[1]


def hash_unit(s: str) -> float:
    return int.from_bytes(hashlib.blake2b(s.encode(), digest_size=8).digest(), "big") / 2**64


def sample_positions(g: RawGame, cat: str, base_ms: int, inc_ms: int, per_game: int, min_plies: int) -> list[dict]:
    pm = parse_movetext(g.movetext)
    n = len(pm.sans)
    if n < min_plies or any(c is None for c in pm.clocks_ms):
        return []
    gid = game_id(g)
    rng = random.Random(gid)
    # Positions BEFORE move k (k = 0..n-1): someone still has to move, so the result is not yet on the board.
    plies = sorted(rng.sample(range(n), min(per_game, n)))
    want = set(plies)
    board = chess.Board()
    rem = {"w": base_ms, "b": base_ms}
    rows: list[dict] = []
    for k in range(n):
        if k in want:
            rows.append(
                {
                    "game_id": gid,
                    "ply": k,
                    "fen": board.fen(),
                    "side_to_move": "w" if board.turn == chess.WHITE else "b",
                    "rating_white": int(g.headers["WhiteElo"]),
                    "rating_black": int(g.headers["BlackElo"]),
                    "base_ms": base_ms,
                    "inc_ms": inc_ms,
                    "rem_w_ms": rem["w"],
                    "rem_b_ms": rem["b"],
                    "category": cat,
                    "n_plies": n,
                    "result": RESULT_CLASS[g.headers["Result"]],
                    "termination": g.headers["Termination"],
                    "lichess_eval": pm.evals[k - 1] if k > 0 else None,
                }
            )
            if k == plies[-1]:
                break
        try:
            board.push_san(pm.sans[k])
        except ValueError:
            return []  # malformed movetext: skip the game
        rem["w" if k % 2 == 0 else "b"] = pm.clocks_ms[k]  # type: ignore[assignment]
    return rows


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--input", required=True)
    ap.add_argument("--stats", action="store_true", help="count eligible games per category and exit")
    ap.add_argument("--rate", nargs="*", default=["bullet=0.02", "blitz=0.02", "rapid=0.1"])
    ap.add_argument("--per-game", type=int, default=4)
    ap.add_argument("--min-plies", type=int, default=10)
    ap.add_argument("--out", default=str(DATA / "positions.parquet"))
    args = ap.parse_args()

    if args.stats:
        seen, ok = 0, Counter()
        for g in iter_games(args.input):
            seen += 1
            e = eligible(g)
            if e:
                ok[e[0]] += 1
        print(f"games {seen}, eligible {sum(ok.values())}: {dict(ok)}")
        return

    rates = {k: float(v) for k, v in (r.split("=") for r in args.rate)}
    rows: list[dict] = []
    games = Counter()
    for g in iter_games(args.input):
        e = eligible(g)
        if not e or hash_unit(game_id(g)) >= rates.get(e[0], 0.0):
            continue
        got = sample_positions(g, *e, args.per_game, args.min_plies)
        if got:
            games[e[0]] += 1
            rows.extend(got)
    df = pd.DataFrame(rows)
    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    df.to_parquet(args.out, index=False)
    print(f"wrote {len(df)} positions from {sum(games.values())} games {dict(games)} → {args.out}")


if __name__ == "__main__":
    main()
