# Browser display clock

- Keep `{ remW, remB, side, serverSentAt, receivedAt }` from the last `game:clock` / `game:moved` message.
- Display: `remaining(side) = rem[side] - (performance.now() - receivedAtPerf)` for the side to move; the other side is static.
- Tick with `requestAnimationFrame`, render at 100 ms resolution under 20 s (show tenths: `0:09.4`), else whole seconds.
- Never let the display end a game. At 0 show `0:00.0` and wait for the server's `game:end`.
- On every server snapshot, jump to the new value (no smoothing) - the jump is usually < 100 ms.
- Low-time warning at 10 s (bullet/blitz) or 20 s (rapid): red clock + one short sound (our own sound file; never Chess.com's).
- Page in background: browsers throttle timers - recompute from timestamps on `visibilitychange`, never count ticks.
