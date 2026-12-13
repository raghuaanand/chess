# Chess platform: build plan

> Status (2026-12-13): Phases 0–4 and 6 built and tested end to end; Phase 5 (win probability) v2 trained and live (meets log-loss/Brier and ±3-point calibration targets; per-time-control calibration still to improve); Phase 7 (hardening) not started. Branch `platform-rebuild`. The old 100xdevs demo was removed from this branch; it is still in `main`'s history (commit `605c119`).
> Product details live in `docs/features/`. Architecture in `docs/architecture.md`. Decisions in `docs/decisions/`.

## 1. What we are building

An online chess site where people:

1. **Sign up and get a fair starting rating.** They pick their level at sign-up and get a starting rating from it. The rating is *provisional* until they finish 5 rated games in that category, and moves fast while provisional.
2. **Play friends who are online, one on one.** Search a player or open their profile, send a challenge (time control, colour, rated or casual). It pops up on the friend's screen; they accept and the game starts for both.
3. **Play with Chess.com-style time controls.** Bullet, blitz, rapid and daily presets with increment, plus custom. The server keeps the official clock.
4. **See a live win probability.** White / draw / black percentages that update after every move. They come from engine evaluation, both ratings and the time left on each clock.
5. **Review every finished game.** Move classifications (Brilliant … Blunder), accuracy %, eval graph, key moments, best lines, and "retry this mistake".
6. **Practise in the Practice Arena.** Start from any position or any move of any game, including real master and player games, then play on against the computer at a chosen strength. Or replay a real game as one side and take over at any point.

"Like Chess.com" means the same *behaviour and rules* (clocks, abort, ratings, review categories). It does **not** mean copying Chess.com's name, brand, art, sounds or page designs. We build our own look (see `docs/design/DESIGN.md`).

## 2. Stack (decided; see ADR-0001)

| Part | Choice | Why |
|---|---|---|
| Repo | pnpm workspaces + Turborepo, Node 24 LTS, TypeScript `strict` | One language end to end, shared types |
| Web app | Next.js (App Router) + React, Tailwind CSS v4, shadcn/ui, Motion | Fast UI work, server rendering for profiles and review pages |
| Board | `react-chessboard` (MIT) on top of `chess.js` (BSD-2) | Licences allow a closed-source product; chessground is GPL-3 |
| Live server | Node + Socket.IO, Redis adapter | Rooms, reconnection and acknowledgements built in; scales across instances |
| Engine / analysis | Stockfish (native binary, UCI) in a BullMQ worker | Strongest free engine; runs on our servers (see ADR-0003 on GPL) |
| Database | PostgreSQL + Prisma | Users, games, moves, ratings, reviews |
| Hot state | Redis (or Valkey) | Live games, clocks, presence, invites, queues, pub/sub |
| Auth | Better Auth (email + Google), short-lived token for the live server | Self-hosted, Prisma adapter |
| Win-probability model | Trained in Python (`tools/winprob-training`), shipped as JSON, run in TypeScript (`packages/winprob`) | Same model on server and browser; no Python in production |
| Tests | Vitest, Playwright, k6 | Unit, end-to-end, load |

## 3. Repo layout (target)

```
apps/
  web/            Next.js site: pages, REST route handlers, auth
  realtime/       Socket.IO server: presence, challenges, games, clocks
  analysis/       Worker: Stockfish, live evals, game reviews
packages/
  chess-core/     Rules wrapper, time controls, clock maths, PGN/FEN helpers
  protocol/       Zod schemas for every socket event and REST payload
  rating/         Glicko rating maths, onboarding levels, provisional rules
  winprob/        Win-probability model runtime (pure TS)
  review/         Move classification, accuracy, key moments
  db/             Prisma schema, migrations, seed
  ui/             Design tokens + shared components
  config/         tsconfig / eslint / tailwind presets
tools/
  winprob-training/  Python: build dataset, train, calibrate, export model
docs/             Specs, architecture, decisions, design
.claude/          Agents, skills, settings for Claude Code
```

Each `apps/*`, `packages/*` and `tools/*` folder has its own `CLAUDE.md`. Several also have their own `.claude/skills/`.

## 4. Phases

Each phase ends with something a person can use, plus tests. Phases 0 to 3 are the minimum to launch with friends.

### Phase 0: Foundations (1 week)
- Monorepo scaffold, CI (lint, typecheck, test), Docker Compose for Postgres + Redis + Stockfish.
- `packages/chess-core`, `packages/protocol` skeletons with tests.
- Prisma schema v1: User, Profile, Rating, Friendship, Challenge, Game, Move, Review.
- Design tokens and app shell (nav, theme, board component on a dummy position).
- **Done when:** `pnpm dev` runs all three apps; CI is green; the board renders and moves pieces locally.

