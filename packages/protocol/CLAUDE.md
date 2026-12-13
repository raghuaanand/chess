# packages/protocol: the shared contract

Zod schemas and TypeScript types for every socket event, every REST body and every queue job. Web, realtime and analysis all import from here. If a message is not defined here, it must not be sent.

## Folder layout
```
src/
  common.ts        ids, Colour, TimeControl, error codes (ErrorCode enum), Result<T>
  presence.ts      presence:heartbeat → presence:update
  challenge.ts     challenge:create / accept / decline / cancel → challenge:received / challenge:updated
  game.ts          game:join, game:move → game:moved, game:clock, game:abort, game:resign,
                   game:draw:offer|accept|decline → game:draw:offered|declined, game:opponent:connection,
                   game:claim-win, game:claim-draw, game:start, game:end,
                   game:rematch:offer|accept|decline → game:rematch:offered|declined
  eval.ts          eval:subscribe / unsubscribe → eval:update (server checks visibility)
  review.ts        review:progress, review:ready
  practice.ts      practice:* events (spec 07)
  rest/            request/response schemas per route (search, friends, games, reviews, live-token)
  jobs/            BullMQ payloads/results (live-eval, review, practice-move)
  events.ts        ClientToServerEvents / ServerToClientEvents maps for socket.io typing
  index.ts
```

## Rules
- Schema first: add/change the schema here before any handler or UI code.
- Event names follow `docs/features/README.md`: client → server events are commands (`game:move`, `game:draw:offer`); server → client events are past-tense facts (`game:moved`, `game:draw:offered`). Every command is acked with `{ ok: true, … } | { ok: false, code }`. Keep the list in sync with the specs, the `realtime-protocol` skill and `apps/realtime/CLAUDE.md`.
- Move commands include a client `moveId` (UUID) and the expected `ply`; other commands carry the id they act on (`gameId`, `challengeId`), so repeats are safe.
- Every server→client game event includes `gameId` and `ply` (spec 04) so clients can drop stale messages and spot gaps.
- Clocks on the wire are flat fields, as in spec 04: `remainingMs: { w, b }`, `sideToMove`, `serverNow` (integer ms).
- Breaking changes: add a new field as optional first; remove old fields only after all apps are deployed (expand/contract).
- Error codes are an enum here; UI text for them lives in `apps/web`.
- No business logic here beyond validation (refinements like "uci looks like a move" are fine).

## Commands
```bash
pnpm --filter @chess/protocol test       # schema round-trip tests
pnpm --filter @chess/protocol build
```

## Skills and agents
`realtime-protocol`, `feature-workflow` · changes reviewed by `architect` or `realtime-engineer`.
