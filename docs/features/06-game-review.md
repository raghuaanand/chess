# 06 · Game review

## Goal
After any finished game, the player can open a review that tells them how well each side played, which moves were good or bad and why, and lets them practise the moments they got wrong. It is ready within ~20 s of the game ending.

## User stories
- From the end-of-game modal I click **Review** and see an accuracy % for both players, an eval graph and a move list where each move has a coloured classification icon.
- I step through moves; for each I see the classification, the engine's best move with an arrow, and the best line.
- I jump to **Key moments** (biggest swings) with one click.
- On a mistake I press **Retry** and try to find a better move; I'm told if I found the best (or a good) move.
- I can open the review of any of my past games from my game history, and of any public game.

## How the analysis runs
1. On `game:end`, the realtime server queues a `review` job `{ gameId }` (practice games too).
2. The analysis worker analyses every position with Stockfish: fixed depth (default 18; configurable per load), **MultiPV 3**, `UCI_ShowWDL true`. Positions already analysed (same FEN, same settings) come from the cache.
3. The worker passes the per-position results to `packages/review` (pure), which computes classifications, accuracy and key moments.
4. Saved as `Review` with `engineVersion`, `depth`, `perMove` JSON. The client is told with `review:ready { gameId }`.
5. Progress events `review:progress { gameId, done, total }` drive a progress bar.

## Win percent and expected points
- All maths uses **win%** from White's or the mover's point of view, using the Lichess curve (verified source: `scalachess core/src/main/scala/eval.scala`):
  `win% = 50 + 50 × (2 / (1 + exp(−0.00368208 × cp)) − 1)`, cp clamped to ±1000, mate = ±1000.
- **Expected points** (EP) for the mover = win% / 100 (0 … 1).
- **EP loss** of a move = EP(best move position) − EP(played move position), from the mover's point of view, never below 0.

## Classifications

All thresholds are config in `packages/review/src/thresholds.ts`. The EP-loss bands are the published Chess.com bands as far as we know (verify).

| Class | Rule (checked in this order) | Colour token |
|---|---|---|
| **Book** | Position + move is in our opening book (open ECO dataset), within the first 20 plies | `--class-book` |
| **Brilliant** | A *good sacrifice*: EP loss ≤ 0.02, the move gives up material (≥ 2 points by static exchange) that the opponent can take, the position after is still ≥ 0.5 EP for the mover, and the mover was not already totally winning (EP before < 0.97). Not for moves that are forced (only legal move) | `--class-brilliant` |
| **Great** | The only good move: EP loss ≤ 0.02 and the second-best engine move loses ≥ 0.10 EP more; or it turns a losing position (EP < 0.40) into an equal or better one | `--class-great` |
| **Best** | Engine's top move (EP loss = 0 within 0.005 rounding) | `--class-best` |
| **Excellent** | EP loss ≤ 0.02 (verify) | `--class-excellent` |
| **Good** | EP loss ≤ 0.05 (verify) | `--class-good` |
| **Inaccuracy** | EP loss ≤ 0.10 (verify) | `--class-inaccuracy` |
| **Mistake** | EP loss ≤ 0.20 (verify) | `--class-mistake` |
| **Miss** | Opponent's previous move gave a winning chance (best move would reach EP ≥ 0.80 from < 0.60), and this move did not take it (EP loss ≥ 0.10), but the move is not a blunder | `--class-miss` |
| **Blunder** | EP loss > 0.20 (verify) | `--class-blunder` |

Notes:
- The "Brilliant" and "Great" rules above are **our own definitions**; Chess.com's exact rules are not public. They must be tuned on a fixture set of hand-labelled games (≥ 50 moves per class) and documented in `packages/review/README`.
- Moves in a position that is already completely decided (EP before ≥ 0.98 and after ≥ 0.98) can't be worse than **Good**, so a won endgame isn't full of "blunders" that still win.
- Forced moves (only one legal move) are shown as **Forced** (grey) and excluded from accuracy.

## Accuracy

Per-player accuracy uses the Lichess method (verified in Lichess source: `lila modules/analyse/src/main/AccuracyPercent.scala`). Not Chess.com's CAPS, which is not public.

