# apps/web: Next.js site

The website players use: pages, REST route handlers, sign-in, and the browser side of live games. Root rules in `/CLAUDE.md` apply; this file adds web-specific ones.

## Stack
Next.js (App Router) · React 19 · Tailwind CSS v4 · shadcn/ui via `packages/ui` · Motion · TanStack Query · Zustand (live game store) · Better Auth · `react-chessboard` + `chess.js` · socket.io-client.

## Folder layout (create as you go)
```
app/
  (marketing)/page.tsx            home
  (auth)/login, signup, onboarding/   sign-up level picker → starting rating
  play/page.tsx                   choose time control / challenge a friend
  game/[id]/page.tsx              live game (client board + clocks)
  review/[id]/page.tsx            post-game review
  practice/…                      Practice Arena
  u/[username]/page.tsx           profile, ratings, history, "Challenge" button (/profile/:u redirects here)
  friends/page.tsx                friends + online status + search
  settings/…
  api/…/route.ts                  REST handlers (search, friends, games, reviews, live-token)
components/                       app-specific components (shared ones go in packages/ui)
features/<feature>/               hooks + components per feature (game, challenge, review, practice)
lib/socket/                       single socket provider, typed emit/on helpers from packages/protocol
lib/auth/                         Better Auth client/server helpers
e2e/                              Playwright tests
```

## Rules
- Server Components by default; `"use client"` only for board, clocks, sockets, dialogs and forms.
- One socket connection per tab, created in a provider at the root layout after sign-in, using the live token from `/api/live-token`.
- Every REST body and socket payload is parsed with `packages/protocol` schemas (in route handlers and in the client).
- The challenge pop-up is mounted in the root layout so it appears on every page.
- Live game state lives in a Zustand store fed only by server events. Optimistic moves are marked pending and rolled back on rejection.
- Clock display = last server snapshot + local `performance.now()` delta. Never let it count up; snap to every server update.
- Win %/eval UI renders only when the server marks it visible (`docs/features/05-win-probability.md`).
- Styling only through tokens/Tailwind theme from `packages/ui`. No raw hex values, no Chess.com assets.

## Commands
```bash
pnpm --filter @chess/web dev
pnpm --filter @chess/web test
pnpm --filter @chess/web e2e        # needs pnpm dev + docker compose up
```

## Tests
- Component tests with Vitest + Testing Library next to components.
- Playwright: `e2e/challenge-and-play.spec.ts` uses two browser contexts (two users) to invite, accept, play to mate, check result and open review.

## Gotchas
- Next.js 16 changed APIs (e.g. `params`/`searchParams` are Promises, `middleware` is now `proxy`). Its own docs ship in `node_modules/next/dist/docs/`; read them before relying on memory.
- The owner's shell exports `DATABASE_URL`/`REDIS_URL` for unrelated services. Never let the app use them: the root `.env` must win (see `next.config.ts`).
- `react-chessboard` must be given a FEN from the store, not hold its own state, or premoves and server corrections fight.
- Promotion: open our picker before sending the move; send the move as UCI with the promotion letter.
- Background tabs throttle timers. Recompute clocks from timestamps on `visibilitychange`.
- Next.js caches fetches; live data (presence, ongoing game) must use `cache: 'no-store'` or the socket.

## Skills and agents
- Skills: `add-page`, `board-ui` (in `apps/web/.claude/skills/`), `design-system`, `realtime-protocol`.
- Agents: `frontend-engineer` (owner), `ui-designer`, `test-engineer`.
- Specs: `docs/features/*.md`; design: `docs/design/DESIGN.md`.