### Phase 1: Accounts, profiles, onboarding rating (1 week)
- Sign up / log in (email + Google), username rules, profile page.
- Onboarding: "What's your level?" → starting rating per category, marked provisional.
- Player search (by username, prefix, case-insensitive) and friends (add / accept / remove).
- **Done when:** two new users can find each other, become friends and see each other's ratings.

### Phase 2: Presence, challenges, live play (2–3 weeks): the core
- Presence: online / in game / offline, shown on friends list, search results and profiles.
- Challenge flow: from profile or friends list → pick time control, colour, rated/casual → recipient gets a pop-up anywhere on the site → accept / decline / expire → both are sent into the game.
- Live game: server checks every move, server-authoritative clock with increment and lag compensation, premoves, draw offer, resign, abort window, disconnect grace and claim-win, timeout vs insufficient material, threefold, 50-move, stalemate.
- Rematch; game saved to Postgres as PGN + per-move clock times.
- **Done when:** two browsers on different networks can play a full 3|2 game, including a disconnect and reconnect, and the result and clocks match on both sides.

### Phase 3: Ratings (1 week)
- Glicko update after each rated game, per category (bullet / blitz / rapid / daily).
- Provisional until 5 rated games in that category; then the provisional mark is removed and the rating moves normally.
- Rating history chart on the profile; rating shown in challenges and in game.
- **Done when:** rating changes match the reference maths in tests, and provisional players gain or lose more per game than established players.

### Phase 4: Game review (2 weeks)
- Analysis worker: Stockfish analysis of every move (multi-PV for "best move" and "only move" checks).
- Classifications, accuracy %, eval graph, key moments, best line, "retry mistake", opening name (from an open ECO dataset).
- Review page opens straight after the game; results cached per game.
- **Done when:** a finished game shows a full review in under ~20 s at the target depth, and classifications match the test fixture games.

### Phase 5: Live win probability (2–3 weeks, runs alongside Phase 4)
- v1 (ship fast): engine WDL / centipawns → win % using the Lichess curve, plus a simple clock adjustment.
- v2 (accurate): model trained on millions of real games with clocks and ratings (Lichess open database, CC0). It predicts win / draw / loss from eval, ratings, time left, increment, phase and material, and is calibrated so that "70 %" really means 70 %.
- Shown as a bar + percentages that update after every move and as clocks run down.
- **Done when:** on a held-out test set, v2 beats v1 on log-loss and Brier score, and its calibration curve stays within ±3 points in every 10 % bucket.

### Phase 6: Practice Arena (2 weeks)
- Start from: the start position, a FEN, a pasted PGN at any move, an opening, any of your own games, or a real game from the game library.
- Play against the computer at a chosen strength (rating-like levels, using engine skill and limited search; optionally a human-like engine).
- "Play the game as…": replay a real game as one side; the opponent plays the real moves until you differ, then the computer takes over at that player's level.
- Game library: master games and Lichess open-database games, searchable by player, opening and year.
- **Done when:** a user can paste a PGN, jump to move 23, and play it out against a 1500-level computer, then review that game.

### Phase 7: Hardening and launch (ongoing)
- Load test (k6): 5k concurrent games per realtime node target; clock fairness under 200 ms jitter.
- Fair play basics: engine-use statistics (accuracy vs rating), rate limits, reporting.
- Monitoring, backups, Docker deploy, privacy and terms pages.

## 5. Product decisions (owner approved 2026-12-13)

1. **Win probability during your own game.** It works like an engine hint, so it is **never shown to players of a rated game in progress**. It is shown to spectators, in review and in practice. In friend games both players can switch it on together before the game starts, and that game is then **unrated**. Exact rules: `docs/features/05-win-probability.md`.
2. **Starting ratings for each sign-up level.** Use the defaults (New to chess 400, Beginner 800, Intermediate 1200, Advanced 1600). They live in config (`packages/rating`), so they can change later without a migration. Provisional until 5 rated games in a category (fixed rule).
3. **Mobile app.** Responsive web app first; a native app after Phase 6.
4. **Coach explanations in review.** Not in the first build. Revisit after Phase 4.
5. **Open-source tools.** Any open-source tool or engine may be used, within root `CLAUDE.md` rule 7. Stockfish runs only on our servers as a separate process.

## 6. How we work (summary; details in `CLAUDE.md`)

- Every feature starts from its spec in `docs/features/`, then a change to `packages/protocol`, then tests, then code.
- Rules, clocks, ratings, win % and review maths live in **pure packages** with no I/O, so they can be tested to the last decimal.
- The server is the only source of truth for moves, clocks and results. The browser only shows and predicts.
- Use the `feature-workflow` skill and the agents in `.claude/agents/` (see `.claude/agents/README.md`).
