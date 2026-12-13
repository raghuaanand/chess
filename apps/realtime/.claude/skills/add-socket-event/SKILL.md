---
name: add-socket-event
description: Add or change a Socket.IO event end to end, covering the zod schema in packages/protocol, the realtime handler with auth/rate limit/atomic Redis write, emits, the client helper and tests. Use whenever a new live interaction is needed (challenge, game action, presence, eval).
---

# Add a socket event

## 1. Protocol first (`packages/protocol`)
- Name it per `docs/features/README.md`: the client sends a command (`area:action`, e.g. `game:draw:offer`), the server broadcasts a past-tense fact (`game:draw:offered`). Check the list in `apps/realtime/CLAUDE.md`; reuse before adding. Every command is acked `{ ok: true, … } | { ok: false, code }`.
- Define the payload schema. Commands that change game state include the expected `ply`; moves also carry a client `moveId` (UUID) for idempotency. Server→client game payloads include `gameId` and `ply` (spec 04: facts carry `ply`; the Redis `version` counter is server-only, for compare-and-set).
- Add it to `ClientToServerEvents` / `ServerToClientEvents` in `events.ts` so socket.io is typed on both ends.
- Add any new `ErrorCode`.

## 2. Handler (`apps/realtime/src/<area>/handlers/<action>.ts`)
Order, every time:
1. `requireAuth(socket)`: reject if no `socket.data.userId`.
2. `Schema.safeParse(payload)`: on failure ack `{ ok: false, code: 'BAD_REQUEST' }`.
3. `rateLimit(userId, '<event>')`: on failure ack `RATE_LIMITED`.
4. Load state from Redis.
5. Check permissions (seat in the game, friendship/block list, challenge recipient) and rules (`chess-core`).
6. Write atomically (Lua script or `WATCH/MULTI`). Detect duplicates with `moveId`/`ply` and ack the earlier result.
7. Emit to rooms (`game:<id>`, `user:<id>`), never to raw socket ids.
8. Side effects after the write: queue jobs, schedule timers, persist on game end.
9. Ack the sender `{ ok: true, ... }`.

## 3. Client (`apps/web/lib/socket`)
Typed `emitWithAck(event, payload, { timeoutMs })` helper; on timeout, retry with the same `moveId`/ids (safe because commands are idempotent). Listener updates the store; drop facts whose `ply` is ≤ the last applied ply; on a gap, re-send `game:join` for a fresh snapshot.

## 4. Tests (`apps/realtime/test/<area>.test.ts`)
- Happy path with two real socket clients.
- Bad payload, unauthenticated, rate limited.
- Duplicate send (same `moveId`) → applied once; old `ply` → `STALE_PLY`.
- Race: both sides act at once (e.g. both accept rematch).
- Cross-instance: run two server instances against one Redis; the client on instance B gets the emit from A.

## 5. Docs
Update the event list in `apps/realtime/CLAUDE.md` and the `realtime-protocol` skill reference.

See `references/handler-template.md`.
