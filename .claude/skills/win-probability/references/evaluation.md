# Evaluating the model

## Metrics (on the held-out test month)
- **Log-loss** (multiclass) - main metric.
- **Brier score** (multiclass).
- **Expected calibration error (ECE)** on the combined score `w + d/2`, 10 equal-width bins.
- **Reliability diagram** per class and for the combined score; saved as PNG in the run folder.

## Slices (every metric, every slice)
- Category: bullet / blitz / rapid / daily
- Rating band: < 1000, 1000-1400, 1400-1800, 1800-2200, > 2200 (average of both)
- Time pressure: neither / one side / both under 10 s
- Phase: opening / middlegame / endgame
- Eval band: |cp| < 100, 100-300, > 300

## Acceptance (from PLAN.md, Phase 5)
- v2 beats v1 **and** a logistic-regression baseline on log-loss and Brier, overall and in every category slice.
- ECE ≤ 0.02 overall and in every category (spec 05, test 5 - a CI job in `tools/winprob-training`).
- Calibration: in every 10 % bucket of the combined score, observed within ±3 percentage points (buckets with < 2 000 positions are reported but not gated).
- No slice gets worse than v1 by more than 1 % relative log-loss.

## Reporting
Each training run writes `runs/<date>-<name>/report.md` with the metrics table, the slices, the plots and the data months used. Promote a model only by PR, with the report linked.
