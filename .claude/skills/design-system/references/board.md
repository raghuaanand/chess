# Board component

`Board` in `apps/web` wraps `react-chessboard` (MIT) - check its current API at the version we pin; keep our props stable so the library can be swapped.

## Props (ours)
```ts
interface BoardProps {
  fen: string; orientation: 'w' | 'b';
  movable: 'w' | 'b' | 'none';                  // whose pieces the user may move
  legalMoves: (from: Square) => Square[];       // from chess-core, for dots
  onMove: (uci: string) => void;                // already validated locally; server confirms
  premove?: { enabled: boolean; onPremove: (uci: string | null) => void };
  lastMove?: [Square, Square]; check?: Square;
  arrows?: Arrow[];                             // review best move, user-drawn
  coordinates: 'inside' | 'outside' | 'none';
  animationMs: number;                          // 0 when reduced motion or setting "none"
}
```

## Behaviour
- **Drag and drop** and **click-click** (tap-tap on touch) both work. Clicking an own piece selects it (`--hl-selected`) and shows dots (`--legal-dot`, ring for captures).
- **Promotion:** dropping on the last rank opens a 4-piece picker over the square; Escape cancels. Settings: "always queen" (off), "auto-queen premoves" (on).
- **Premove:** on the opponent's turn, moving a piece queues one premove (`--hl-premove`). It is sent as `game:move { premove: true }` when the opponent's move arrives; dropped quietly if illegal. Right-click or Esc cancels.
- **Right-click drag** draws arrows; right-click a square marks it; left-click clears.
- **Highlights:** last move (`--hl-last-move`), check (`--hl-check` radial on the king).
- **Flip** button and keyboard `f`.
- **Coordinates** inside the board edge by default.
- **Optimistic move:** show the move at once; if the server rejects (`ILLEGAL_MOVE`, `STALE_PLY`), snap back to the server state.
- **Keyboard (DESIGN.md §8):** focusable board, arrow-key square cursor, Enter/Space select and drop, plus a "Type move" box (SAN or UCI).
- **Screen readers:** live region announces moves in words.
- Size: square, the smaller of width and available height; min 320 px.

## Pieces and sounds
Openly licensed piece set only (record the licence in `apps/web/public/pieces/LICENSE`). Never the old repo's PNG/WAV files, never Chess.com's.
