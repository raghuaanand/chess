# Glicko-1 formulas

Constants follow `docs/decisions/ADR-0005-rating-system.md` (the ADR wins if they differ).

Source: Mark Glickman, "The Glicko system" (glicko.net/glicko/glicko.pdf) and "Parameter estimation in large dynamic paired comparison experiments" (1999).

## Constants
```ts
const q = Math.LN10 / 400;            // 0.0057565
const RD_MAX = 350;                    // also the starting RD
const RD_MIN_ESTABLISHED = 50;         // RD never below this
const RD_MIN_PROVISIONAL = 150;        // RD can't drop below this until the 5th rated game
const C = 18.1;                        // RD growth per day: sqrt((350² − 50²) / 365)
const RATING_FLOOR = 100;
```

## Step 1 - RD before the game (inactivity)
`RD = min( sqrt(RD_old² + c²·t), 350 )`, `t` = rating periods since last game. We use **days** as periods. With `c ≈ 18.1`, a player at RD 50 returns to 350 after about 365 inactive days (`sqrt((350² − 50²)/365) ≈ 18.1`). Tune `c` later from data.

## Step 2 - helpers (opponent j)
```
g(RDj)  = 1 / sqrt(1 + 3·q²·RDj² / π²)
E       = 1 / (1 + 10^( −g(RDj)·(r − rj) / 400 ))
d²      = 1 / ( q² · Σ g(RDj)² · E·(1 − E) )
```

## Step 3 - update
```
r'  = r + q / (1/RD² + 1/d²) · Σ g(RDj)·(sj − E)
RD' = sqrt( 1 / (1/RD² + 1/d²) )
RD' = max(RD', gamesPlayedAfter < 5 ? RD_MIN_PROVISIONAL : RD_MIN_ESTABLISHED)
```
`s` = 1 win, 0.5 draw, 0 loss. For one game the sums have one term.

## Notes
- Use the opponent's **pre-game** rating and RD (after their own Step 1).
- Keep full floats in the maths; round only when storing (`Math.round`), and store RD with one decimal (`numeric(6,1)` or integer tenths).
- Floor: `r' = max(r', RATING_FLOOR)`.
