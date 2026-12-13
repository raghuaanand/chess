# Unit test patterns

```ts
import { describe, it, expect } from 'vitest';
import { applyClockOnMove } from './clock';

describe('applyClockOnMove (spec 03)', () => {
  const tc = { kind: 'live', baseMs: 180_000, incMs: 2_000 } as const;
  it('spec03-t2: subtracts think time then adds increment', () => {
    const c = clock({ w: 10_000, b: 10_000 }, 'w', /*turnStartedAt*/ 1_000);
    const r = applyClockOnMove(c, tc, 5_000, /*clientThinkMs*/ 4_000, false, cfg);
    expect(r).toMatchObject({ remainingMs: { w: 8_000, b: 10_000 }, sideToMove: 'b', turnStartedAt: 5_000 });
  });
});
```
- Table-driven tests for thresholds: `it.each([[0.07,'inaccuracy'],[0.15,'mistake'],[0.25,'blunder']])`.
- Floats: `toBeCloseTo(x, digits)`; then also pin the rounded integer that we store.
- Property tests (fast-check) for invariants: clocks never negative after a legal move; win probabilities sum to 1; rating update is zero-sum-ish for equal RDs.
