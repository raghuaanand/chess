# packages/ui: design tokens and shared components

The look of the whole site: tokens (colour, type, spacing, radius, motion), the Tailwind v4 theme, and shared React components built on shadcn/ui. `docs/design/DESIGN.md` is the human-readable design guide; this package is its code.

## Folder layout
```
src/
  tokens.css          CSS variables (light + dark), consumed by Tailwind v4 @theme
  theme/board.ts      board themes: square colours, highlights (last move, check, premove, legal dots)
  components/         Button, Dialog, Toast, Avatar, Badge, Tabs, Tooltip, … (shadcn/ui based)
  chess/              Clock, PlayerStrip, MoveList, EvalBar, WinProbBar, ClassificationBadge, ChallengeToast
  motion.ts           shared Motion presets (durations, easings), reduced-motion aware
  index.ts
assets/
  pieces/<set>/       SVG pieces from an openly licensed set (licence file inside)
  sounds/             move/capture/check/low-time sounds (licence file inside)
```

## Rules
- Components use tokens only; no raw hex values outside `tokens.css` and `theme/board.ts`.
- Dark theme is the default; light theme must pass the same contrast checks (WCAG 2.2 AA).
- The chosen piece set, sounds and their licences are recorded in `packages/ui/ASSETS.md`; read it before adding or swapping any asset. Every asset folder also has a `LICENSE`/`SOURCE.md`. No Chess.com or other site's assets.
- Classification badges use icon + label + colour (never colour alone). Their names come from `docs/features/06-game-review.md`.
- Motion: ≤ 200 ms for piece moves, respect `prefers-reduced-motion`.
- Chess components are presentational: data in via props, events out via callbacks; no sockets or fetches.

## Commands
```bash
pnpm --filter @chess/ui test
pnpm --filter @chess/ui lint
```

## Skills and agents
`design-system` · owner agent `ui-designer` · used by `frontend-engineer`.
