# Event table

Collected from the specs (`docs/features/02`, `04`, `05`, `06`, `07`) - **if this table and a spec disagree, the spec wins; fix this table.** C→S = command (always acked). S→C = fact. Payload shapes are summaries; zod schemas in `packages/protocol` are final.

## Presence and friends (spec 02)
| Event | Dir | Payload | Notes |
|---|---|---|---|
| `presence:heartbeat` | C→S | `{}` | every 15 s; Redis `presence:<userId>` TTL 45 s |
| `presence:update` | S→C | `{ userId, status, gameId? }` | pushed to online friends |

Friend requests are REST (apps/web). Realtime notifications for them, if added, must be added to spec 02 first.

## Challenges (spec 02)
| Event | Dir | Payload | Notes |
|---|---|---|---|
| `challenge:create` | C→S | `{ toUserId, timeControl, colour, rated }` → ack `{ challengeId, expiresAt }` | live challenge expires after 60 s |
| `challenge:received` | S→C | `{ challenge }` | to the recipient's `user:` room → pop-up on every tab |
| `challenge:cancel` | C→S | `{ challengeId }` | sender only |
| `challenge:accept` | C→S | `{ challengeId }` → ack `{ gameId }` | atomic: `pending` moves only once |
| `challenge:decline` | C→S | `{ challengeId, reason?: 'generic'\|'later'\|'timeControl'\|'rated' }` | |
| `challenge:updated` | S→C | `{ challengeId, status }` | to both sides; status `accepted\|declined\|cancelled\|expired`; closes the pop-up on other tabs |
| `game:start` | S→C | `{ gameId, white, black, timeControl, rated, clocks }` | to both users' rooms |

## Live game (spec 04)
| Event | Dir | Payload | Notes |
|---|---|---|---|
| `game:join` | C→S | `{ gameId }` → ack full `GameState` | players and spectators; also used to resync |
| `game:move` | C→S | `{ gameId, moveId, ply, uci, clientThinkMs, premove }` | errors `ILLEGAL_MOVE`, `NOT_YOUR_TURN`, `STALE_PLY`, `GAME_OVER` |
| `game:moved` | S→C | `{ gameId, ply, san, uci, fen, remainingMs, sideToMove, serverNow }` | to players and watchers |
| `game:clock` | S→C | `{ gameId, remainingMs, sideToMove, serverNow }` | drift fix |
| `game:abort` / `game:resign` | C→S | `{ gameId }` | abort only until both sides have moved |
| `game:draw:offer` / `game:draw:accept` / `game:draw:decline` | C→S | `{ gameId }` | max 3 offers per player; a move declines a pending offer |
| `game:draw:offered` / `game:draw:declined` | S→C | `{ gameId, by }` | |
| `game:opponent:connection` | S→C | `{ gameId, connected, claimableAt? }` | disconnect = no socket for 5 s; claim after 60 s |
| `game:claim-win` / `game:claim-draw` | C→S | `{ gameId }` | only after `claimableAt` |
| `game:end` | S→C | `{ gameId, result, termination, ratingChanges?, reviewQueued }` | `termination` codes in spec 04 |
| `game:rematch:offer` / `game:rematch:accept` / `game:rematch:decline` | C→S | `{ gameId }` | 60 s window, colours swapped |
| `game:rematch:offered` / `game:rematch:declined` | S→C | `{ gameId, by }` | accept → new `game:start` |

## Win probability (spec 05)
| Event | Dir | Payload | Notes |
|---|---|---|---|
| `eval:subscribe` / `eval:unsubscribe` | C→S | `{ gameId }` | server checks visibility; refused for players of a rated game in progress |
| `eval:update` | S→C | `{ gameId, ply, cp, mate?, wdl: {w,d,l}, depth, features, prob: {w,d,l}, modelVersion }` | only to allowed sockets |

## Review (spec 06)
| Event | Dir | Payload |
|---|---|---|
| `review:progress` | S→C | `{ gameId, done, total }` |
| `review:ready` | S→C | `{ gameId }` |

## Practice Arena (spec 07)
| Event | Dir | Payload |
|---|---|---|
| `practice:move` | C→S | `{ practiceId, ply, uci }` |
| `practice:moved` | S→C | `{ practiceId, ply, uci, san, fen, onBook?, deviation? }` |
| `practice:takeback` · `practice:hint` · `practice:resign` | C→S | `{ practiceId }` |
| `practice:end` | S→C | `{ practiceId, result, termination, gameId }` |
