---
name: rating-system
description: Use when working on player ratings - Glicko maths, rating categories (bullet/blitz/rapid/daily), starting rating from the sign-up level question, provisional status for the first 5 rated games, rating history, or showing rating changes after a game. Covers packages/rating and the rating update at game end.
---

# Rating system

## Decisions
- **Glicko-1** (Glickman 1999), one rating per category: bullet, blitz, rapid, daily. We believe Chess.com uses Glicko (verify Glicko vs Glicko-2 in `docs/research/chesscom-parity.md`; the package is written so Glicko-2 can be swapped in behind the same interface).
- **Update after every rated game** (each game is its own rating period of one game). Casual games never change ratings.
- **Starting rating** from the sign-up level question, same value for all four categories, **RD 350**.
- **Provisional until 5 rated games** in that category (owner's rule). Shown as `1200?`. While provisional the high RD makes the rating move a lot; after 5 games the mark goes away.
- **Rating floor 100** (verify vs Chess.com). RD floors: 150 while provisional, 50 once established; inactivity growth `c ≈ 18.1`/day (ADR-0005). Ratings stored as integers (round half away from zero after the maths, which runs in floats).

## API (packages/rating)
```ts
export interface Rating { rating: number; rd: number; gamesPlayed: number; lastPlayedAt: number | null }
export function preGameRd(r: Rating, now: number, cfg: GlickoConfig): number;   // RD growth for inactivity
export function updateAfterGame(me: Rating, opp: Rating, score: 0 | 0.5 | 1, now: number, cfg: GlickoConfig): Rating;
export function expectedScore(me: Rating, opp: Rating): number;                  // for "+8 / -7" preview in challenges
export function isProvisional(r: Rating, cfg: GlickoConfig): boolean;           // gamesPlayed < 5
export function startingRating(level: OnboardingLevel): number;
```
Both players are updated from their **pre-game** ratings, in one Postgres transaction with the game result.

## References
- Formulas, constants, RD growth: `references/glicko.md`
- Sign-up levels and provisional rules: `references/onboarding-and-provisional.md`
- Test vectors (must pass exactly): `references/test-vectors.md`

## Show in the UI
- Before a game: each side's expected gain / loss for win, draw, loss (from `updateAfterGame` run three times).
- After a game: `+9` in green / `-9` in red next to the new rating; provisional ratings show `?`.
- Profile: line chart per category from `RatingHistory`.
