# tools/winprob-training: train the win-probability model

Python pipeline that builds a dataset from real games, trains and calibrates a win/draw/loss model, evaluates it and exports JSON for `packages/winprob/models/`. It never runs in production.

## Stack
Python 3.12+ managed with `uv` · polars (or pandas) · python-chess (GPL-3, fine here: offline tool, never shipped) · LightGBM · scikit-learn (calibration, metrics) · matplotlib for calibration plots · pytest.

## Data
- Source: monthly PGN dumps from https://database.lichess.org (CC0). Use games with `%clk` comments.
- Engine features (cp, WDL) come from **our own Stockfish re-analysis at a fixed depth** (same engine and settings as the live-eval job), not the dump's `%eval`, so training matches production (spec 05). The dump's `%eval` is only used for sanity checks.
- Never commit data or large artifacts. Everything goes under `data/` and `artifacts/` (git-ignored).
- Record which months and how many games/positions every model used.

## Folder layout
```
pyproject.toml / uv.lock
src/winprob_training/
  download.py        fetch + verify monthly files
  extract.py         PGN → position rows (clocks, ratings, increment, ply, material, phase, result)
  reanalyse.py       Stockfish at fixed depth over sampled positions → cp, WDL (resumable, cached)
  features.py        feature builder (mirrors packages/winprob/src/features.ts exactly)
  split.py           split by game; time-based hold-out month
  train.py           LightGBM multiclass (W/D/L) + baseline logistic
  calibrate.py       isotonic / temperature scaling on a calibration split
  evaluate.py        log-loss, Brier, ECE, calibration table, slices
  export.py          model → JSON + golden rows for the TS parity test
tests/
data/  artifacts/    (git-ignored)
```

## Rules
- Split by **game**, never by position (positions from one game leak into each other).
- Features must match `packages/winprob` 1:1; `export.py` writes `packages/winprob/test/golden/*.json` (10,000 rows) and the TS test must pass within 1e-6.
- Compare every model to v1 (Lichess curve) and to the current shipped model on the same hold-out data.
- Report slices: rating bands, bullet/blitz/rapid, low clock (< 10 s), endgames, big rating gaps.
- Ship only with a model card (`packages/winprob/models/<name>.md`).

## Commands
```bash
uv sync
uv run python -m winprob_training.download --months 2026-08 2026-09
uv run python -m winprob_training.extract --months 2026-08 2026-09
uv run python -m winprob_training.train --config configs/v2.yaml
uv run python -m winprob_training.evaluate --model artifacts/v2
uv run python -m winprob_training.export --model artifacts/v2 --name v2
uv run pytest
```

## Gotchas
- Lichess `%eval` values (sanity checks only) are from White's POV; mates appear as `#N`.
- Clock comments are `[%clk h:mm:ss]` after the move: the mover's time *after* the move (increment included).
- Bots and abandoned games skew results; filter out bot accounts and games with fewer than ~10 plies.
- Lichess ratings are Glicko-2 on a different scale from ours; use rating *difference* features and re-check calibration on our own games once we have them.

## Skills and agents
`train-and-evaluate` (in `tools/winprob-training/.claude/skills/`), `win-probability` · owner agent `winprob-scientist`.
