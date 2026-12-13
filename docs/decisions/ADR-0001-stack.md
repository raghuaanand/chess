# ADR-0001 · Technology stack

**Status:** Accepted (2026-12-13)

## Context
The repo held the 2024 100xdevs teaching demo (Vite + Express + raw `ws` + Prisma, npm and yarn mixed, an Expo app). It kept games in one server's memory, had no reliable clock, no ratings maths, no review, and its dependencies are two years old. The new product needs live play across several server instances, a fair clock, background engine work and a polished UI.

## Decision
| Area | Choice |
|---|---|
| Monorepo | pnpm workspaces + Turborepo; Node 24 LTS; TypeScript strict, ESM |
| Web | Next.js App Router + React; Tailwind CSS v4; shadcn/ui; Motion; TanStack Query for server data; Zustand for live game client state |
| Board | `react-chessboard` (MIT) with our own styling; `chess.js` (BSD-2) for rules on both sides |
| Realtime | Socket.IO 4 with `@socket.io/redis-adapter`; separate Node app `apps/realtime` |
| Validation | zod schemas in `packages/protocol`, used by all apps |
| Auth | Better Auth (email + Google) with Prisma adapter; JWT live token for realtime |
| Data | PostgreSQL + Prisma; Redis (or Valkey) for hot state, presence, locks, BullMQ |
| Engine | Stockfish native binary over UCI in `apps/analysis` (see ADR-0003) |
| Model training | Python (uv, polars, LightGBM) in `tools/winprob-training`; model shipped as JSON |
| Testing | Vitest, Playwright, k6 |

The old code is removed on the `platform-rebuild` branch (still in history at `605c119`). Nothing is reused, including the piece images and sounds, whose licence is unknown.

## Consequences
- One language (TypeScript) across the product; Python only offline.
- Socket.IO adds some per-message overhead compared with raw `ws`/uWebSockets, which is acceptable at our scale. If one node must hold > 20k sockets, revisit (load test in Phase 7).
- Two server processes to deploy (web, realtime) plus workers.

## Alternatives considered
- **Keep and upgrade the old code:** less work up front but would need the game state, clocks and auth redesigned anyway.
- **Raw `ws` / uWebSockets.js:** faster, but we would rebuild rooms, acks, reconnection and multi-node fan-out ourselves.
- **chessground (Lichess board):** excellent, but GPL-3, which would force the web client to be GPL.
- **Managed realtime (Ably, PartyKit/Durable Objects):** attractive per-room model; rejected for v1 to avoid lock-in and keep the clock fully under our control.
- **Drizzle instead of Prisma:** fine choice; Prisma kept for familiarity and Better Auth support.
