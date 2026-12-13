# CLAUDE.md: chess platform

An online chess site: play friends live, Chess.com-style clocks and ratings, live win probability, post-game review, and a Practice Arena. The plan is in `PLAN.md`; read it before starting any feature.

## Where things are

| Need | Look in |
|---|---|
| What a feature must do | `docs/features/NN-*.md` (the spec is the source of truth) |
| How the system fits together | `docs/architecture.md` |
| Why something was chosen | `docs/decisions/ADR-*.md` |
| Look and feel, tokens, components | `docs/design/DESIGN.md` |
| Chess.com behaviours still to confirm | `docs/research/chesscom-parity.md` |
| Rules for one app or package | that folder's own `CLAUDE.md` |
| Step-by-step how-tos | `.claude/skills/*/SKILL.md` (and `apps/*/.claude/skills/`, `packages/*/.claude/skills/`) |
| Specialist helpers | `.claude/agents/` (index: `.claude/agents/README.md`) |

## Repo layout

```
apps/web         Next.js site (pages, REST route handlers, auth)
apps/realtime    Socket.IO server (presence, challenges, games, clocks)
apps/analysis    BullMQ worker running Stockfish (live evals, reviews)
packages/chess-core  rules wrapper, time controls, clock maths, PGN/FEN
packages/protocol    zod schemas for every socket event + REST payload
packages/rating      Glicko maths, onboarding levels, provisional rules
packages/winprob     win-probability model runtime (pure TS)
packages/review      move classification, accuracy, key moments
packages/db          Prisma schema, migrations, seed
packages/ui          design tokens + shared components
tools/winprob-training  Python pipeline that trains the win-prob model
```

## Commands

```bash
pnpm install
docker compose up -d          # postgres, redis, stockfish
pnpm dev                      # all apps via turbo
pnpm test                     # vitest across the repo
pnpm test --filter @chess/chess-core
pnpm typecheck && pnpm lint
pnpm e2e                      # playwright (needs `pnpm dev` running)
pnpm db:migrate               # prisma migrate dev
```

These are the target commands. Phase 0 creates them; until then, there is no code to run.

## Rules that are never broken

1. **The server decides.** Move legality, clocks, results and ratings are decided in `apps/realtime` / `apps/analysis` only. The browser shows and predicts (optimistic moves, local clock ticking) and always accepts the server's correction.
2. **Domain maths stays pure.** `chess-core`, `rating`, `winprob` and `review` do no I/O, read no clock (`Date.now()` is passed in), and have no randomness without an injected seed. Every function there has unit tests with exact expected numbers.
3. **One schema per message.** Every socket event and REST body is a zod schema in `packages/protocol`, parsed on both sides. Add the schema first, then the handler. Never send an untyped object.
4. **Time is server time in milliseconds.** Clocks are stored as `remainingMs` plus a `turnStartedAt` server timestamp. Never store "seconds left" that a timer counts down.
5. **Chess.com parity, not copying.** Copy *behaviour and rules*. Never copy Chess.com's name, logo, piece art, sounds, text or page layouts, and never call their private APIs. When unsure about a Chess.com behaviour, mark it in `docs/research/chesscom-parity.md` and pick the Lichess-documented behaviour as the fallback.
6. **No engine help in rated play.** Live evaluation or win % is never sent to a player of a rated game in progress. See `docs/features/05-win-probability.md` for the exact visibility rules.
7. **Licences.** Only MIT/BSD/Apache/ISC/CC0 code and assets in shipped client code. Stockfish (GPL-3) runs only as a separate process on our servers. If we ever ship it to browsers as WASM, follow ADR-0003. Ask before adding any GPL/AGPL dependency.
8. **Secrets.** Never read, print or commit `.env*` files or tokens. Use `.env.example` for names only.

## Code style

- TypeScript strict, ESM, no `any` (use `unknown` + zod). Named exports. Files `kebab-case.ts`, React components `PascalCase.tsx`.
- Errors at boundaries become typed results (`{ ok: false, code }`), never thrown strings. Error codes live in `packages/protocol`.
- Names from chess: use `fen`, `san`, `uci`, `ply` (half-move, 0-based), `moveNumber` (full move, 1-based). Colours are `'w' | 'b'`.
- Ratings, centipawns and ms are integers. Probabilities are floats in [0, 1] in code and shown as whole percents in the UI.
- Prefer small files (< 300 lines). Tests sit next to code as `*.test.ts`.

## How to build a feature

Use the `feature-workflow` skill. In short:
1. Read the spec in `docs/features/`. If it is missing or vague, update the spec first and ask the owner about real product choices.
2. Add or change zod schemas in `packages/protocol`.
3. Write failing tests in the pure package, then make them pass.
4. Wire up the server, then the UI.
5. Run `pnpm typecheck && pnpm lint && pnpm test`. For game-flow changes also run the Playwright two-player test.
6. Ask the `code-reviewer` agent to review (the `security-auditor` agent too if auth, sockets or payments are touched).

## Which agent for what

| Task | Agent |
|---|---|
| Plan a feature across packages, write an ADR | `architect` |
| Rules, notation, time controls, clock maths | `chess-rules-engineer` |
| Socket events, presence, challenges, game rooms, reconnect | `realtime-engineer` |
| Glicko, onboarding, provisional | `rating-engineer` |
| Stockfish, analysis queue, review classifications | `engine-analysis-engineer` |
| Win-probability model, data, calibration | `winprob-scientist` |
| Pages, board UI, state, accessibility | `frontend-engineer` |
| Visual design, tokens, components, motion | `ui-designer` |
| Prisma schema, migrations, queries | `db-engineer` |
| Tests (unit, e2e, fixtures) | `test-engineer` |
| Review a change | `code-reviewer` |
| Auth, sockets, abuse, fair play | `security-auditor` |
| Load and clock-fairness tests | `load-tester` |
| "How does Chess.com do X?" | `parity-researcher` |

## Gotchas

- `chess.js` threefold and 50-move checks need the full history: rebuild games from the move list, not from a FEN.
- Running out of time is a **draw**, not a loss, when the opponent has no way to checkmate (`chess-core` has `canStillMate`). Don't use plain insufficient-material for this.
- Increment is added to the mover's clock **after** their move. How clocks behave before each side's first move is a parity item to confirm; follow the `time-controls` skill, which keeps it configurable.
- Stockfish scores are from the side to move. Convert to White's point of view before storing.
- Socket.IO rooms are per instance. Cross-instance messages go through the Redis adapter; game state lives in Redis, never only in memory.
