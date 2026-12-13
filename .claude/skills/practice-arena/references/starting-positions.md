# Starting positions

| Source | How | Validation |
|---|---|---|
| Standard start | default | - |
| FEN | paste box | `chess-core.validateFen` (6 fields, one king each, side not to move not in check, pawns not on rank 1/8, castling rights match pieces). Reject with a clear message. |
| PGN at move N | paste or upload PGN → move list → click any move → "Play from here" | parse with chess.js; keep the moves before N as `history` |
| Opening | search the opening list (name or ECO), start at its last move | data from `lichess-org/chess-openings` (CC0) |
| My games | from profile history, click a move → "Play from here" | moves from `Move` table |
| Library game | search library → open → click a move → "Play from here" or "Play as …" | `LibraryGame` |
| Board editor | drag pieces onto an empty board, set side to move and castling | same FEN validation |

URL shape (shareable): `/practice?fen=<urlencoded>` or `/practice?game=<id>&ply=<n>&as=w`.
