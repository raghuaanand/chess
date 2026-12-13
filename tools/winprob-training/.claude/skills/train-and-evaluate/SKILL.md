---
name: train-and-evaluate
description: Train, calibrate, evaluate and ship a new version of the win-probability model in tools/winprob-training, covering data months, game-level splits, metrics vs the v1 baseline, slice checks, JSON export, the TS golden parity test and the model card. Use for any model change, retrain or feature change.
---

# Train and evaluate a win-probability model

## 0. State the goal
One sentence: what changes (data months, a feature, the algorithm) and which metric or slice it should improve.

## 1. Data
```bash
uv sync
uv run python -m winprob_training.download --months <YYYY-MM> ...
uv run python -m winprob_training.extract --months <YYYY-MM> ... --min-plies 10 --exclude-bots
```
Keep only games with `%clk`. Then re-analyse sampled positions with our Stockfish at the fixed depth used in production:
```bash
uv run python -m winprob_training.reanalyse --depth <D> --workers <N>
``` Record: games, positions, months, rating range, time-control mix.

## 2. Split (by game, never by position)
- train / calibration / test by game id hash.
- Plus a **time hold-out**: the newest month is test-only.

## 3. Train
```bash
uv run python -m winprob_training.train --config configs/<name>.yaml
uv run python -m winprob_training.calibrate --model artifacts/<name>
```
Multiclass W/D/L. Keep the model small enough for the 2 MB JSON budget (limit trees/leaves).

## 4. Evaluate
```bash
uv run python -m winprob_training.evaluate --model artifacts/<name> --compare v1 current
```
Report on test and time hold-out:
- log-loss, Brier (multiclass), ECE
- calibration table, 10 buckets of P(mover wins): predicted vs actual, count
- slices: rating bands (<1000, 1000–1500, 1500–2000, >2000), bullet/blitz/rapid, low clock (mover < 10 s), endgames (≤ 6 pieces besides kings), large rating gap (> 300)

**Ship rule** (spec 05 / ADR-0004): better than v1 *and* the current model on log-loss and Brier; ECE ≤ 0.02 overall and in every category; calibration within ±3 points in every 10 % bucket with ≥ 1,000 rows; no slice worse than the current model by more than 2 %.

## 5. Export and parity
```bash
uv run python -m winprob_training.export --model artifacts/<name> --name <name>-<YYYY-MM-DD>
pnpm --filter @chess/winprob test     # golden parity: TS vs Python within 1e-6 on 10,000 rows
```
Export writes `packages/winprob/models/<name>-<date>.json` and `packages/winprob/test/golden/<name>.json`.

## 6. Model card
Write `packages/winprob/models/<name>-<date>.md` from `references/model-card-template.md`. Then hand to `code-reviewer`.

## Never
- Commit raw data or artifacts other than the final JSON + card + golden file.
- Tune on the test set or the time hold-out.
- Ship a model that only wins overall but is clearly worse on low-clock positions (that's what players notice live).
