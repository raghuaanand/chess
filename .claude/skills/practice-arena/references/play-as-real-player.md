# "Play the game as …"

The user picks a real game and a side. The opponent plays the **real moves** as long as the user plays the real moves too.

1. Start from move 1 or any chosen move.
2. User's turn: if the user's move equals the real move → continue with the real reply.
3. If the user plays a different move → show "You left the game here" and the opponent becomes the computer at `fallbackLevel` (spec 07: `UCI_Elo` = the historical player's Elo clamped to the engine's range; Maia at that band later, if enabled). Message: "You left the game at move 14 (real: Nf5)".
4. Option "guess the move" mode: the user tries to find the real move; score = how many real moves they found (with partial credit when their move's `loss ≤ 0.02`).
5. After the game: side-by-side view "your game vs the real game" from the point where they differ.
