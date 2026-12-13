---
name: realtime-protocol
description: Use when adding, changing or debugging a Socket.IO event, the message envelope, acknowledgements, presence, friend/challenge notifications, game-room messages, reconnect/resync, or the live-token handshake between apps/web, apps/realtime and the browser.
---

# Realtime protocol

## Conventions (from `docs/features/README.md`)
- **Commands and facts.** Client → server events are **commands** in the imperative (`game:move`, `game:draw:offer`). Server → client events are **facts** in the past tense (`game:moved`, `game:draw:offered`). Names use `:` between parts and `-` inside a part (`game:claim-win`).
- **The specs own the names.** Use exactly the names and payloads in `docs/features/02, 04, 05, 06, 07`; `references/events.md` collects them in one table. Real definitions live in `packages/protocol`.
- **Direction is in the file name:** `packages/protocol/src/events/client-to-server.ts` and `server-to-client.ts`. Socket.IO is typed with both maps:
  ```ts
  const io = new Server<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>(...)
  ```
- **Every command has an ack** returning `{ ok: true, ... } | { ok: false, code }`. Codes are a zod enum in `packages/protocol/src/errors.ts` (e.g. `ILLEGAL_MOVE`, `NOT_YOUR_TURN`, `STALE_PLY`, `GAME_OVER`, `RATE_LIMITED`).
- **Parse first:** `const msg = schema.safeParse(payload); if (!msg.success) return ack({ ok:false, code:'BAD_REQUEST' })`.
- **Idempotency:** state-changing commands carry a client-generated id (`moveId` on `game:move`). The server keeps recent ids per game (Redis set, 10 min TTL) and replays the same ack for duplicates.
- **Ordering:** `game:move` carries the `ply` the client thinks it is playing; a mismatch → `STALE_PLY`, and the client re-joins (`game:join`) for a fresh snapshot. The game state in Redis has a version counter used for compare-and-set; facts carry `ply`, which is enough for clients to spot gaps.
- **Rooms:** `user:<userId>` (all tabs of a user), `game:<gameId>` (players) and `game:<gameId>:watch` (spectators). Eval goes only to rooms allowed by `win-probability/references/visibility-rules.md`.
- **Auth:** the browser gets a live token from `GET /api/live-token` (apps/web) and passes it in `io(url, { auth: { token } })`. The server verifies it in `io.use(...)` and sets `socket.data.userId`. Expired token → `connect_error` with `TOKEN_EXPIRED`; the client fetches a new one and reconnects.

## Adding an event (checklist)
1. Schema in `packages/protocol` (+ export the type, + add to the typed event map).
2. Handler in `apps/realtime/src/handlers/<domain>.ts`: parse → auth/membership check → rate limit → pure logic → atomic Redis write → emit.
3. Client hook in `apps/web` that sends with ack and handles every error code.
4. Tests: valid, malformed, unauthorised (not a player), duplicate id, stale `ply`.
5. Add a row to `references/events.md`.

Folder-level procedure: `apps/realtime/.claude/skills/add-socket-event`.

## References
- Event table: `references/events.md`
- Reconnect and resync: `references/reconnect.md`
- Hardening (origin, limits, sizes, TLS): `references/security.md`
