# v2 - trained model

## Training data
- **Lichess open database** (database.lichess.org, CC0): monthly PGN files. Games since April 2017 carry `[%clk]` for every move; a few percent of games also carry `[%eval]` from Lichess's server analysis.
- **Our own games** once we have enough (they have exact ms clocks).
- Re-evaluate sampled positions with **our** Stockfish version and settings (WDL on) so training features match production. Don't mix engine versions within one model.
- Sample a few positions per game (e.g. 4-8 random plies), not every ply, to avoid near-duplicate rows. Split train / validation / test **by game**, and keep a later month as the final test set.

## Target
Final result from the position's point of view: White win / draw / Black win (3 classes).

## Features (all computed by `packages/winprob/src/features.ts`, shared by training export and production)
| Feature | Notes |
|---|---|
| `wdlW, wdlD, wdlB` | Stockfish WDL per mille, White POV |
| `cpClamped` | White POV, clamp ±1000; mate → ±1000 |
| `ratingWhite, ratingBlack, ratingDiff` | pre-game ratings; diff matters most |
| `logTimeW, logTimeB` | `log1p(remainingSec)` |
| `timeShareW` | `remW / (remW + remB)` |
| `incSec`, `baseSec` | time control |
| `sideToMove` | 1 for White |
| `ply`, `phase` | phase from non-pawn material (0 opening … 1 endgame) |
| `materialDiff` | in pawns, White POV |
| `inTimeTrouble` | each side: remaining < 10 s + 2·inc |

## Models (in order; spec 05 makes gradient-boosted trees the target and logistic regression a baseline it must beat)
1. **Multinomial logistic regression** with the features above + a few interactions (`cp × phase`, `cp × timeShareW`, `ratingDiff × timeShareW`). Small, explainable, easy to export.
2. **Gradient-boosted trees** (LightGBM, multiclass) if it beats (1) on the held-out month by a meaningful margin in log-loss.
3. Always follow with **calibration**: temperature scaling or isotonic per class on the validation set; check per-slice calibration (see `evaluation.md`).

## Export and runtime
- Export to `packages/winprob/models/winprob-v2.<yyyymmdd>.json`:
  - logistic: `{ type: 'mlr', features: [...], scaler: {mean, std}, coef: [[...],[...],[...]], intercept: [...], calibration: {...} }`
  - trees: LightGBM `dump_model()` JSON, evaluated by a small TS tree walker (no native deps).
- `packages/winprob` loads the JSON, computes features, returns `{ w, d, b, modelVersion }`. Same file runs in the analysis worker and (for practice/review) in the browser.
- A **parity test** runs the same 1 000 feature rows through Python and TS; max abs difference < 1e-6.

## Guardrails (spec 05 edge cases)
- Ratings outside the training range (< 400 or > 2800) are clamped.
- Daily games: time features off; use a separate small model or v1.
- Size ≤ 2 MB gzip, inference ≤ 1 ms.
- Mate found → force the mating side ≥ 0.99 unless that side's clock is nearly out (time can still lose a mate).
- Clock at 0 for a side → that side's win probability 0 (or draw if the other side cannot mate).
- Monotonic sanity checks in tests: more eval for White → higher `w`; more time for White (all else equal) → `w` not lower.
