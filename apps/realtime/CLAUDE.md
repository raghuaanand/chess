# apps/realtime: Socket.IO game server

Runs presence, challenges and every live game: it checks moves, keeps the official clocks, ends games and starts rating/review work. It is the single source of truth while a game is live.

## Stack
Node 24 · Socket.IO 4 · `@socket.io/redis-adapter` · ioredis · BullMQ (producer) · Prisma (`packages/db`) · `packages/chess-core`, `packages/protocol`, `packages/rating`.

## Folder layout (create as you go)
```
src/
  server.ts               http + socket.io setup, adapter, origin check
  auth.ts                 live-token verification on connect/reconnect
  rate-limit.ts           per-user / per-IP limits (Redis)
  presence/               heartbeat, status, friend notifications
  challenges/             create/accept/decline/cancel/expire (atomic accept)
  games/
    game-store.ts         Redis read/write of game:<id> (Lua scripts for atomic updates)
    game-owner.ts         owner lock + heartbeat + failover
    flag-timer.ts         schedules flag at turnStartedAt + remainingMs
    handlers/             one file per client event
    finish-game.ts        Postgres transaction: Game + Moves + ratings; queue review
  evals/                  live-eval job producer + visibility filter for eval:update
  metrics.ts
test/                     integration tests with real Redis/Postgres (Docker)
```

## Redis keys
| key | holds | TTL |
|---|---|---|
| `presence:<userId>` | status, current gameId | 45 s, refreshed by heartbeat |
| `challenge:<id>` | from, to, timeControl, colour, rated | spec'd expiry |
| `game:<id>` | moves (uci list), clocks, turnStartedAt, lagQuotaMs, offers, status (`created`/`started`/`ended`/`aborted`), version (compare-and-set counter) | until 1 h after end |
| `game-owner:<id>` | instance id | 10 s, refreshed |
| `user-games:<userId>` | active game ids | n/a |

## Events (from the specs; client commands → server facts; every command is acked `{ ok: true, … } | { ok: false, code }`)
presence:heartbeat → presence:update · challenge:create / accept / decline / cancel → challenge:received / challenge:updated · game:join (ack = full state) · game:move → game:moved · game:clock · game:abort / game:resign · game:draw:offer / accept / decline → game:draw:offered / declined · game:opponent:connection · game:claim-win / game:claim-draw · game:start · game:end · game:rematch:offer / accept / decline → game:rematch:offered / declined · eval:subscribe / unsubscribe → eval:update · review:progress · review:ready

## Rules
- Handler order: auth → zod parse → rate limit → load state → check rules (`chess-core`) → atomic write → emit → side effects.
- Moves carry a client `moveId` (UUID) and the expected `ply`; other commands carry the ids they act on. Duplicates are acknowledged, not re-applied; an old `ply` gets `STALE_PLY`.
- All clock maths through `chess-core`; `nowMs` from the server clock only.
- Only the owner instance runs the flag timer and writes game state; others forward to it via Redis.
- Game end persistence is one Postgres transaction; on failure retry from Redis (state stays until persisted).
- `eval:update` goes only to sockets that pass `canSeeEval(viewer, game)` (spec 05); never to a player of a rated game in progress.

## Commands
```bash
pnpm --filter @chess/realtime dev
pnpm --filter @chess/realtime test       # needs docker compose up
```

## Gotchas
- Socket.IO with long-polling needs sticky sessions behind the load balancer.
- `socket.data.userId` is set only after auth; reject events before that.
- A user can have several tabs: emit to `user:<id>` rooms, not to a socket id.
- Server restarts must not change clocks: rebuild timers from `turnStartedAt` in Redis.

## Skills and agents
- Skills: `add-socket-event`, `game-lifecycle` (here), `realtime-protocol`, `time-controls`.
- Agents: `realtime-engineer` (owner), `security-auditor`, `load-tester`.
- Specs: `docs/features/02-*.md`, `03-*.md`, `04-*.md`.
