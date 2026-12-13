# 03 · Time controls and clocks

## Goal
The same time controls players know from Chess.com, and a clock that is fair to the millisecond: the server decides, lag is compensated within limits, and both screens show the same time.

## Notation
`base|increment`: base in minutes (or seconds when marked `s`), increment in seconds per move. `3|2` = 3 minutes each + 2 seconds added after every move. Daily = `N days per move`.

## Presets (verify)

| Category | Presets shown first | Under "More" |
|---|---|---|
| Bullet | 1\|0, 1\|1, 2\|1 | 30s\|0, 20s\|1 (verify) |
| Blitz | 3\|0, 3\|2, 5\|0 | 5\|2, 5\|5 |
| Rapid | 10\|0, 15\|10, 30\|0 | 10\|5, 20\|0, 60\|0 |
| Daily | 1 day, 3 days, 7 days | 2, 5, 14 days |

The list lives in `packages/chess-core/src/time-control/presets.ts` (config).

## Custom time controls
| Field | Allowed |
|---|---|
| Base | 30 s, 1–180 min (live); 1–14 days per move (daily) |
| Increment | 0–60 s (live only) |
| Rated custom | allowed if inside the limits above |

## Category
For live games: `estimatedMs = baseMs + 40 × incrementMs` (verify).

| Category | Rule |
|---|---|
| Bullet | estimated < 3 min |
| Blitz | 3 min ≤ estimated < 10 min |
| Rapid | estimated ≥ 10 min |
| Daily | any "days per move" control |

Examples: `1|0` = 1 min → bullet. `2|1` = 2 + 40 s = 2:40 → bullet. `3|2` = 3 + 80 s = 4:20 → blitz. `5|5` = 5 + 200 s = 8:20 → blitz. `10|0` → rapid. `15|10` → rapid.

## Clock rules (live)

### State (server, in Redis)
```
remainingMs: { w: number, b: number }
turnStartedAt: number | null   // server ms; null before clocks start
sideToMove: 'w' | 'b'
lagQuotaMs: { w: number, b: number }
```

### When clocks start (verify)
- The game starts with White to move. White's clock does **not** run during White's first move; instead there is a **first-move timer** (see abort rules in spec 04).
- Same for Black's first move.
- From White's second move onward, the clock of the side to move runs. (Config flag `clockStartsAfterFirstMoves = true`.)

### On every move by side S at server receive time `t`
1. `thinkMs = t − turnStartedAt − lagCreditMs` (never negative).
2. `remainingMs[S] −= thinkMs`.
3. If `remainingMs[S] ≤ 0` → S has run out of time (see "Running out of time" below). Do not accept the move.
4. Else `remainingMs[S] += incrementMs`.
5. `sideToMove = other`, `turnStartedAt = t`.
6. Broadcast `game:moved` with both `remainingMs` and the server timestamp.

### Lag compensation
- The client sends with each move its own measured think time `clientThinkMs` (from when it showed the opponent's move to when the player moved).
- The server knows the server-side gap `serverGapMs = t − turnStartedAt`. Network lag ≈ `serverGapMs − clientThinkMs`.
- `lagCreditMs = clamp(serverGapMs − clientThinkMs, 0, 500)` (default cap 500 ms per move), and also limited by `lagQuotaMs[S]` (default: starts at 2,000 ms, refills by 100 ms per move up to 2,000 ms).
- Credit only reduces charged time; it can never add time.
- Measured RTT (Socket.IO ping) is logged per game for fairness analysis.

### Flag timer
- The game owner instance (see architecture) sets a timer for `turnStartedAt + remainingMs[sideToMove]`.
- When it fires, it re-reads Redis. If nothing changed, the side to move has run out of time.
- A grace window of 100 ms (default) lets a move that arrived just before the flag be processed first.

### Running out of time
- If the opponent **can still checkmate** with their material (any sequence of legal moves, even with help), the side that ran out loses: `termination = timeout`.
- If the opponent **cannot** possibly mate (e.g. lone king, king + bishop vs king, king + knight vs king), the game is a **draw**: `termination = timeout_vs_insufficient`.
- `chess-core` exports `canStillMate(fen, colour)`. It must be correct for the hard cases (e.g. K+N vs K+P: the knight side CAN mate, so a flag by the pawn side loses).

### Display clock (browser)
- On every server message: `displayMs = remainingMs − (now − serverTimestampAdjusted)` for the side to move.
- Clock offset estimated from ping round trips (median of last 5).
- Show format: `m:ss` when ≥ 20 s (verify); `s.t` (tenths) below 20 s. Daily: `d h` / `h m`.
- Low time: the clock turns red at ≤ 10% of base or ≤ 20 s, whichever is smaller (default); optional low-time sound once.
- The browser never decides a flag. When its display reaches 0 it shows 0.0 and waits for `game:end`.

## Daily clocks
- Each move resets the mover's opponent's deadline to `now + N days`.
- No increment. Vacation mode: out of scope for v1.
- Timeout check runs every minute (a BullMQ repeatable job), not as an in-memory timer.

## Events (proposed)
Clock data travels inside game events (spec 04): `game:start`, `game:moved`, `game:end`. Plus `game:clock` (S→C, every 10 s and on reconnect) with `{ remainingMs, sideToMove, serverNow }` to correct drift.

## Data stored
Each `Move` row stores `clockWhiteMs`, `clockBlackMs` (after the move) and `moveTimeMs`. The PGN export writes `[%clk h:mm:ss.t]` comments, so games are readable by other tools and can feed the win-probability training.

## Edge cases
- A move and a flag at the same millisecond: the move wins if it was received before the flag timer fired (the timer re-checks Redis under the game lock).
- Owner instance crashes: the new owner recomputes the flag time from Redis; if it's in the past, the flag happens at once.
- Clock skew between servers: only the game owner's clock is used for `t`; all instances use NTP.
- A client sends `clientThinkMs` larger than the server gap (lying to get time): treated as 0 lag credit.
- Premove: counts as 0 think time on the client, but the server still charges actual server time minus lag credit. Premoves don't get lag credit above 100 ms (default).

## Acceptance tests
1. **Given** `estimated = 2|1`, **then** category = bullet; `3|2` → blitz; `10|0` → rapid; `15|10` → rapid.
2. **Given** a 3|2 game with White at 10,000 ms, **when** White moves after 4,000 ms server time with 0 lag credit, **then** White has 8,000 ms.
3. **Given** White's display clock shows 0.3 s, **when** the server flag timer fires and Black has K+B only, **then** result is a draw by `timeout_vs_insufficient`.
4. **Given** Black has K+N and White has K+P, **when** White runs out of time, **then** Black wins.
5. **Given** a move arrives 50 ms after the flag time but within the 100 ms grace, **then** the move is processed and the clocks updated, with no timeout.
6. **Given** a client claims 3,000 ms think time but the server gap is 1,000 ms, **then** lag credit = 0.
7. **Given** lag credit requested 900 ms, **then** only 500 ms is credited, and the quota drops by 500.

## Out of scope (for now)
Delay (Bronstein/US) clocks, time odds, adding time to the opponent ("+15 s" button), vacation for daily games.
