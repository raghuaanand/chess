# packages/chess-core: rules, notation, time controls, clock maths

The rules every other part trusts. Pure TypeScript: no I/O, no `Date.now()`, no randomness. Wraps `chess.js` (BSD-2) and adds what it lacks.

## Folder layout
```
src/
  game.ts            replay(initialFen, uciMoves) → position + history; applyMove; legalMoves
  end.ts             gameEnd(state) → { over, result, termination } (mate, stalemate, threefold, 50/75-move, insufficient)
  can-still-mate.ts  canStillMate(fen, colour): can this side mate by any legal sequence?
  notation.ts        san↔uci, fen validation, PGN import/export (with %clk)
  time-control.ts    TimeControl type, presets, parse "3+2", categoryOf(tc)
  clock.ts           applyMoveToClock, flagAt, lag credit rules
  index.ts           public exports only
fixtures/            FEN/PGN fixtures with a comment each
```

## Public API (keep stable; change with the architect)
Exported from `src/index.ts`. Full signatures live in the source; the main ones:
```ts
type Colour = 'w' | 'b'
type TimeControl = { kind: 'live'; baseMs: number; incrementMs: number } | { kind: 'daily'; daysPerMove: number }
type Category = 'bullet' | 'blitz' | 'rapid' | 'daily'
type Termination = 'checkmate' | 'resign' | 'timeout' | 'timeout_vs_insufficient' | 'stalemate' | 'insufficient'
                 | 'repetition' | 'fifty_moves' | 'agreement' | 'abandoned' | 'aborted'   // spec 04 codes

newGame(initialFen?) / replay(initialFen, uciMoves): GameState      // replay throws on an illegal stored move
tryMove(state, uci, by?, rules?) → { ok: true; state; san; move; end: GameEnd | null }
                                 | { ok: false; code: 'BAD_UCI' | 'ILLEGAL' | 'PROMOTION_REQUIRED' | 'NOT_YOUR_TURN' | 'GAME_OVER' }
gameEnd(state, rules?) / endOnTimeout(fen, flagged) / endOnAbandon / endOnResign / endOnAgreement / endOnAbort
canAbort(ply)                                                        // ply < 2
canStillMate(fen, colour)                                            // scalachess port (MIT); see parity item 31
categoryOf(tc) / parseTimeControl("3+2") / formatTimeControl / isAllowedTimeControl / PRESETS
startClock(tc, nowMs, cfg?)
applyMoveToClock(clock, { mover, nowMs, clientThinkMs, premove }, cfg?)
  → { kind: 'ok'; clock; moveTimeMs; lagCreditMs } | { kind: 'flagged'; side } | { kind: 'first_move_timeout'; side } | { kind: 'not_your_turn' }
nextDeadline(clock, cfg?) / checkTimeout(clock, nowMs) / remainingAt(clock, nowMs) / dailyDeadline(lastMoveAtMs, daysPerMove)
toPgn({...}) / parsePgn(pgn) / uciToSan / sanToUci / validateFen
```

Resolved details (keep these):
- Lag quota refills (+100, max 2,000) **before** the move's credit is spent.
- Flag grace: a move ≤ 100 ms after the flag time is still played; the mover's clock is set to 0 and then gets the increment.
- First moves cost no time; White's clock starts when Black's first move lands. A late first move gives `first_move_timeout`.
- Fivefold / 75-move only matter when threefold / 50-move are switched off in `EndRules`; they reuse `repetition` / `fifty_moves`.
- Checkmate on the move that also reaches the 50-move limit counts as checkmate.

## Rules
- Positions are rebuilt from `initialFen + moves`; never trust a FEN alone (threefold needs history).
- Times are integer ms. `ClockState = { remainingMs: { w, b }, turnStartedAt, sideToMove, incrementMs, lagQuotaMs: { w, b } }`.
- Clock config flags (spec 03): `clockStartsAfterFirstMoves` (default `true`: no clock during each side's first move; a 30 s first-move timer applies instead) and `incrementOnFirstMove` (verify). Both are config, not constants.
- Lag credit (spec 03): `lagCreditMs = clamp(serverGapMs − clientThinkMs, 0, 500)`, further limited by `lagQuotaMs[side]` (starts 2,000 ms, refills 100 ms per move up to 2,000). Premoves get at most 100 ms. A move arriving within 100 ms after the flag time is still processed (grace).
- On timeout: if the opponent `canStillMate`, the flagged side loses; otherwise it is a draw (`termination: 'timeout_vs_insufficient'`).
- Presets and category thresholds come from `time-control.ts` config with a source comment; values not yet confirmed against Chess.com are marked `// PARITY: unconfirmed` and listed in `docs/research/chesscom-parity.md`.
- Every exported function has tests with exact expected values.

## Commands
```bash
pnpm --filter @chess/chess-core test
pnpm --filter @chess/chess-core test --watch
```

## Gotchas
- `chess.js` `isInsufficientMaterial()` is not the same as "cannot mate" for the timeout rule.
- `chess.js` expects promotion as a separate field; our wire format is UCI (`e7e8q`).
- Fivefold repetition and the 75-move rule end the game automatically; threefold and 50-move are automatic too on Chess.com-style sites (no claim). Confirm in the parity doc.

## Skills and agents
`chess-domain`, `time-controls`, `testing-strategy` · owner agent `chess-rules-engineer` · specs `docs/features/03-*.md`, `04-*.md`.
