---
name: testing-strategy
description: Use when writing or fixing tests - Vitest unit tests for pure packages, socket handler tests, Playwright end-to-end tests with two players, PGN/FEN fixtures, fake timers for clocks, or k6 load tests for the realtime server. Also when deciding what level of test a change needs.
---

# Testing strategy

| Level | Tool | Where | What |
|---|---|---|---|
| Unit | Vitest | next to code, `*.test.ts` | pure packages: exact numbers, every rule branch |
| Handler | Vitest + real Redis (Docker) + `socket.io-client` | `apps/realtime/test/` | auth, membership, idempotency, ordering, races |
| Worker | Vitest + real Stockfish binary | `apps/analysis/test/` | parsing, POV conversion, timeouts (small depth) |
| E2E | Playwright, 2 browser contexts | `apps/web/e2e/` | full game flows |
| Load | k6 (WebSocket) | `tools/load/` | concurrency, clock fairness under jitter |

## Rules
- Spec acceptance tests (Given / When / Then in `docs/features/*`) become tests **one-to-one**, named after the spec number: `spec04-t5 claim win after 60 s`.
- Time: inject `now`; in handler tests use `vi.useFakeTimers()` and advance explicitly. No `sleep`.
- Randomness: seeded.
- No mocking of `chess.js` or our pure packages - they are fast; use them.
- A bug fix starts with a failing test.

## References
- Unit patterns: `references/unit.md`
- Two-player Playwright: `references/e2e-two-players.md`
- Fixtures layout and known positions: `references/fixtures.md`
- k6 socket load scenario: `references/load.md`
