# 05 · Live win probability

## Goal
After every move, and as the clocks run down, show the chances of **White wins / Draw / Black wins** in percent. The numbers come from the engine's view of the position, both players' ratings and the time each player has left.

## What "accurate" means here
No system can say for certain who will win a game between humans. We cannot make it "absolutely accurate". What we can do, and will measure, is make it **well calibrated** and **sharp**:

- **Calibrated:** of all the moments we said "White 70 %", White really won (counting draws as half) about 70 % of the time. Target: within **±3 points** in every 10 % bucket, on a held-out test set, for every time-control category.
- **Sharp:** as confident as the evidence allows. Measured with **log-loss** and **Brier score** against the actual result. The v2 model must beat v1 on both, in every category.
- **Expected calibration error (ECE)** ≤ 0.02 overall.

These numbers are the definition of done (ADR-0004). They are checked in CI on a frozen test set whenever the model changes.

## Version 1: engine only (ships first)
1. The analysis worker evaluates the position (`live-eval` queue, ~150 ms or depth 16–18, NNUE, `UCI_ShowWDL true`).
2. Convert centipawns (White's point of view) to a win percent using the Lichess curve (verified in Lichess source, `scalachess core/src/main/scala/eval.scala`):

   ```
   cp  = clamp(cp, -1000, 1000)          // mate in N → ±1000
   win% = 50 + 50 × (2 / (1 + exp(-0.00368208 × cp)) − 1)
   ```
3. Split into W/D/L with the engine's own WDL output as the draw share (`D = wdl.d / 1000`, the remaining `1 − D` split by the win% above).
4. **Simple clock adjustment:** if one side has under 10 % of the opponent's time and under 30 s, shift 5–15 points toward the side with more time (default; replaced in v2).

v1 is not rating-aware and treats a 1000-rated and a 2500-rated game the same. That's fine for launch; v2 fixes it.

## Version 2: trained model (the accurate one)

### Data
- **Lichess open database** (database.lichess.org, CC0): monthly PGN dumps. We use games that have both `[%eval]` and `[%clk]` comments, with ratings in the headers.
- Use at least the most recent 6 months, stratified by category (bullet / blitz / rapid / classical-as-rapid) and rating band (every 200 points from 400 to 2800).
- Each **position** after each move is one training row. The target is the final result (W/D/L for White).
- Split **by game** (never rows of the same game in train and test), and keep the last month as the final test set.

### Features (per position)
| Feature | Notes |
|---|---|
| Engine cp (White POV), clamped ±1000 | from our own Stockfish re-analysis at a fixed depth, not the dump's eval, so training matches production |
| Engine WDL (w, d, l per mille) | `UCI_ShowWDL` |
| Mate flag + mate distance | |
| White rating, Black rating, difference | Lichess ratings ≠ ours; we map them with a fitted curve when we have enough of our own games |
| `remainingMs` White, Black; their log; ratio | |
| Increment ms; base ms; category | |
| Side to move | |
| Ply (move number) | |
| Material per side (P=1, N=B=3, R=5, Q=9), material difference | |
| Game phase (0 = opening … 1 = pure endgame), from non-pawn material | |
| Time-pressure flags | e.g. side to move < 10 s; < 10 % of base |
| Seconds per remaining expected move | `remainingMs / max(10, 40 − moveNumber/2)` (default estimate) |

### Model
- Gradient-boosted trees (LightGBM), multi-class W/D/L, then **calibration** on a validation split (temperature scaling or isotonic per class; pick the one with the lower validation ECE).
- **Export:** trees + calibration as a JSON file, run by `packages/winprob` in pure TypeScript (server and browser use the same file). Model size target ≤ 2 MB gzip. Inference ≤ 1 ms.
- Baselines it must beat: (a) v1 curve, (b) logistic regression on the same features.
- Model card in `tools/winprob-training/MODEL_CARD.md`: data months, row counts, metrics per category and rating band, known weak spots.

### Updating during a move (no new engine call)
- The engine features are cached for the current position. The browser re-runs `packages/winprob` **every 500 ms** with the same engine features and the current display clocks. So the bar slowly moves toward the player with more time as someone thinks, without asking the server.
- After each move the server publishes fresh engine features; the browser recomputes immediately.

## Who can see it (firm rule)

| Viewer | Rated game in progress | Casual friend game in progress | Finished game / review | Practice |
|---|---|---|---|---|
| Player | **Never** | Only if **both** players switched "Show win probability" on before the game started | Yes | Yes |
| Spectator | Yes, with an optional 1-move delay (default on for rated games) (default) | Yes | Yes | n/a |

The server never sends `eval:update` to a player socket in a rated game in progress. This is checked in code (`canSeeEval(viewer, game)`) and covered by a test. Hiding it in the UI is not enough.

## UI
- **Eval bar** next to the board (vertical, White at the bottom from the viewer's side): filled share = White win% + half of draw%.
- **Three-part bar** above the move list: `White 54 % · Draw 31 % · Black 15 %`, with smooth animation (300 ms) and a small "after 23. Nf5" label.
- Hover/tap: "Based on engine evaluation, both ratings and time left."
- States: loading ("Calculating…" shimmer on the first position), live, stale (engine result late: show the last value with a faint dot), hidden (rule above), error (hide quietly; log).

## Events (proposed)
| Dir | Event | Payload |
|---|---|---|
| S→C | `eval:update` | `{ gameId, ply, cp, mate?, wdl: {w,d,l}, depth, features: EngineFeatures, prob: {w,d,l}, modelVersion }` |
| C→S | `eval:subscribe` / `eval:unsubscribe` | `{ gameId }` (server checks visibility) |

## Data stored
- `Move` gets nullable `liveCp`, `liveWdl`, `liveProb` (for model monitoring).
- After each game, compare our predictions with the real result to keep a running calibration dashboard (Phase 7).

## Edge cases
- Engine result arrives after the next move: drop it (`ply` mismatch).
- Forced mate: probability = 100 % for the mating side **unless** that side has very little time (v2 handles this: mate-in-12 with 2 s left is not 100 %).
- Theoretical draws (e.g. K+B+wrong rook-pawn vs K): engine WDL says draw → model follows.
- Players far outside the training rating range (< 400 or > 2800): clamp the rating features to the range.
- Daily games: time features are turned off (time pressure doesn't work the same way); use a separate small model or v1.

## Acceptance tests
1. **Given** cp = 0, **then** v1 win% = 50.0. **Given** cp = +300, **then** v1 win% ≈ 75.1 (fixture value fixed in tests). **Given** mate for White, **then** win% for cp = 1000.
2. **Given** a rated game in progress, **when** a player's socket sends `eval:subscribe`, **then** it is refused and no `eval:update` reaches that socket (integration test with a spy socket).
3. **Given** a casual game where only one player opted in, **then** neither player receives evals.
4. **Given** equal position and ratings, **when** White has 5 s and Black 60 s in a 1|0 game, **then** v2 gives Black a higher win chance than White.
5. **Given** the frozen test set, **then** v2 log-loss < v1 log-loss and ECE ≤ 0.02 in every category (CI job in `tools/winprob-training`).
6. **Given** the same features, **then** the TypeScript runtime and the Python model agree to within 1e-6 (parity test on 10,000 rows).

## Out of scope (for now)
Explaining *why* the probability changed, per-player style modelling, probabilities for variants.
