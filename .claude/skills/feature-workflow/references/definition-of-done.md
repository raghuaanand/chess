# Definition of done

A feature is done only when every line below is true.

## Behaviour
- [ ] Matches its spec in `docs/features/`; the spec was updated if behaviour changed.
- [ ] Every `(verify)` value it relies on is either confirmed in `docs/research/chesscom-parity.md` or listed there as open.
- [ ] Works for both colours, after a page reload, and after a reconnect (if live).

## Code
- [ ] Maths/rules live in a pure package, with no I/O, no wall clock, no unseeded randomness.
- [ ] All inputs crossing a boundary (socket, REST, queue job, DB JSON column) are parsed with a `packages/protocol` schema.
- [ ] No `any`; errors are typed results with codes from `packages/protocol`.
- [ ] Redis and Postgres writes that must happen together are atomic (Lua/`MULTI`, Prisma `$transaction`).

## Tests
- [ ] Unit tests with exact expected values for every branch of the pure code.
- [ ] Server handler tests for the bad inputs: wrong turn, wrong game, expired token, duplicate message.
- [ ] Game-flow changes: Playwright two-player test passes (`testing-strategy/references/e2e-two-players.md`).
- [ ] Timing-sensitive code tested with fake timers and injected `now`.

## Quality
- [ ] `pnpm typecheck && pnpm lint && pnpm test` green.
- [ ] `code-reviewer` agent run; `security-auditor` too if auth/sockets/input touched.
- [ ] UI: keyboard reachable, visible focus, colour is never the only signal, works at 360 px wide.
- [ ] No secrets, no `.env` contents, no new GPL/AGPL dependency (see `CLAUDE.md` rule 7).
