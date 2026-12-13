# ADR-0004 · Win-probability model and its accuracy targets

**Status:** Accepted (2026-12-13)

## Context
The owner wants a live win-probability that is "absolutely accurate", based on the moves, the position and the time left. Exact prediction of human games is impossible; we need a measurable target and a model that uses position, ratings and clocks.

## Decision
- **Define accuracy** as: calibration error within ±3 points per 10 % bucket, ECE ≤ 0.02, and lower log-loss and Brier score than the engine-only baseline, in every time-control category, on a held-out month of games. These are CI checks.
- **v1:** engine cp → win% with the Lichess curve (verified constant −0.00368208, cp clamped ±1000) + engine WDL for draws + a simple time adjustment.
- **v2:** LightGBM multi-class (W/D/L) on Lichess open-database positions (CC0) with our own Stockfish re-evaluation, ratings, clocks, increment, material, phase and time-pressure features; calibrated; exported to JSON and run by `packages/winprob` in TypeScript on server and browser.
- Time is re-applied client-side every 500 ms using cached engine features, so the bar moves as clocks run without new engine calls.
- Visibility rules (spec 05) are enforced on the server.

## Consequences
- A Python training pipeline (`tools/winprob-training`) with a model card and frozen test set.
- A parity test between Python and TS inference.
- Lichess ratings differ from ours; we start with a mapping and retrain on our own games once we have ≥ 1M positions.

## Alternatives considered
- Engine-only curve forever (simple, not rating- or clock-aware).
- Neural network on board planes (more accurate maybe; heavier, slower, harder to run in browser).
- Logistic regression (kept as a baseline).
