# ADR-0005 · Rating system: Glicko-1 per category, 5-game provisional

**Status:** Accepted (2026-12-13). Chess.com's exact system is to be confirmed (parity items 21–23).

## Context
Ratings must feel like Chess.com's: separate per category, fast-moving for new players, and starting from a self-reported level. The owner's rule: a rating is validated after 5 games.

## Decision
- **Glicko-1** (Glickman 1995), one rating per user per category (bullet, blitz, rapid, daily). Each game is its own rating period (update after every game).
- Constants (defaults, all in `packages/rating/src/constants.ts`):
  - `q = ln(10) / 400`
  - Start RD = 350; max RD = 350; established RD floor = 50
  - Provisional RD floor = 150 (RD can't drop below it until the 5th game)
  - `c` chosen so RD returns from 50 to 350 in ~365 days of inactivity: `c = sqrt((350² − 50²) / 365)` ≈ 18.1 per day
  - Rating floor 100
- Formulas (per game vs one opponent with rating `r_j`, deviation `RD_j`, score `s` ∈ {1, 0.5, 0}):
  ```
  g(RD)   = 1 / sqrt(1 + 3 q² RD² / π²)
  E       = 1 / (1 + 10^(−g(RD_j) (r − r_j) / 400))
  d²      = 1 / (q² g(RD_j)² E (1 − E))
  r'      = r + q / (1/RD² + 1/d²) × g(RD_j) (s − E)
  RD'     = sqrt(1 / (1/RD² + 1/d²))
  ```
  Before each game, inflate RD for time away: `RD = min(sqrt(RD² + c² t_days), 350)`.
- **Provisional:** `gamesPlayed < 5` (rated, finished, not aborted). Shown as `1234?`.
- **Starting ratings** from onboarding level (spec 01), RD 350.
- `vol` column kept so we can switch to Glicko-2 later without a migration.

## Consequences
- Fast settling for new players; established players barely move when beating a provisional player.
- Pure functions, easy to test against hand-computed Glickman paper examples.

## Alternatives considered
- **Glicko-2** (Lichess): better for volatile players; slightly more complex; possible later (data model ready).
- **Elo with K-factor schedule** (FIDE-style): simpler but no uncertainty, so provisional handling would be ad-hoc.
