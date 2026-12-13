# packages/review: post-game review maths

Pure functions that turn per-ply engine lines into a review: move classifications, accuracy per player, eval graph points, key moments and "retry this mistake" positions. The engine itself runs in `apps/analysis`; this package never calls it.

## Folder layout
```
src/
  types.ts           PlyAnalysis { fenBefore, played, best[], evalBefore, evalAfter (White POV), isBook }
  expected-points.ts cp/mate → expected points via packages/winprob baseline
  classify.ts        classifyMove(ply) → Brilliant | Great | Best | Excellent | Good | Book | Inaccuracy | Mistake | Miss | Blunder
  thresholds.ts      versioned threshold config (THRESHOLDS_VERSION)
  accuracy.ts        per-move accuracy + game accuracy (Lichess-style, see game-review skill)
  key-moments.ts     largest swings, deduplicated
  review.ts          buildReview(plies) → Review
fixtures/            games with recorded engine lines + expected review
```

## Rules
- Pure: input is data, output is data.
- Classification categories and their definitions come from `docs/features/06-game-review.md`. Thresholds live in `thresholds.ts` with a version number saved on each Review.
- Threshold changes follow the `tune-classification` skill: run against all fixtures, show the diff, bump the version, note it in the changelog. Never change silently.
- Accuracy formula: per-move `103.1668100711649·e^(−0.04354415386753951·Δwin%) − 3.166924740191411 + 1`, clamped [0, 100]; game accuracy = mean of volatility-weighted mean and harmonic mean (Lichess `AccuracyPercent.scala`). Tests to 2 decimals.
- Book detection happens before classification (opening dataset, CC0/open licence).

## Commands
```bash
pnpm --filter @chess/review test
```

## Skills and agents
`game-review`, `tune-classification` (here) · owner agent `engine-analysis-engineer` · spec `docs/features/06-game-review.md`.
