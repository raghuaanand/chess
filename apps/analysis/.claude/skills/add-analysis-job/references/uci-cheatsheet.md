# UCI cheat sheet

```
uci                       → id name …, option …, uciok
setoption name Threads value 1
setoption name Hash value 128
setoption name MultiPV value 3
setoption name UCI_ShowWDL value true
setoption name UCI_LimitStrength value true   # practice only
setoption name UCI_Elo value 1500             # practice only (engine's own Elo scale, not ours)
isready                   → readyok
ucinewgame
position startpos moves e2e4 e7e5
position fen <fen> moves …
go depth 18 | go movetime 150 | go nodes 200000
stop
```

`info depth 18 seldepth 25 multipv 1 score cp 34 wdl 412 498 90 nodes … pv e2e4 e7e5 …`
- `score cp N` / `score mate N`: **from the side to move**. Negate for Black-to-move to get White POV.
- `wdl W D L`: per mille, side to move.
- `lowerbound`/`upperbound` lines: skip them for final values.
- Final answer: last `info` per multipv before `bestmove <uci> [ponder <uci>]`.
