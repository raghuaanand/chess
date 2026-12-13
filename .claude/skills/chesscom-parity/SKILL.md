---
name: chesscom-parity
description: Use when a spec, test or code relies on how Chess.com behaves - time-control presets, sign-up levels and starting ratings, provisional rules, abort and disconnect timers, draw-offer limits, challenge expiry, review classifications or accuracy - or when a value is marked "(verify)". Explains how to research it and record the answer in docs/research/chesscom-parity.md.
---

# Chess.com parity research

We copy Chess.com's **behaviour and rules**, never its brand, art, sounds, text or layouts. Many numbers in our specs are marked **(verify)**; each has a numbered row in `docs/research/chesscom-parity.md`.

## How to research one item
1. Find its row (or add one: number, behaviour, our current default, spec, where to check, status).
2. Look in this order:
   1. Chess.com's official help centre (support.chess.com) and official Chess.com blog/news posts.
   2. Lichess documentation or source code (github.com/lichess-org) - as a documented fallback, not as Chess.com's answer.
   3. Manual observation by the owner (play a game and watch). Ask the owner; don't pretend.
3. Record: the value, the **source URL**, the **date** checked, and status `confirmed` / `differs` / `lichess-fallback` / `unverified` (the statuses used in that file).
4. If the value changes: update the config default, the spec, the skill that quotes it, and the tests - in one change.

## Rules
- Never scrape in bulk, never call Chess.com's private or undocumented APIs, never log in to Chess.com on the user's behalf.
- Automated fetches of support.chess.com returned HTTP 403 (2026-12-13). Don't retry in a loop - mark the item for manual check by the owner.
- Never copy text from Chess.com pages into our UI; write our own wording.
- Unknown after research → keep the documented Lichess behaviour (or our default), keep `(verify)`, and keep it configurable.

The `parity-researcher` agent runs this procedure for a batch of items.
