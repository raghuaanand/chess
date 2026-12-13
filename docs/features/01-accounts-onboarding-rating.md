# 01 · Accounts, onboarding and rating

## Goal
A new player can sign up in under a minute, tell us their level, and get a starting rating that is close to their real strength. The rating then settles quickly: it is **provisional until they finish 5 rated games in that category**, then becomes established.

## User stories
- As a new visitor, I sign up with email + password or Google, pick a username, and land on "What's your level?".
- As a new player, I pick a level and immediately see my starting ratings for bullet, blitz, rapid and daily, marked provisional.
- As a player, my profile shows each rating, whether it is provisional ("?" mark and a tooltip "x of 5 games played"), my rating history chart and my recent games.
- As a player, after my 5th rated game in a category the "?" disappears and the change is announced after the game ("Your blitz rating is now established").

## Sign-up and log-in

| Item | Rule |
|---|---|
| Methods | Email + password, Google OAuth (Better Auth). More providers later. |
| Email | Must be verified before playing **rated** games. Casual games against friends are allowed before verification. |
| Password | ≥ 10 characters and not in a common-password list. Hashed by Better Auth (scrypt/argon2). |
| Username | 3–20 chars, `[A-Za-z0-9_-]`, starts with a letter or digit, unique case-insensitively, stored with its original case. Reserved words blocked (admin, support, system, anonymous…). Can be changed once in the first 30 days (default; owner may change). |
| Sessions | Better Auth session cookie (HttpOnly, Secure, SameSite=Lax). Live token for realtime: JWT, 10 min life (see `docs/architecture.md`). |
| Rate limits | Sign-up: 5 per IP per hour. Log-in: 10 failed tries per account per 15 min, then a 15-min lock. |

## Onboarding: level → starting rating

Shown once after sign-up (and can be skipped; skip = "Beginner").

| Level shown to user | Short description | Starting rating (all categories) |
|---|---|---|
| New to chess | "I'm learning how the pieces move" | 400 (verify) |
| Beginner | "I know the rules and play casually" | 800 (verify) |
| Intermediate | "I play regularly and know basic tactics" | 1200 (verify) |
| Advanced | "I play in clubs or tournaments" | 1600 (verify) |

- Values live in `packages/rating/src/onboarding-levels.ts` as config. Changing them never changes existing players.
- Starting RD (rating deviation) = 350 for every level. The level only sets the starting point; RD says "we're not sure yet".
- The chosen level is stored on `Profile.onboardingLevel`, so we can later check how well each level predicted real strength.

## Rating system

- **Separate rating per category:** bullet, blitz, rapid, daily. The category comes from the time control (see spec 03).
- **Maths:** Glicko-1 (verify) in `packages/rating`. See ADR-0005 for the formulas and why.
- **Provisional rule (firm product rule):** `provisional = gamesPlayed < 5` in that category, counting rated games that finished (aborted games don't count).
  - While provisional, RD stays high (starts at 350 and is never pulled below 150 (default) until the 5th game finishes), so ratings move a lot, e.g. ±80–200 per game.
  - When the 5th rated game finishes, `provisional` becomes false. RD then follows normal Glicko maths, with a floor of 50 (default).
  - A provisional player's result moves the **opponent's** rating less, because Glicko uses the provisional player's high RD.
- **RD growth with inactivity:** RD grows back toward 350 with time away (Glicko `c` constant, chosen so 350 is reached after ~1 year of inactivity (default)). A returning player is **not** made provisional again.
- **Rating floor:** 100 (default). A rating can never go below it.
- **Unrated (casual) games** never change ratings.
- **Rating shown:** rounded integer. Provisional ratings show a trailing "?" e.g. `812?`.

### Worked example (for tests)
New Intermediate player (1200, RD 350) beats an established 1200 (RD 60) in blitz.
The new player gains about +175 (exact value is fixed in `packages/rating` tests once the constants are set). The established player loses only about −5.

## UI states

| Screen | States |
|---|---|
| Sign-up | idle, submitting, error (username taken, weak password, email in use, rate limited), success → onboarding |
| Onboarding | 4 level cards, "Skip", submitting, error (retry). Once a level is chosen it can't be picked again; later changes go to support. |
| Profile ratings | loading skeleton; each category card: rating, "?" when provisional, games played, best rating, change in last 30 days; empty ("No rated games yet") |
| Rating chart | per category, loading, empty, error; hover shows date, game link, before → after |
| Post-game | rating change chip: `+12` green / `−8` red / `±0`; "Rating established!" toast on the 5th game |

## REST endpoints (proposed)

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/auth/*` | Better Auth routes |
| GET | `/api/me` | Current user, profile, ratings |
| POST | `/api/onboarding/level` | `{ level }`, allowed only once |
| GET | `/api/users/:username` | Public profile + ratings |
| GET | `/api/users/:username/ratings/:category/history?from&to` | Rating history points |
| PATCH | `/api/me/profile` | Display name, country, bio, avatar |
| POST | `/api/realtime/token` | Issues the 10-min live token |

## Data stored
`User`, `Profile.onboardingLevel`, `Rating(userId, category, rating, rd, vol, gamesPlayed, provisional, updatedAt)`, `RatingHistory`. `vol` is kept for a possible switch to Glicko-2. All four `Rating` rows are created at onboarding.

## Edge cases
- The user skips onboarding: Beginner values, same as picking it.
- The user abandons onboarding (closes the tab): the next log-in sends them back to onboarding. Playing is blocked until it's done (and skip is one click).
- Both players are provisional: the normal Glicko update; both move a lot.
- The 5th game is aborted: it does not count; still provisional.
- Concurrent games finishing at once for the same user (daily + live): rating updates are serialised per `(userId, category)` with a row lock.
- A user who deletes their account: games stay with the name shown as "deleted user"; ratings are removed.

## Acceptance tests
1. **Given** a new user picks Intermediate, **when** onboarding completes, **then** they have four ratings of 1200 with RD 350, `gamesPlayed = 0` and `provisional = true`.
2. **Given** a user with 4 rated blitz games, **when** the 5th rated blitz game finishes, **then** blitz `provisional = false` and the post-game screen shows "Rating established".
3. **Given** a user with 4 rated blitz games, **when** the 5th game is aborted, **then** blitz is still provisional with `gamesPlayed = 4`.
4. **Given** a provisional and an established player of equal rating, **when** the provisional player wins, **then** the provisional player's gain is ≥ 5× the established player's loss.
5. **Given** a user at rating 105, **when** they lose, **then** their rating is 100.
6. **Given** a username `Magnus` exists, **when** someone signs up as `magnus`, **then** it is refused with `USERNAME_TAKEN`.
7. **Given** a casual game, **when** it ends, **then** no Rating or RatingHistory row changes.

## Out of scope (for now)
Titles (GM/IM) and verification, puzzle ratings, Chess960 ratings, FIDE linking, paid memberships.
