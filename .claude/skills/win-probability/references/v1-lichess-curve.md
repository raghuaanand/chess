# v1 - Lichess win% curve

Verified 2026-12-13 from source:
- `lichess-org/scalachess`, `core/src/main/scala/eval.scala`, `object WinPercent`
- constant from `lichess-org/lila` PR #11148

```
winningChances(cp) = 2 / (1 + exp(−0.00368208 · cp)) − 1        // in [−1, 1]
winPercent(cp)     = 50 + 50 · winningChances(cp)                // in [0, 100], White's POV
cp is clamped to [−1000, 1000]  (Eval.Cp.CEILING = 1000)
mate for White → cp = +1000 ; mate for Black → cp = −1000
```

```ts
export const LICHESS_MULTIPLIER = -0.00368208;
export function winPercentFromCp(cpWhitePov: number): number {
  const cp = Math.max(-1000, Math.min(1000, cpWhitePov));
  const chances = 2 / (1 + Math.exp(LICHESS_MULTIPLIER * cp)) - 1;
  return 50 + 50 * chances;
}
```
Test: `winPercentFromCp(0) = 50`, `winPercentFromCp(100) ≈ 59.1`, `winPercentFromCp(1000) ≈ 97.5`, symmetric.

## v1 clock nudge (spec 05, replaced by v2)
If one side has under 10 % of the opponent's time **and** under 30 s, shift 5-15 points toward the side with more time (default; tune on a small sample). Label it a heuristic until v2 replaces it. Daily games: no clock nudge.

Spec 05 fixture: `winPercentFromCp(300) ≈ 75.1`.

## Output for v1
`{ w: p, d: 0, b: 1 − p }` where `p = winPercent / 100`. The UI shows "White 59 % · Black 41 %".
