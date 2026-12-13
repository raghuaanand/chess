# Chess

An online chess platform: play friends live with Chess.com-style clocks and ratings, see a live win probability, review every game, and practise from any position against the computer.

Start with [`PLAN.md`](PLAN.md) (what and why), [`CLAUDE.md`](CLAUDE.md) (rules and map) and [`docs/`](docs/) (specs, architecture, decisions, design).

## Run it locally

Needs Node 24+, pnpm, Docker, and `zstd` (only for importing game data).

```bash
pnpm install
cp .env.example .env          # then fill in LIVE_TOKEN_SECRET and BETTER_AUTH_SECRET (openssl rand -hex 32)
docker compose up -d          # Postgres on :5433, Redis on :6380
pnpm db:migrate               # create the tables
pnpm build

# Stockfish 19 for analysis (see apps/analysis/CLAUDE.md), placed at bin/stockfish

# Three terminals:
pnpm --filter @chess/realtime start     # live game server, :4000
pnpm --filter @chess/analysis start     # engine worker
pnpm --filter @chess/web start          # website, http://localhost:3000
```

Optional data:
- Opening names (for "Book" moves): download the CC0 TSVs (see `packages/db/scripts/import-openings.ts`) and run `pnpm --filter @chess/db import:openings`.
- Practice library: `pnpm --filter @chess/db import:library <lichess .pgn.zst>` (Lichess open database, CC0).

The repo `.env` always wins over machine-wide `DATABASE_URL` / `REDIS_URL` variables (`@chess/env`). For local dev without an email service, keep `RATED_REQUIRES_VERIFIED_EMAIL=false`.

## Checks

```bash
pnpm typecheck && pnpm lint && pnpm test
pnpm --filter @chess/analysis test:engine     # needs bin/stockfish
pnpm e2e                                      # Playwright two-player game (apps must be running)
```

The original 100xdevs demo code is preserved in the history of `main` (commit `605c119`).
