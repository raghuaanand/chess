# Motion recipes

Durations and easings are in DESIGN.md §4. Use Motion (`motion/react`).

```tsx
// shared easing constants - packages/ui/src/motion.ts
export const EASE_MOVE = [0.2, 0.8, 0.2, 1] as const;     // piece move, 150 ms
export const EASE_BAR = [0.3, 0.7, 0.2, 1] as const;      // eval / win-% bar, 300 ms
export const SPRING_POPUP = { type: 'spring', stiffness: 380, damping: 30 } as const; // challenge pop-up

// reduced motion
const reduce = useReducedMotion();
const transition = reduce ? { duration: 0 } : { duration: 0.3, ease: EASE_BAR };
```

| Use | Recipe |
|---|---|
| Win-% / eval bar | animate `height`/`flexBasis` of each share, 300 ms `EASE_BAR`; numbers update instantly (no count-up) |
| Challenge pop-up | slide in from top-right + fade, `SPRING_POPUP`; stacks max 3; countdown ring |
| Rating change | count-up 600 ms ease-out, green/red chip |
| Modal | scale .98 → 1 + fade, 180 ms |
| Page | fade 160 ms |

Rules: no decorative loops on the game screen during a game; input is never blocked by an animation; under reduced motion, moves are instant and springs become ≤ 100 ms fades.
