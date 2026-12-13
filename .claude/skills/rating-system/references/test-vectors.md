# Test vectors

## V1 - Glickman's worked example (three games in one period)
Player r = 1500, RD = 200. Opponents: 1400/30 (win), 1550/100 (loss), 1700/300 (loss).

| Opponent | g(RDj) | E |
|---|---|---|
| 1400 / 30 | 0.9955 | 0.639 |
| 1550 / 100 | 0.9531 | 0.432 |
| 1700 / 300 | 0.7242 | 0.303 |

d² ≈ 53 685.7 (d ≈ 231.7) → **r' ≈ 1464.1**, **RD' ≈ 151.4** (paper: 1464, 151.4). Run this vector on the raw formulas, without our RD floors.

Our API updates one game at a time, so add a helper `updateRatingPeriod(me, results[])` used only by this test (and maybe by daily games later). Assert `toBeCloseTo(1464.1, 1)` and `toBeCloseTo(151.4, 1)`.

## V2 - provisional vs established, equal ratings
me 1200/350 (0 games), opp 1200/50, me wins → r' ≈ 1375.0 (+175), RD' ≈ 248.1 (above the 150 provisional floor).

## V3 - established vs established
1500/50 beats 1500/50 → r' ≈ 1507.0 (+7); raw RD' ≈ 49.5 → floored to **50**.

## V4 - inactivity
RD 50, 100 days, c = 18.1 → `sqrt(50² + 18.1²·100)` ≈ 187.8. RD 50, 400 days → capped at 350.

## V5 - floor
110/50 loses to 400/50 → 108. That loss was expected, so the rating barely moves; the floor isn't reached.
The floor test in `packages/rating` uses a case that really crosses 100 and checks the result is exactly 100.

Rule: once computed, **pin exact integers** in tests so any formula change is visible in review.
