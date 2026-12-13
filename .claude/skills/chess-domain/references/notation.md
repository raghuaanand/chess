# Notation

## FEN (6 fields)
`rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1`
1. Piece placement, rank 8 → 1, files a → h. Uppercase White, lowercase Black, digits = empty squares.
2. Side to move: `w` / `b`.
3. Castling rights: subset of `KQkq` or `-`.
4. En-passant target square or `-`. Note: chess.js and many tools only write it when a capture is actually possible; the FEN standard writes it after every double pawn push. When comparing FENs for repetition, compare **position keys** (fields 1-4 with en passant only if a legal ep capture exists), not raw strings.
5. Half-move clock (plies since last capture or pawn move) - drives the 50/75-move rules.
6. Full-move number, starts at 1, goes up after Black moves.

## SAN
`e4`, `Nf3`, `exd5`, `O-O`, `O-O-O`, `e8=Q`, `Nbd7` (file disambiguation), `R1e2` (rank), `Qh4e1` (both), suffix `+` check, `#` mate. Never parse SAN by hand; use chess.js.

## UCI
`<from><to>[promo]`, lowercase promotion piece: `e7e8q`. Castling is the king's move: `e1g1` (chess.js and Stockfish both use this for standard chess; Chess960 would use king-takes-rook, not supported for now).

## PGN
```
[Event "Live game"]
[Site "our-domain"]
[Date "2026.12.13"]
[White "alice"]
[Black "bob"]
[Result "1-0"]
[WhiteElo "1210"]
[BlackElo "1185"]
[TimeControl "180+2"]
[Termination "Normal"]
[FEN "..."]          (only with SetUp "1" for non-standard starts)
[SetUp "1"]

1. e4 { [%clk 0:03:01.2] } 1... e5 { [%clk 0:03:00.8] } 2. Nf3 { [%eval 0.25] [%clk 0:02:59.0] } ... 1-0
```
- `TimeControl` tag: `"<base seconds>+<increment seconds>"`; daily games: `"1/<seconds per move>"` (e.g. 3 days = `1/259200`).
- `[%clk h:mm:ss(.d)]` = mover's remaining time **after** the move (and after increment) - the Lichess export convention. Our `Move.clockWhiteMs/clockBlackMs` store both clocks; on export write the mover's.
- `[%eval x]` = White's point of view in pawns (`0.25`) or mate (`#3`, `#-2`).

## ply vs moveNumber
| ply | mover | moveNumber | SAN prefix |
|---|---|---|---|
| 0 | w | 1 | `1.` |
| 1 | b | 1 | `1...` |
| 2 | w | 2 | `2.` |

For a game starting from a FEN with Black to move, ply 0 is Black's move; compute moveNumber from the FEN fields, not from ply.
