# Presets and categories

All values below are our best knowledge of Chess.com's picker and are **(verify)** until confirmed in `docs/research/chesscom-parity.md`. They live in `packages/chess-core/src/time-control/presets.ts` as data, so correcting them is a one-line change.

Source of truth: `docs/features/03-time-controls-clocks.md` → "Presets", "Custom time controls", "Category". Copy from there; this is a summary.

## Live presets (minutes | increment seconds) (verify)
| Category | Shown first | Under "More" |
|---|---|---|
| Bullet | 1\|0, 1\|1, 2\|1 | 30s\|0, 20s\|1 |
| Blitz | 3\|0, 3\|2, 5\|0 | 5\|2, 5\|5 |
| Rapid | 10\|0, 15\|10, 30\|0 | 10\|5, 20\|0, 60\|0 |

## Daily presets (verify)
Shown first: 1, 3, 7 days per move; under "More": 2, 5, 14 days. Daily is its own rating category.

## Custom
Base 30 s or 1-180 min (live), 1-14 days per move (daily); increment 0-60 s (live only). Rated custom games allowed inside these limits.

## Category of a live game
```ts
export function categoryOf(tc: TimeControl): Category {
  if (tc.kind === 'daily') return 'daily';
  const estSec = tc.baseMs / 1000 + 40 * (tc.incMs / 1000); // estimated game length per side
  if (estSec < 180) return 'bullet';   // (verify)
  if (estSec < 600) return 'blitz';    // (verify) - we believe 10|0 counts as rapid on Chess.com
  return 'rapid';
}
```
- The "base + 40 × increment" estimate is Lichess's documented approach. Lichess's own boundaries are different (bullet < 180 s, blitz < 480 s, rapid < 1500 s, classical ≥ 1500 s) - we do not have classical.
- Test table: 1|0 → bullet, 2|1 → bullet (2·60+40 = 160), 3|0 → blitz, 3|2 → blitz (260), 5|5 → blitz (500), 10|0 → rapid (600), 15|10 → rapid.
