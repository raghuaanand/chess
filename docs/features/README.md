# Feature specs

Each spec is the source of truth for its feature. Change the spec first, then `packages/protocol`, then tests, then code (see the `feature-workflow` skill).

| # | Spec | Phase | Main packages / apps |
|---|---|---|---|
| 01 | [Accounts, onboarding and rating](01-accounts-onboarding-rating.md) | 1, 3 | web, rating, db |
| 02 | [Friends, presence and challenges](02-friends-presence-challenges.md) | 1, 2 | web, realtime, protocol |
| 03 | [Time controls and clocks](03-time-controls-clocks.md) | 2 | chess-core, realtime |
| 04 | [Live game](04-live-game.md) | 2 | realtime, chess-core, web |
| 05 | [Win probability](05-win-probability.md) | 5 | winprob, analysis, tools/winprob-training |
| 06 | [Game review](06-game-review.md) | 4 | review, analysis, web |
| 07 | [Practice Arena](07-practice-arena.md) | 6 | analysis, web, db |

## Conventions used in every spec

- **(verify)** marks a Chess.com behaviour we could not confirm. Each one is listed in `docs/research/chesscom-parity.md`. Build it as a config value, not a hard-coded constant.
- Event names are *proposed*. The real names and payloads live in `packages/protocol`. Client → server events are commands (`game:move`). Server → client events are facts (`game:moved`). Every command is acknowledged with `{ ok: true, ... } | { ok: false, code }`.
- Times are in milliseconds and ratings are integers. Probabilities are in [0, 1] in code and shown as whole percents.
- Acceptance tests are written as Given / When / Then and should become Vitest or Playwright tests one-to-one.
