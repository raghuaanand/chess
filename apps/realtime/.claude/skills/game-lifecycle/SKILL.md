---
name: game-lifecycle
description: The live game state machine in apps/realtime (created → started → ended, or aborted), covering allowed transitions, who may trigger them, first-move/flag/disconnect timers, the owner-instance lock and failover, and persistence when a game ends. Use before changing anything about how games start, run, end, abort, time out or get saved.
---

# Game lifecycle

Source of truth: `docs/features/04-live-game.md` (states, end table, abort, disconnects) and `docs/features/03-time-controls-clocks.md` (clocks, lag, grace). Numbers below are the spec defaults; they live in config, and the ones marked (verify) in the spec are in `docs/research/chesscom-parity.md`.

## States (`GameStatus`)
| Status | Meaning |
|---|---|
| `created` | Game exists; first-move phase. White has 30 s for the first move, then Black has 30 s. Clocks are not running (`clockStartsAfterFirstMoves = true`) |
| `started` | Both sides have made their first move; the side to move's clock runs |
| `ended` | Result decided and saved to Postgres |
| `aborted` | Ended without result; no rating change, not counted |

## Transitions
| From | Trigger | Who / what | To | Side effects |
|---|---|---|---|---|
| — | challenge accepted / rematch accepted | server (atomic) | created | `game:<id>` in Redis, owner lock taken, `game:start` to both user rooms, White's first-move timer |
| created | White's first move (`game:move`) | White | created | `game:moved`; first-move timer switches to Black |
| created | Black's first move | Black | started | `game:moved`; normal clock starts for White |
| created | first-move timer expires | owner timer | aborted | `game:end {result:'*', termination:'aborted'}` |
| created | `game:abort` | either player (allowed until both have moved) | aborted | same as above |
| started | legal move ends game (mate, stalemate, threefold, 50/75-move, insufficient material) | server rules | ended | |
| started | `game:resign` | a player | ended | |
| started | `game:draw:accept` on a pending offer | the offer's receiver | ended | |
| started | flag timer fires (after the 100 ms grace) | owner timer | ended | timeout, or draw if the opponent cannot mate |
| started | `game:claim-win` / `game:claim-draw` after the 60 s disconnect window | connected player | ended | `abandoned` |
| ended | persisted | server | — | Redis kept ~1 h for `game:join` and rematch; `game:rematch:offer` allowed for 60 s |

Anything not in this table is rejected (`GAME_OVER`, `NOT_ALLOWED`). The transition function lives in one place (`games/transitions.ts`) and is unit-tested as this table.

## Owner instance
- `game-owner:<id>` = instance id, `SET NX PX 10000`, refreshed every 3 s.
- Only the owner runs the first-move, flag and disconnect timers and writes game state. Other instances forward commands to it via Redis pub/sub (`game-cmd:<id>`).
- Failover: when the key expires, an instance holding a player socket for that game takes it, reloads `game:<id>`, and re-schedules timers from `turnStartedAt` and `remainingMs`. If the flag time already passed, it ends the game at once, using the flag time as the end time.

## Persistence on end (`finish-game.ts`)
1. Mark `ended` in Redis atomically (only once; later attempts are no-ops).
2. One Postgres transaction: `Game` (result, termination, pgn, ratings before/after), all `Move` rows with clocks, `Rating` + `RatingHistory` (only if rated and not aborted).
3. Queue the `review:<gameId>` job.
4. Emit `game:end { result, termination, ratingChanges?, reviewQueued }`.
5. If the transaction fails, keep Redis state and retry with backoff; never lose a finished game.

## Disconnects (spec 04, verify)
- No socket for a player for 5 s during a `started` game → opponent gets `game:opponent:connection { connected: false, claimableAt }`.
- Their clock keeps running on their turn. After 60 s (or their flag, whichever first) the opponent may `game:claim-win` / `game:claim-draw`; if not claimed, play continues until the absent player's clock runs out.
- Reconnect → the client sends `game:join { gameId }` and gets the full state in the ack; opponent gets `connected: true`.

See `references/race-conditions.md`.
