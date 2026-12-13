# Brilliant - heuristics

Chess.com describes Brilliant as a good piece sacrifice that is the best or nearly best move (verify current wording). Their exact rules are not public. Ours, tuned on fixtures:

```ts
function isBrilliant(m: MoveContext): boolean {
  if (m.loss > 0.02) return false;                       // must be Best or Excellent
  if (!m.materialSacrificed) return false;                // gives up material (≥ minor piece, or exchange)
  if (m.epBefore > 0.97) return false;                    // already totally winning - nothing special
  if (m.epAfter < 0.5) return false;                      // still ≥ 0.5 EP for the mover (spec 06)
  if (m.isRecapture || m.isOnlyLegalMove) return false;
  if (m.obviousToEngineAtLowDepth) return false;          // optional: best at depth 1-4 too → not "hard to see"
  return true;
}
```

## "materialSacrificed"
1. Static material balance after the move vs before (P=1, N=B=3, R=5, Q=9), from the mover's side.
2. Play out PV1 for up to 6 plies; if the balance at the end is still ≥ 2 points below the start, it is a sacrifice.
3. A piece left hanging also counts: the moved piece (or one it was defending) can be captured by a cheaper piece and PV1 lets it be captured.
4. Pawn sacrifices do **not** count (too common).

## Tuning knobs (packages/review/src/config.ts)
`BRILLIANT_MAX_LOSS = 0.02`, `MIN_SAC_POINTS = 2`, `PV_HORIZON_PLIES = 6`, `ALREADY_WINNING = 0.97`, `MIN_EP_AFTER = 0.5`. Spec 06 measures the sacrifice by **static exchange** (≥ 2 points the opponent can take); the PV play-out above is a refinement to try during tuning, not a replacement.

Target rate on fixture set: rare - well under 1 % of moves.
