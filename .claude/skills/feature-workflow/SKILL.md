---
name: feature-workflow
description: Use when starting, planning or finishing any feature or behaviour change in the chess platform (new screen, socket event, rule, rating, review or practice change). Gives the fixed order spec → protocol → pure-package tests → server → UI → checks → review, and the definition of done.
---

# Feature workflow

Every change follows the same order. Skipping a step is how clocks drift, ratings go wrong and the browser and server disagree.

## The order

1. **Spec first.** Open the matching `docs/features/NN-*.md`.
   - If the behaviour is not written down, write it there first (inputs, outputs, edge cases, what the user sees).
   - If it depends on how Chess.com behaves and the spec says `(verify)`, use the `chesscom-parity` skill.
   - Real product choices (what users see, rated vs casual, money) go to the owner. Don't guess.
2. **Decide where code goes.** Use the table in `CLAUDE.md`. Maths and rules go in a pure package (`chess-core`, `rating`, `winprob`, `review`); I/O goes in `apps/*`. If more than two packages change, ask the `architect` agent for a short plan or ADR.
3. **Protocol.** Add or change zod schemas in `packages/protocol` (socket events: see the `realtime-protocol` skill). Export the inferred types. Bump nothing silently: if a payload changes shape, update both server and client in the same change.
4. **Tests first in the pure package.** Write failing Vitest tests with exact numbers (centipawns, ms, rating points). Use fixtures from `testing-strategy/references/fixtures.md`.
5. **Implement the pure code** until tests pass. No `Date.now()`, no `Math.random()`, no network, no DB.
6. **Server.** Wire into `apps/realtime` or `apps/analysis` or `apps/web` route handlers. Parse every input with the protocol schema. Write Redis/Postgres changes atomically.
7. **UI.** Build in `apps/web` with tokens from the `design-system` skill. Optimistic display is fine; the server's answer always wins.
8. **Checks.** `pnpm typecheck && pnpm lint && pnpm test`. Game-flow change → also `pnpm e2e` (two-player test). Clock or socket change → consider the k6 scenario.
9. **Review.** Ask the `code-reviewer` agent. Add `security-auditor` if auth, sockets, rate limits or user input are touched. Fix what they find.
10. **Docs.** Update the spec, the folder `CLAUDE.md` if a rule changed, and `PLAN.md` phase status.

## Definition of done
See `references/definition-of-done.md`. PR text template and checklist: `references/pr-checklist.md`.

## Shortcuts that are not allowed
- Logic in a React component or a socket handler that belongs in a pure package.
- A socket event without a zod schema.
- A test that only checks "does not throw".
- Changing a Chess.com-parity number without updating `docs/research/chesscom-parity.md`.
