# packages/rating: ratings

Pure maths for ratings: Glicko updates, sign-up level → starting rating, provisional status, expected score. No I/O.

## Folder layout
```
src/
  glicko.ts         update(player, results[], params) → new rating/RD
  onboarding.ts     LEVELS table: level → starting rating per category (config, with source)
  provisional.ts    isProvisional(gamesPlayed) → gamesPlayed < 5
  expected.ts       expectedScore(rA, rB, rdB) (also used by packages/winprob)
  index.ts
fixtures/           worked examples (Glickman's paper example + our own)
```

## Decisions
- Separate rating per category: bullet, blitz, rapid, daily.
- Algorithm: Glicko-1 per ADR-0005 (`docs/decisions/ADR-0005-rating-system.md`), one game at a time. Keep it behind `update()` so switching to Glicko-2 is a contained change.
- Constants (ADR-0005): start RD 350 = max RD; established RD floor 50; provisional RD floor 150 (RD cannot drop below it before the 5th rated game); inactivity `c = sqrt((350² − 50²)/365) ≈ 18.1` per day, applied as `RD = min(sqrt(RD² + c²·days), 350)` before each game; rating floor 100.
- Provisional: fewer than 5 rated games in that category. Starting RD is high so early games move the rating a lot; the provisional flag is shown as "?" in the UI.
- Starting ratings per sign-up level: defaults in `onboarding.ts`, flagged until confirmed.
- All constants live in one `params.ts` with a comment linking to ADR-0005.

## Rules
- Integer ratings in and out; round once at the end.
- Only rated, finished games update ratings; aborts never do.
- Every change to constants needs a before/after example table in the PR.

## Commands
```bash
pnpm --filter @chess/rating test
```

## Skills and agents
`rating-system`, `chesscom-parity` · owner agent `rating-engineer` · spec `docs/features/01-accounts-onboarding-rating.md`.
