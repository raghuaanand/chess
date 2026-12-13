---
name: game-review
description: Use when building or tuning post-game review - per-move classifications (Brilliant, Great, Best, Excellent, Good, Book, Inaccuracy, Mistake, Miss, Blunder), accuracy percentages, the eval graph, key moments, best lines, "retry this mistake", or the review job in apps/analysis and packages/review.
---

# Game review

## Pipeline
1. Game ends → `apps/realtime` queues `review { gameId }`.
2. `apps/analysis` replays the moves and analyses **every position before and after each move** with Stockfish (MultiPV 3, fixed depth 18 by default: spec 06 and the `stockfish` skill). Result per ply: best move, PV lines, cp/mate, WDL.
3. `packages/review` (pure) turns that into: classification per move, accuracy per side, key moments, eval graph points.
4. Saved as `Review` (engine version + settings stored, so old reviews stay reproducible). Browser gets `review:ready`.

## Building blocks (all pure, in packages/review)
```ts
expectedPoints(winPercent: number): number               // win% / 100 for the side that moved (v1), or w + d/2 from winprob v2
classifyMove(ctx: MoveContext): Classification
moveAccuracy(winBefore: number, winAfter: number): number // Lichess formula
gameAccuracy(winPercents: number[], colour): number       // Lichess weighted+harmonic mean
keyMoments(plies: PlyAnalysis[]): KeyMoment[]
```

## References
- Classification rules and thresholds: `references/classification.md`
  - Brilliant in depth: `references/classifications/brilliant.md`
  - Great and Miss in depth: `references/classifications/great-and-miss.md`
- Accuracy formulas (verified from Lichess source): `references/accuracy.md`
- Key moments, graph, retry-mistake: `references/key-moments.md`

Folder-level procedure for tuning thresholds on fixture games: `packages/review/.claude/skills/tune-classification`.

## Don'ts
- Don't claim our classifications equal Chess.com's - their exact algorithm is not public. We match their categories and published thresholds where known, and tune the rest on fixtures.
- Don't reuse Chess.com's icons or wording; use our own icons and the `--class-*` colours from `docs/design/DESIGN.md`.
- `docs/features/06-game-review.md` is the source of truth for every rule and number below; if they differ, the spec wins - fix this skill.
