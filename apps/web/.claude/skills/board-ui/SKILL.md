---
name: board-ui
description: Build or change the chessboard UI in apps/web, covering react-chessboard wiring, optimistic moves and rollback, premoves, promotion picker, highlights, sounds, clocks beside the board and the move list. Use for any work on the live game screen, review board or practice board.
---

# Board UI

One board component family is used by the live game, review and practice screens. The store owns state; the board only renders it.

## Wiring
1. The Zustand game store holds `{ initialFen, moves (uci[]), pending?: uci, premove?: uci, orientation, lastMove, ply }`. The board gets `position = fenFrom(store)` and never keeps its own position state.
2. On drop/click-move:
   - Check locally with `chess-core` `tryMove` (instant feedback for illegal drops).
   - If it is the player's turn: set `pending`, emit `game:move { gameId, moveId, ply, uci, clientThinkMs, premove }`, play the move sound.
   - If not: store as `premove` (highlight it); send it the moment the opponent's move arrives, if still legal.
3. On the `game:move` ack: `{ ok: true }` → clear `pending` (the `game:moved` fact brings clocks and `ply`). `{ ok: false, code }` (`ILLEGAL_MOVE`, `NOT_YOUR_TURN`, `STALE_PLY`, `GAME_OVER`) → roll back, shake animation, error toast; on `STALE_PLY` re-sync with `game:join`.
4. On `game:moved` from the opponent: apply, play sound (capture/check variants), then try the premove.
5. On (re)connect or desync: send `game:join { gameId }` and replace the store entirely with the ack's full state.

## Promotion
Detect pawn to last rank before sending. Open our picker (queen first; keyboard Q/R/B/N), then send UCI with the piece letter. Premove promotions default to queen unless the user set otherwise.

## Highlights (tokens from `packages/ui/src/theme/board.ts`)
Last move · check (king square) · selected square · legal-move dots and capture rings · premove · review arrows (best move) · classification badge on the destination square in review.

## Clocks and players
`PlayerStrip` above and below the board: avatar, name, rating (with "?" if provisional), clock. Display time = snapshot.remainingMs − (performance.now() − snapshotReceivedAt) for the side to move only. Low-time (< 10 s live) styling + optional tick sound. Recompute on `visibilitychange`.

## Move list
SAN pairs by move number; current ply highlighted; click or ←/→ to browse history (browsing never changes the live position sent to the server); "back to live" button.

## Accessibility
- Keyboard move input: type SAN or UCI in a text box; arrows navigate squares; Enter to pick/drop.
- Screen readers: announce opponent moves ("Knight takes e5, check") and low time via a polite live region.

## Do not
- Do not use chessground (GPL-3) or any site's piece images; pieces come from `packages/ui/assets/pieces`.
- Do not render eval bars or win % unless the server's visibility flag allows it.

See `references/edge-cases.md`.
