# Model card: winprob-placeholder (2026-12-13)

**Not a trained model.** Hand-written coefficients so the v2 code path (feature extraction, model loading,
calibration, guardrails) can run end to end before `tools/winprob-training` produces a real model.

- Type: multinomial logistic regression, features `cpClamped`, `wdlD`, `timeShareW`, `ratingDiff`.
- Properties: monotonic in eval, in White's share of the remaining time, and in rating difference.
- Metrics: none. It has not been evaluated and must not be presented as accurate.
- Replace with the first trained model, which must meet spec 05 / ADR-0004: beats v1 on hold-out log-loss
  and Brier in every category, ECE ≤ 0.02, calibration within ±3 points per 10 % bucket.
