# packages/winprob: win-probability runtime

Turns an engine evaluation plus game context (ratings, clocks, increment, position features) into P(white win), P(draw), P(black win). Pure TypeScript; runs on the server and, for practice and review, in the browser. The model is trained in `tools/winprob-training` and shipped as JSON in `models/`.

## Folder layout
```
src/
  baseline.ts       v1: Lichess curve + engine WDL
  features.ts       buildFeatures(input) → number[] in the exact order the model expects
  model.ts          load JSON model (trees or logistic) and evaluate; calibration step
  predict.ts        predict(input, model?) → { w, d, b } summing to 1
  display.ts        toDisplayPercents → whole numbers that sum to 100, capped 1–99 unless forced mate
  index.ts
models/
  <name>-<YYYY-MM-DD>.json   model + feature list + version
  <name>-<YYYY-MM-DD>.md     model card
test/golden/                 10,000 rows of Python predictions for parity tests (spec 05)
```

## Baseline (v1)
`win% = 50 + 50 · (2 / (1 + exp(−0.00368208 · cp)) − 1)`, cp from White's POV capped at ±1000; mate maps to ±1000. Source: lichess-org/scalachess `WinPercent.fromCentiPawns`. Draw share comes from engine WDL when present.

## Rules
- Pure: no I/O, no clock reads (`nowMs`/remaining times passed in).
- `buildFeatures` must match the Python feature code exactly; the golden test fails on any drift (tolerance 1e-6).
- Model JSON budget: ≤ 2 MB (it may be sent to browsers for practice/review).
- Never compute or send predictions to a player of a rated game in progress; callers enforce visibility, and this package does not know about users.
- New models ship only with a model card showing they beat v1 and the current model on hold-out log-loss and Brier, with ECE ≤ 0.02 and calibration within ±3 points per 10 % bucket (spec 05, ADR-0004).

## Commands
```bash
pnpm --filter @chess/winprob test        # unit + golden parity
```

## Skills and agents
`win-probability`, `stockfish` · owner agent `winprob-scientist` · spec `docs/features/05-win-probability.md`.
