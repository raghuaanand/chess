---
name: win-probability
description: Use when working on the live "who is winning" percentages - turning Stockfish eval/WDL into win/draw/loss probabilities, adjusting for ratings and clocks, training or calibrating the model, exporting it, running it in packages/winprob, or deciding who may see it during a game.
---

# Win probability

Output for every position: `{ w, d, b }` = probability that White wins, the game is drawn, Black wins (sum to 1), shown as whole percents and a bar.

## Two versions
| | v1 (ship first) | v2 (accurate) |
|---|---|---|
| Input | engine cp / mate | engine WDL + cp, both ratings, both clocks, increment, ply, material, phase, side to move |
| Method | Lichess logistic curve (verified constant) + simple clock nudge | model trained on millions of real positions with real outcomes |
| Draws | none (w vs b only) | explicit draw probability |
| Where | `packages/winprob/src/v1.ts` | trained in `tools/winprob-training`, exported JSON, run by `packages/winprob/src/v2.ts` |

## Honest accuracy statement
No system can be "absolutely accurate" - a game's result depends on future human mistakes. "Accurate" for us means **calibrated**: among positions shown as 70 %, White wins about 70 % (with draws counted as half in the combined score). We measure that, not opinions. See `references/evaluation.md` for targets.

## Live flow
1. `apps/realtime` queues `live-eval { gameId, ply, fen, clocks, ratings, tc }` after each move (and every ~5 s while a side thinks in time trouble, so the clock effect shows).
2. `apps/analysis` runs Stockfish briefly (`UCI_ShowWDL`), calls `winprob.predict(features)`.
3. Result → `eval:update` only to sockets allowed by `canSeeEval` (`references/visibility-rules.md`).
4. Stale results (ply already passed) are dropped.

## References
- v1 formula and source: `references/v1-lichess-curve.md`
- v2 features, model, export, runtime: `references/v2-model.md`
- Metrics, slices, acceptance targets: `references/evaluation.md`
- Who sees it when: `references/visibility-rules.md`

Folder-level procedure for training: `tools/winprob-training/.claude/skills/train-and-evaluate`.
