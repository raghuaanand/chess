---
name: time-controls
description: Use when working on game clocks, time-control presets, bullet/blitz/rapid/daily categories, increment, flag (timeout) detection, lag compensation, first-move/abort timers or the on-screen clock. Covers packages/chess-core clock maths, apps/realtime flag timers and the web display clock.
---

# Time controls and clocks

## Model
```ts
export interface TimeControl { kind: 'live'; baseMs: number; incMs: number } | { kind: 'daily'; daysPerMove: number }
export type Category = 'bullet' | 'blitz' | 'rapid' | 'daily';
export interface ClockState {
  remainingMs: { w: number; b: number };
  sideToMove: 'w' | 'b';
  turnStartedAt: number | null; // server ms; null = clock not running yet
  lagQuotaMs: { w: number; b: number };
}
```
All clock functions are **pure** and take `now` as an argument. Only `apps/realtime` reads the wall clock.

## Rules
1. The **server** clock is the truth. The browser shows `remaining - (localNow - snapshotReceivedAt)` and snaps to every server update.
2. On a move: subtract elapsed (minus capped lag credit), check for flag, **then** add increment, switch side, restart the turn.
3. A flag timer on the game's owner instance fires at `turnStartedAt + remainingMs[sideToMove]`; it re-checks state before ending the game (a move may have arrived).
4. Timeout result uses `chess-domain` → `canStillMate`.
5. First-move behaviour is a **config object**, not hard-coded: `clockStartsAfterFirstMoves = true` (clocks don't run on each side's first move; a 30 s first-move timer aborts instead - spec 04) and `incrementOnFirstMove = false` (parity item 30).
6. Category comes from `categoryOf(tc)`; never store a category the user typed.

## References
- Presets and categories: `references/presets.md`
- Server clock algorithm, flag timer, lag compensation, daily: `references/clock-algorithm.md`
- Browser display clock, low-time warnings, sounds: `references/client-display-clock.md`

## Tests you must have
- Increment applied after the move, never before the flag check.
- A move arriving more than the 100 ms grace after the flag deadline loses (unless capped lag credit covers it); one arriving 50 ms after is processed (spec 03 test 5).
- Flag timer and move arriving "at the same time" → exactly one outcome.
- Daily: deadline = move time + daysPerMove × 86 400 000; weekend/vacation not supported in v1.
