# Server clock algorithm

## State (Redis hash `game:<id>`, mirrored in memory on the owner instance)
`remW`, `remB` (ms), `side` (`w|b`), `turnStartedAt` (server ms or empty), `lagQuotaW`, `lagQuotaB`, `version` (bumped on every change).

## On a legal move by side S, received at server time `t` (spec 03)
```ts
export function applyClockOnMove(c: ClockState, tc: LiveTC, t: number, clientThinkMs: number, premove: boolean, cfg: ClockConfig): ClockResult {
  if (c.turnStartedAt === null) return firstMove(c, tc, t, cfg);        // clocks not running yet (see below)
  const serverGapMs = t - c.turnStartedAt;
  const maxCredit = premove ? cfg.premoveMaxLagCreditMs : cfg.maxLagCreditPerMoveMs; // 100 / 500
  // network lag ≈ server gap − client think time; a client claiming more think time than the gap gets 0
  const lagCreditMs = Math.min(clamp(serverGapMs - clientThinkMs, 0, maxCredit), c.lagQuotaMs[S]);
  const thinkMs = Math.max(0, serverGapMs - lagCreditMs);
  const left = c.remainingMs[S] - thinkMs;
  if (left <= 0) return { flagged: S };
  return {
    ...c,
    remainingMs: { ...c.remainingMs, [S]: left + tc.incMs },
    lagQuotaMs: { ...c.lagQuotaMs, [S]: Math.min(cfg.lagQuotaMaxMs, c.lagQuotaMs[S] - lagCreditMs + cfg.lagQuotaRefillPerMoveMs) },
    sideToMove: other(S),
    turnStartedAt: t,
  };
}
```
Spec 03 acceptance examples to copy into tests: 3|2, White at 10 000 ms moves after 4 000 ms with 0 credit → 8 000 ms; client claims 3 000 ms think with a 1 000 ms gap → credit 0; credit requested 900 ms → 500 credited and quota −500.

## Flag timer
- Owner instance schedules `setTimeout` for `turnStartedAt + remaining[side] + cfg.flagGraceMs` (grace 100 ms: a move received just before the flag is processed first).
- When it fires: re-check state in Redis **under the game lock**; if a move landed first, do nothing.
- Make the end-of-game write a compare-and-set on the game's version counter so a move and a flag cannot both win.
- Owner crash: the new owner recomputes the flag time from Redis; if it's in the past, flag at once.

## Lag compensation (defaults from spec 03)
| Setting | Default |
|---|---|
| `maxLagCreditPerMoveMs` | 500 |
| `premoveMaxLagCreditMs` | 100 |
| `lagQuotaMs` start / max | 2 000 |
| `lagQuotaRefillPerMoveMs` | 100 (up to the max) |

Never trust a client timestamp directly: the only client input is `clientThinkMs`, and it can only *reduce* credit.

## First move (configurable, parity unconfirmed)
```ts
interface ClockConfig {
  clockStartsAfterFirstMoves: boolean; // default true: no clock on White's 1st or Black's 1st move
  firstMoveTimeoutMs: number;          // default 30 000 each side → aborted (spec 04, parity item 7)
  incrementOnFirstMove: boolean;       // default false (parity item 30)
  maxLagCreditPerMoveMs: number; premoveMaxLagCreditMs: number;
  lagQuotaMaxMs: number; lagQuotaRefillPerMoveMs: number; flagGraceMs: number;
}
```
With `clockStartsAfterFirstMoves`, the first-move timer (not the clock) runs for each side's first move; the main clock starts for White when Black's first move lands.

## Daily games
- No running clock in Redis. Store `deadlineAt = moveTime + daysPerMove × 86 400 000` in Postgres.
- A scheduled job (BullMQ repeatable) checks overdue games every minute → timeout result via the same `canStillMate` rule.

## Persisting
Every move writes `clockWhiteMs`, `clockBlackMs` (after increment) and `moveTimeMs` to `Move`, so reviews and the win-probability training data have exact clock history.
