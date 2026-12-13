# En passant - edge cases and test positions

Rules: a pawn that just moved two squares can be captured by an enemy pawn on an adjacent file of the same rank, as if it had moved one square, **only on the very next move**.

| # | FEN | Expectation |
|---|---|---|
| E1 | `4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2` | `e5d6` legal, removes the pawn on d5 |
| E2 | same as E1, White plays `e1e2`, Black plays `e8e7`, White to move | `e5d6` now illegal: the chance has passed |
| E3 | `8/8/8/K2pP2r/8/8/8/4k3 w - d6 0 1` | `e5d6` **illegal**: both pawns leave rank 5 and the rook on h5 would check the king on a5 |
| E4 | `4k3/8/8/3pP3/4K3/8/8/8 w - d6 0 1` | White is in check from the pawn on d5; `e5d6` is legal because it removes the checking pawn |

Repetition note: two positions that look the same are **different** for repetition if en passant was possible in one and not the other. Use position keys that include the ep square only when an ep capture is actually legal.
