# Move classification

## Inputs per move (side S moves at ply p)
- `epBefore`: expected points for S in the position before the move, using the **best** line (PV1).
- `epAfter`: expected points for S after the played move.
- `loss = max(0, epBefore − epAfter)` (expected points lost, 0…1).
- `isBest`: played move == engine PV1 (or equal eval within 0.00 EP).
- `pv1Ep`, `pv2Ep`: expected points after the best and the second-best move.
- `epBeforeOpponentMove`: the mover's EP before the opponent's last move (for Miss).
- `inBook`: position after the move is in our opening book (ECO dataset, CC0/public domain - see practice-arena/game-library).
- `opponentLastLoss`: the `loss` of the opponent's previous move.
- `materialSacrificed`: S gave up material by this move that is not won back within the PV horizon.

Expected points: v1 uses `winPercentFromCp(cp)/100` from the mover's point of view; v2 uses `w + d/2` from `packages/winprob`.

## Thresholds on `loss` (Chess.com-published values to our best knowledge - all (verify))
| Class | Rule |
|---|---|
| Best | `isBest` (engine top move; EP loss 0 within 0.005 rounding) |
| Excellent | `0 < loss ≤ 0.02` |
| Good | `0.02 < loss ≤ 0.05` |
| Inaccuracy | `0.05 < loss ≤ 0.10` |
| Mistake | `0.10 < loss ≤ 0.20` |
| Blunder | `loss > 0.20` |

## Special classes (decided in this order)
1. **Book** - `inBook` and ply < 20 (spec 06). Overrides everything. Never for games that started from a custom FEN.
2. **Brilliant** - see `classifications/brilliant.md`.
3. **Great** - see `classifications/great-and-miss.md` (only good move).
4. **Miss** - see `classifications/great-and-miss.md` (failed to punish).
5. Otherwise the threshold table.

## Already-decided positions (spec 06)
If `epBefore ≥ 0.98` and `epAfter ≥ 0.98`, the move can't be worse than **Good** - a won endgame shouldn't be full of "blunders" that still win.

## Forced moves
If only one legal move exists: classify as **Forced** (`--class-forced`, spec 06/DESIGN.md) and **exclude it from accuracy** (spec 06). This is our deviation from Lichess, whose `gameAccuracy` has no forced-move exception: drop forced moves from that colour's list before the weighted and harmonic means, but keep their positions in the win% series so the windows are unchanged.

## Mates
- Missing a forced mate but staying clearly winning (ep after ≥ 0.9): at worst `Good`/`Inaccuracy` by threshold - don't call it a blunder.
- Allowing a forced mate from a non-losing position: `Blunder`.

## Fixtures
Put games with hand-checked labels in `packages/review/fixtures/labelled/*.pgn` (labels as PGN comments `{ cls:blunder }`), at least 50 moves per class (spec 06). The tune skill reports agreement per class.

Spec 06 tests to copy: loss 0.07 → Inaccuracy, 0.15 → Mistake, 0.25 → Blunder, 0.01 (not top move) → Excellent.
