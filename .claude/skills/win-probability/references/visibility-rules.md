# Who may see win probability, and when

Source of truth: `docs/features/05-win-probability.md` → "Who can see it (firm rule)". This page explains how to implement it. Live evaluation helps a player find moves, so it is engine assistance; rule 6 in `CLAUDE.md` is absolute.

| Viewer | Rated game in progress | Casual friend game in progress | Finished game / review | Practice |
|---|---|---|---|---|
| Player | **never** | only if **both** players switched "Show win probability" on before the game started | yes | yes |
| Spectator | yes, with an optional 1-move delay (default on for rated games) | yes | yes | n/a |

Implementation
- One pure function decides: `canSeeEval(viewer, game): boolean` in `apps/realtime` (inputs: viewer role, `game.rated`, `game.status`, `game.showWinProbToPlayers`). It has a unit test per table cell.
- `eval:subscribe` is checked with `canSeeEval`; refused subscriptions get `{ ok: false, code: 'EVAL_NOT_ALLOWED' }`.
- `eval:update` is emitted **only** to sockets that passed the check (a dedicated room per game for allowed viewers, e.g. `game:<id>:eval`, plus the 1-move-delay variant). Players of a rated game are never in it. The client must never receive data it then hides.
- The opt-in is stored on the game and fixed once the first move is made.
- Integration test (spec 05, test 2/3): a spy player socket in a rated game, and a casual game with only one opt-in, receive zero `eval:update` events.
