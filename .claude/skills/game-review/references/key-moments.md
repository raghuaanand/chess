# Key moments, graph, retry

## Eval graph
- One point per ply: combined score for White (`w + d/2`, or win% from v1) in [0, 1]; plot 0.5 as the middle line.
- Colour each point by the move's class when it is Inaccuracy or worse, Great or Brilliant.

## Key moments (spec 06)
The 3-6 plies with the biggest EP swing (≥ 0.15), **at least 4 plies apart**, plus the move that decided the game. Each gets a short label: "Missed win", "Blunder", "Turning point", "Brilliant". Order by ply.

## Coach text (v1, no LLM)
Templates from data we have: "You played Nf3. Better was Qd5, winning a knight" - built from PV1 (first 3 moves, SAN) and material change. An LLM explanation is an open product decision (`PLAN.md` §5.4).

## Retry mistake (spec 06)
- For every Mistake/Blunder/Miss of the reviewing player: the board resets to the position before; the player moves.
- Best/Excellent/Great → "Correct!"; Good → "Good, but there was better"; otherwise "Try again". After 3 tries, show the best move.
- Judged in the browser from the stored MultiPV lines (no network request for the engine's best move - spec 06 test 6).
