---
name: add-page
description: Add a new page or route to apps/web (Next.js App Router), covering the server/client split, data loading, auth guard, loading/error states, protocol parsing and tests. Use when creating any new screen such as profile, review, practice or settings.
---

# Add a page to apps/web

## Before you start
1. Read the feature spec in `docs/features/` and list the page's states: loading, empty, error, normal, and any live states (reconnecting, game over).
2. Check `docs/design/DESIGN.md` for the layout pattern (game layout, content layout, dialog).
3. Make sure every REST body/response the page needs has a schema in `packages/protocol/src/rest/`.

## Steps
1. **Route folder:** `app/<segment>/page.tsx` (Server Component). Add `loading.tsx` and `error.tsx` next to it. Dynamic segments use `[id]` / `[username]`.
2. **Auth:** pages that need a user call `requireUser()` from `lib/auth/server.ts` at the top; it redirects to `/login?next=…`. Onboarding-incomplete users are redirected to `/onboarding`.
3. **Data:** load on the server with the query helpers from `packages/db` (via a thin server function in `features/<feature>/server.ts`). Parse anything read from `Json` columns with protocol schemas. Use `cache: 'no-store'` / `dynamic = 'force-dynamic'` for live data.
4. **Client parts:** put interactive pieces in `features/<feature>/components/*.tsx` with `"use client"`. Pass plain serialisable props from the server page.
5. **Mutations:** server actions or route handlers in `app/api/<area>/route.ts`. Both validate the body with the protocol schema and return `Result<T>` with typed error codes.
6. **Live updates:** subscribe through the shared socket provider (`lib/socket`) using typed helpers. Never open a second socket.
7. **Metadata:** `generateMetadata` for title/description; profile and review pages get Open Graph data (no private data).
8. **Navigation:** add the link to the nav config in `components/nav/config.ts` if the page is top-level.
9. **Tests:** a component test for each client component's states; a Playwright test if the page is part of a user flow.

## Checklist
- [ ] Works at 360 px wide and on desktop; no horizontal scroll
- [ ] Keyboard reachable; headings in order; focus visible
- [ ] Empty and error states have a clear next action
- [ ] No raw hex colours; uses `packages/ui` components
- [ ] No data leak: emails, hidden presence and live evals for rated players are never rendered

See `references/page-skeleton.md` for a copyable skeleton.
