# Castling - edge cases and test positions

Rules: king and rook have not moved; squares between them empty; the king is not in check, does not pass through an attacked square, and does not land on one. The rook may pass through an attacked square (queenside: b1/b8 may be attacked).

| # | FEN | Expectation |
|---|---|---|
| C1 | `4kr2/8/8/8/8/8/8/4K2R w K - 0 1` | `e1g1` illegal: f1 attacked by the rook on f8 |
| C2 | `4k3/8/8/8/8/8/8/R3K2r w Q - 0 1` | `e1c1` illegal: White is in check from h1 |
| C3 | `1r2k3/8/8/8/8/8/8/R3K3 w Q - 0 1` | `e1c1` **legal**: only b1 is attacked, the king never crosses it |
| C4 | `r3k2r/8/8/8/8/8/6B1/R3K2R w KQkq - 0 1` | after `g2a8` (Bxa8) castling field becomes `KQk`: capturing a rook on its home square removes that right |
| C5 | `r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1` | after `h1h2` then any Black move then `h2h1`, White has `Q` only: a rook that moved never gets the right back |

Implementation notes
- Rights live in FEN field 3; chess.js updates them. Our job is to test, not reimplement.
- UCI castling is the king move (`e1g1`, `e1c1`). The board UI must also accept dragging the king onto its own rook (`e1h1`) and translate it, since some players do that (optional; decide in `design-system/references/board.md`).
