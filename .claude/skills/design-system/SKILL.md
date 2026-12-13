---
name: design-system
description: Use when building or restyling any UI in apps/web or packages/ui - colours, tokens, typography, spacing, dark/light theme, the chess board component (drag, click, premove, arrows, highlights, promotion picker), clocks, eval and win-probability bars, review classification icons, motion and reduced-motion, or accessibility of screens.
---

# Design system

Source of truth: `docs/design/DESIGN.md`. This skill tells you how to apply it; if the two differ, DESIGN.md wins - fix this skill.

## Principles
- **Our own identity:** dark-first, calm, polished, purposeful motion. Inspiration only from galleries like vibrant.design - never copy a showcased site, and never copy Chess.com's look, pieces or sounds.
- **Tokens, never raw values.** Colours, radii, shadows come from CSS variables in `packages/ui/src/tokens.css`, exposed to Tailwind v4 via `@theme`. A hex code in a component is a review finding.
- **shadcn/ui** components copied into `packages/ui`, icons from **Lucide**.
- **Numbers don't jump:** clocks, ratings and percentages use `tabular-nums`.
- **Colour is never the only signal:** classes have icons + labels, presence has text.
- **Motion never blocks input** and respects `prefers-reduced-motion`.

## Steps for a new screen or component
1. Find the wireframe in DESIGN.md §5 or the feature spec's UI section.
2. Compose from `packages/ui` components; add a new shared component only if two screens need it.
3. Use tokens (`references/tokens.md`), the type scale and the 4 px spacing grid.
4. Board-related? Follow `references/board.md`.
5. Add motion only from `references/motion.md`.
6. Check: keyboard path, focus ring, AA contrast in both themes, 360 px width, reduced motion.
7. Ask the `ui-designer` agent to review visuals for anything user-facing and new.

## References
- Token list and Tailwind mapping: `references/tokens.md`
- Board behaviour: `references/board.md`
- Motion recipes: `references/motion.md`
