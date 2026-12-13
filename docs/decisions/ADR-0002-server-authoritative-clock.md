# ADR-0002 · Server-authoritative clock with capped lag compensation

**Status:** Accepted (2026-12-13)

## Context
Bullet games are decided by tenths of a second. If browsers decide clocks, cheaters can freeze them; if the server charges network delay to players, people on slow connections lose on time unfairly.

## Decision
- The server stores `remainingMs` per side and `turnStartedAt` (server ms). Nothing else is authoritative.
- On each move, charge `serverGap − lagCredit`. Lag credit = `serverGap − clientThinkMs`, clamped to [0, 500 ms] per move and limited by a per-player quota (2,000 ms, refilling 100 ms per move). Details in spec 03.
- A flag timer on the game's owner instance ends the game when time runs out, re-reading Redis under the game lock first. Grace window 100 ms.
- The browser runs a display-only clock, corrected by every server message and a `game:clock` sync every 10 s.
- All clock maths lives in `packages/chess-core/src/clock/` as pure functions with the current time passed in.

## Consequences
- Clocks behave the same on every instance and after a crash (state in Redis).
- A player lying about think time gains at most 500 ms per move and 2 s overall; this is logged for fair-play checks.
- We must test clock fairness under jitter (k6 + Toxiproxy in Phase 7).

## Alternatives considered
- **Client clocks with server checks** (trust but verify): simpler, but easy to abuse.
- **No lag compensation:** simple and fair-looking, but punishes players far from the server.
- **Lichess-style quota only:** close to ours; we add the per-move cap for simplicity.
