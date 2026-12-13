# Accuracy

Verified 2026-12-13 from `lichess-org/lila` `modules/analyse/src/main/AccuracyPercent.scala`. Chess.com's "CAPS" accuracy is not public; we use Lichess's formula and label it simply "Accuracy".

## Per move
Win% values from the mover's point of view (Lichess curve, see `win-probability/references/v1-lichess-curve.md`).
```ts
export function moveAccuracy(winBefore: number, winAfter: number): number {
  if (winAfter >= winBefore) return 100;
  const winDiff = winBefore - winAfter;
  const raw = 103.1668100711649 * Math.exp(-0.04354415386753951 * winDiff) + -3.166924740191411;
  return Math.min(100, Math.max(0, raw + 1)); // +1 "uncertainty bonus"
}
```

## Per game, per colour (exact port of `gameAccuracy`)
Input: evals for every position **including the initial one** (n positions → n − 1 moves), converted to win% from **White's** point of view. Mates are converted to cp first (`forceAsCp`, then the ±1000 clamp).

```ts
export function gameAccuracy(winPctWhite: number[], startColour: 'w' | 'b'): { w: number; b: number } {
  const n = winPctWhite.length;
  const windowSize = clamp(Math.floor((n - 1) / 10), 2, 8);
  // (min(windowSize, n) - 2) copies of the first window, then all sliding windows
  const first = winPctWhite.slice(0, windowSize);
  const windows = [
    ...Array.from({ length: Math.max(0, Math.min(windowSize, n) - 2) }, () => first),
    ...sliding(winPctWhite, windowSize),
  ];
  const weights = windows.map((w) => clamp(stdDev(w), 0.5, 12)); // population std dev - check Maths.standardDeviation
  const per = { w: [] as Array<[number, number]>, b: [] as Array<[number, number]> };
  for (let i = 0; i < n - 1; i++) {
    const colour = (i % 2 === 0) === (startColour === 'w') ? 'w' : 'b';
    const prev = winPctWhite[i], next = winPctWhite[i + 1];
    // White: before=prev, after=next. Black: before=next, after=prev (same as using Black's POV).
    const acc = colour === 'w' ? moveAccuracy(prev, next) : moveAccuracy(next, prev);
    per[colour].push([acc, weights[i]]);
  }
  const score = (xs: Array<[number, number]>) => (weightedMean(xs) + harmonicMean(xs.map(([a]) => a))) / 2;
  return { w: score(per.w), b: score(per.b) };
}
```
Moves with a missing eval are skipped (Lichess uses `Option`). **Our one deviation:** forced moves (only one legal move) are dropped from `per[colour]` (spec 06) - keep a test showing the Lichess value and ours side by side. Check whether `Maths.standardDeviation` is population or sample std dev and whether `harmonicMean` guards zeros, then pin three full games' results in tests.
