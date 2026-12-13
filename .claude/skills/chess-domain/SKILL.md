---
name: chess-domain
description: Use when writing or reviewing code that applies chess rules or notation - move legality, FEN/SAN/UCI/PGN parsing or writing, ply and move numbers, game-ending conditions (checkmate, stalemate, repetition, 50/75-move, insufficient material, timeout vs insufficient material), castling, en passant or promotion. Mostly for packages/chess-core.
---

# Chess domain

`packages/chess-core` wraps `chess.js` (BSD-2) and adds what it lacks: clocks (see `time-controls`), "can this side still mate?" for timeouts, and helpers for PGN with clock and eval comments.

## Core rules for our code
- **Rebuild from moves, not FEN.** Repetition and the 50-move counter need history. A live game is the initial FEN plus the list of UCI moves; `chess-core` replays them.
- **Store UCI, show SAN.** UCI (`e2e4`, `e7e8q`) is what the server receives and stores; SAN (`e4`, `exd8=Q+`) is for people and PGN.
- **Ply is 0-based half-moves; moveNumber is 1-based full moves.** `moveNumber = Math.floor(ply / 2) + 1` when the game starts with White to move. For a custom FEN, use the FEN's full-move field and side to move.
- **Colours are `'w' | 'b'`.** Results are `'1-0' | '0-1' | '1/2-1/2' | '*'`.
- **Termination is separate from result.** `termination` (exact codes from `docs/features/04-live-game.md`): `checkmate | resign | timeout | timeout_vs_insufficient | stalemate | insufficient | repetition | fifty_moves | agreement | abandoned | aborted`.

## API shape (target)

```ts
export type Colour = 'w' | 'b';
export interface Position { fen: string; history: string[] /* uci */ }
export function applyMove(pos: Position, uci: string): { ok: true; pos: Position; san: string } | { ok: false; code: 'ILLEGAL_MOVE' | 'NOT_YOUR_TURN' | 'GAME_OVER' };
export function gameStatus(pos: Position): { over: false } | { over: true; result: Result; termination: Termination };
export function canStillMate(fen: string, side: Colour): boolean; // for timeouts
```

## Where the details are
- Notation (FEN, SAN, UCI, PGN, `[%clk]`, `[%eval]`): `references/notation.md`
- How games end, incl. the exact timeout rule: `references/end-conditions.md`
- Tricky rules with test FENs: `references/edge-cases/castling-rights.md`, `references/edge-cases/en-passant.md`, `references/edge-cases/promotion.md`

## Before you finish
- Every rule branch has a test FEN from the references.
- Draw rules that are automatic online vs claimable over the board are decided in `end-conditions.md` - don't invent new ones.