Per-move accuracy (win% from the mover's point of view, before and after the move):
```
if after >= before: acc = 100
else:
  d   = before − after
  acc = 103.1668100711649 × exp(−0.04354415386753951 × d) − 3.166924740191411
  acc = clamp(acc + 1, 0, 100)          // +1 "uncertainty bonus" as in Lichess
```

Game accuracy per colour:
- `windowSize = clamp(floor((nPositions − 1) / 10), 2, 8)`.
- Slide a window over the win% series; each window's weight = standard deviation of win% in the window, clamped to [0.5, 12]. Each move gets the weight of its window.
- `accuracy = (weightedMean(moveAccs, weights) + harmonicMean(moveAccs)) / 2`.

Our tests reproduce Lichess's results for 5 sample games (to within 0.1).

### Estimated game rating (optional, v1.1)
"You played like a 1650": fitted later from our own data (accuracy vs rating). Hidden until we have ≥ 10k reviewed games.

## Key moments
- The 3–6 plies with the biggest EP swing (≥ 0.15), at least 4 plies apart, plus the move that decided the game. Each one gets a short label: "Missed win", "Blunder", "Turning point", "Brilliant".

## Retry mistakes
- For every Mistake/Blunder/Miss of the reviewing player: the board resets to the position before; the player moves; if the move is Best/Excellent/Great it is accepted ("Correct!"), if Good: "Good, but there was better", otherwise "Try again" (3 tries, then show the best move).
- Done in the browser using the stored MultiPV lines, with no new engine call. If the player's move isn't among the stored lines, call `practice-move` analysis for a quick check (≤ 300 ms).

## Coach text (optional, see PLAN open decision 4)
Template text for v1 ("Nf5 was a blunder. It lost the knight to …"). An LLM explanation is an optional later step.

## UI
```
┌──────────────────────────────────┬──────────────────────────────┐
│ Eval  ┌──────────────────────┐   │ White 87.4    Black 71.2     │
│ bar   │                      │   │ (accuracy)                   │
│  ▓    │        BOARD         │   │ ▁▂▅▇▆▃▁ eval graph (click)   │
│  ▓    │  arrow: best move    │   │ Brilliant 1 ‖ 0  Great 2 ‖ 1 │
│  ░    │                      │   │ Best 14 ‖ 12  … Blunder 0‖ 2 │
│       └──────────────────────┘   │ Key moments ▸ ▸ ▸            │
│ ◀◀  ◀  ▶  ▶▶   ⟳ Retry          │ 12. Nf5 ?? Blunder  −2.4     │
│                                  │ best: Qd2 … (line)           │
└──────────────────────────────────┴──────────────────────────────┘
```
- States: queued ("Review starts in a moment"), in progress (progress bar with % done), ready, failed (retry button), unavailable (aborted games).
- Keyboard: ← → step, ↑ ↓ jump between key moments, `f` flip.

## Events and endpoints (proposed)
| Kind | Name | Payload |
|---|---|---|
| S→C | `review:progress` | `{ gameId, done, total }` |
| S→C | `review:ready` | `{ gameId }` |
| GET | `/api/games/:id/review` | Full review JSON (202 + status while not ready) |
| POST | `/api/games/:id/review` | Request (re)analysis (owner only; rate-limited 10/hour) |

## Data stored
`Review(gameId, engineVersion, depth, multipv, perMove JSON[{ply, cp, mate, wdl, bestUci, pvs[], classification, epLoss, acc}], accuracyWhite, accuracyBlack, keyMoments JSON, createdAt)`. One row per game and settings.

## Edge cases
- Games starting from a custom FEN (practice): no Book class.
- Very short games (< 6 plies): show classifications but hide accuracy ("Too short to rate").
- Timeout/resign: the last position is analysed too; the result banner explains how it ended.
- Engine version change: old reviews stay valid; "Re-analyse with newer engine" is available.

## Acceptance tests
1. **Given** a move whose EP loss is 0.07, **then** it is an Inaccuracy. 0.15 → Mistake; 0.25 → Blunder; 0.01 (not top move) → Excellent.
2. **Given** the five Lichess reference games in `fixtures/review/`, **then** per-colour accuracy matches the stored Lichess values within 0.1.
3. **Given** a forced move, **then** it is classed Forced and excluded from accuracy.
4. **Given** EP before 0.99 and after 0.985, **then** the class is at worst Good.
5. **Given** a finished 40-move blitz game, **when** the worker has a warm Stockfish pool on 4 cores, **then** the review is ready in ≤ 20 s.
6. **Given** a Retry on a blunder and the user plays the engine's best move, **then** "Correct!" shows with no network request.

## Out of scope (for now)
Self-analysis board with free engine lines (comes with Practice), shared annotated studies, video-style coach.
