# Model card: <name>-<YYYY-MM-DD>

- **Purpose:** live P(white win / draw / black win) for spectators, review and practice (never shown to players of a rated game in progress).
- **Data:** database.lichess.org (CC0), months …; games …; positions …; filters (no bots, ≥ 10 plies, %clk present); engine features from our Stockfish <version> at depth ….
- **Features (in order):** …
- **Algorithm:** LightGBM multiclass, N trees, max leaves …; calibration: isotonic / temperature (T = …).
- **Size:** … KB JSON.

## Metrics (test / time hold-out)
| metric | v1 baseline | current | this |
|---|---|---|---|
| log-loss | | | |
| Brier | | | |
| ECE | | | |

## Calibration (time hold-out)
| bucket | predicted | actual | rows |

## Slices
| slice | log-loss current → this |

## Known weak spots
- …

## Parity
Golden test: max |TS − Python| = … (limit 1e-6) ✓
