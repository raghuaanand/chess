# How a game ends

Online play applies some draw rules automatically that are only claimable over the board. Our choice (Lichess and, we believe, Chess.com behaviour - confirm in `docs/research/chesscom-parity.md`):

| Condition | Result | Automatic? |
|---|---|---|
| Checkmate | mover wins | yes |
| Stalemate | draw | yes |
| Threefold repetition (same position key, same side to move, 3 times) | draw | **yes, automatic** (verify vs Chess.com; FIDE OTB = claim) |
| Fivefold repetition | draw | yes (FIDE automatic anyway) |
| 50-move rule (100 plies, no capture or pawn move) | draw | **yes, automatic** (verify; FIDE OTB = claim) |
| 75-move rule (150 plies) | draw | yes |
| Insufficient material (neither side can ever mate: K v K, K+B v K, K+N v K, K+B v K+B with bishops on same colour squares) | draw | yes |
| Resignation | other side wins | on request |
| Draw agreement | draw | offer + accept |
| Timeout | other side wins **unless** it cannot possibly mate → draw | yes (server flag timer) |
| Abort (before enough moves - see `time-controls`) | no result, unrated | on request / first-move timeout |
| Abandonment (disconnected 60 s, opponent claims - spec 04) | claiming side wins, `abandoned` (or draw if it cannot mate) | on claim |

## Timeout vs insufficient material
FIDE Art. 6.9: if a player's flag falls, they lose **unless** the opponent cannot checkmate by any possible series of legal moves - then it is a draw. "Any possible series" includes helpmates (the losing side cooperating), so this is wider than "insufficient material" above.

`canStillMate(fen, side)` - can `side` (the one who did NOT flag) still deliver mate?

Certain cases (implement and test these first):
| `side` has | opponent has | can mate? |
|---|---|---|
| K only | anything | **no → draw** |
| K + one N, or K + one B | K only | **no → draw** |
| K + bishops, all on the same square colour | K + bishops on that same colour only (or K only) | **no → draw** |
| K + Q, R or P (any) | anything | yes |
| K + two N | K only | yes (helpmate exists) → loss |
| K + B + N, or K + two opposite-colour B | anything | yes |

Spec 03 fixes one case: **K+N vs K+P - the knight side CAN mate** (a helpmate exists), so a flag by the pawn side loses. Other unsure cases: K + one minor piece vs an opponent with more than a lone king (e.g. K+N vs K+R, K+B vs K+N). Helpmates exist in many of these because the opponent's own pieces can block their king. **Do not hand-roll these.** Port and test against Lichess's `InsufficientMatingMaterial` in `lichess-org/scalachess` (MIT) and record the result here. Until then, default to "yes, can mate" (timeout = loss) only for these unsure cases and list them in the parity doc.

## Order of checks after each move
1. Checkmate → 2. stalemate → 3. insufficient material → 4. fivefold / threefold → 5. 75 / 50-move. Return the first that applies.

## Timeout check order
On flag: if `!canStillMate(fen, opponentOfFlagger)` → `1/2-1/2`, termination `timeout_vs_insufficient`; else opponent wins, `timeout`.
