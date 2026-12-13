# Fixtures

```
packages/chess-core/fixtures/
  positions.json            # named FENs: castling C1-C5, en passant E1-E4, promotion P1-P3, timeout cases
  games/
    fools-mate.pgn
    threefold.pgn
    fifty-move.pgn
    stalemate.pgn
packages/review/fixtures/
  labelled/*.pgn            # hand-labelled classes as { cls:blunder } comments (≥ 50 moves per class)
  engine/*.json             # recorded Stockfish output per position, so review tests need no engine
packages/rating/fixtures/
  glicko-vectors.json       # from rating-system/references/test-vectors.md
packages/winprob/fixtures/
  parity-rows.jsonl         # 1 000 feature rows + Python outputs (TS must match to 1e-6)
```

Named positions come from `chess-domain/references/edge-cases/*.md` - keep the IDs (C1, E3, …) so a failing test points to the doc.

Recorded engine output (`engine/*.json`) has: fen, engineVersion, settings, multipv lines (cp/mate/wdl/pv). Regenerate with a script when the engine version changes, and review the diff.
