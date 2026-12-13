# Promotion - edge cases and test positions

Rules: a pawn reaching the last rank must become Q, R, B or N of its own colour (never stays a pawn, never a king).

| # | FEN | Expectation |
|---|---|---|
| P1 | `8/4P3/8/8/8/8/k7/4K3 w - - 0 1` | `e7e8q`, `e7e8r`, `e7e8b`, `e7e8n` all legal; `e7e8` without a piece is **rejected** by the server (code `PROMOTION_REQUIRED`) |
| P2 | `3r4/4P3/8/8/8/8/k7/4K3 w - - 0 1` | `e7d8q` (capture-promotion) legal; SAN `exd8=Q` |
| P3 | `7k/5P2/6K1/8/8/8/8/8 w - - 0 1` | `f7f8q` and `f7f8r` both give mate (`#`); check `gameStatus` ends the game immediately |

UI rules (see `design-system/references/board.md`)
- Dropping a pawn on the last rank opens the promotion picker over the square; Escape cancels the move.
- **Premoves** that promote use Queen by default (setting: "auto-queen premoves" on).
- A setting "always promote to Queen" skips the picker (off by default).
