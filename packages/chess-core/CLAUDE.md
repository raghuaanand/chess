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
```ts
type Colour = 'w' | 'b'
type TimeControl = { kind: 'live'; baseMs: number; incrementMs: number } | { kind: 'daily'; daysPerMove: number }
type Category = 'bullet' | 'blitz' | 'rapid' | 'daily'
categoryOf(tc: TimeControl): Category
replay(initialFen: string, moves: string[]): GameState
tryMove(state: GameState, uci: string): { ok: true; state: GameState; san: string } | { ok: false; code: 'ILLEGAL' | 'NOT_YOUR_TURN' | 'GAME_OVER' }
gameEnd(state: GameState): GameEnd | null
canStillMate(fen: string, colour: Colour): boolean
applyMoveToClock(clock: ClockState, mover: Colour, nowMs: number, lagCreditMs: number): ClockResult
flagAt(clock: ClockState): number | null
```

## Rules
- Positions are rebuilt from `initialFen + moves`; never trust a FEN alone (threefold needs history).
- Times are integer ms. `ClockState = { remainingMs: { w, b }, turnStartedAt, sideToMove, incrementMs, lagQuotaMs: { w, b } }`.
- Clock config flags (spec 03): `clockStartsAfterFirstMoves` (default `true`: no clock during each side's first move; a 30 s first-move timer applies instead) and `incrementOnFirstMove` (verify). Both are config, not constants.
- Lag credit (spec 03): `lagCreditMs = clamp(serverGapMs − clientThinkMs, 0, 500)`, further limited by `lagQuotaMs[side]` (starts 2,000 ms, refills 100 ms per move up to 2,000). Premoves get at most 100 ms. A move arriving within 100 ms after the flag time is still processed (grace).
- On timeout: if the opponent `canStillMate`, the flagged side loses; otherwise it is a draw (`termination: 'timeout-vs-insufficient'`).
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
