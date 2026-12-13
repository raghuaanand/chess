# Tokens

Values are in `docs/design/DESIGN.md` §1; this page lists the **names** and how to use them.

| Group | Tokens |
|---|---|
| Surfaces & text | `--bg`, `--surface`, `--elevated`, `--border`, `--text`, `--muted` |
| Brand & status | `--accent`, `--accent-contrast`, `--success`, `--warning`, `--danger`, `--focus-ring` |
| Board | `--board-light`, `--board-dark`, `--hl-last-move`, `--hl-check`, `--hl-premove`, `--hl-selected`, `--legal-dot`, `--arrow-best` |
| Eval | `--eval-white`, `--eval-black`, `--eval-draw` |
| Clock | `--clock-active`, `--clock-low` |
| Review classes | `--class-brilliant`, `--class-great`, `--class-best`, `--class-excellent`, `--class-good`, `--class-book`, `--class-inaccuracy`, `--class-mistake`, `--class-miss`, `--class-blunder`, `--class-forced` |
| Shape | `--r-sm`, `--r-md`, `--r-lg`, `--r-xl`, `--shadow-1`, `--shadow-2`, `--glow-accent` |

## Files
```css
/* packages/ui/src/tokens.css */
:root, [data-theme='dark'] { --bg: #0B0D12; --surface: #12151C; /* … all dark values from DESIGN.md */ }
[data-theme='light'] { --bg: #F7F7F5; /* … */ }
[data-board='walnut'] { --board-light: …; --board-dark: …; }   /* board themes swap only board tokens */
```
```css
/* apps/web/src/app/globals.css */
@import 'tailwindcss';
@import '@chess/ui/tokens.css';
@theme inline {
  --color-bg: var(--bg); --color-surface: var(--surface); --color-elevated: var(--elevated);
  --color-border: var(--border); --color-text: var(--text); --color-muted: var(--muted);
  --color-accent: var(--accent); --color-success: var(--success); --color-warning: var(--warning); --color-danger: var(--danger);
  --radius-sm: var(--r-sm); --radius-md: var(--r-md); --radius-lg: var(--r-lg); --radius-xl: var(--r-xl);
}
```
Then classes like `bg-surface text-muted border-border rounded-lg`.

## Classification map (one place)
```ts
// packages/ui/src/review/classes.ts
export const CLASS_TOKEN = { brilliant: '--class-brilliant', great: '--class-great', best: '--class-best', excellent: '--class-excellent',
  good: '--class-good', book: '--class-book', inaccuracy: '--class-inaccuracy', mistake: '--class-mistake', miss: '--class-miss',
  blunder: '--class-blunder', forced: '--class-forced' } as const;
```

## Contrast
Every text/background pair: AA (4.5:1 body, 3:1 large text and UI parts). Add a Vitest check that computes contrast for the token pairs listed in DESIGN.md, both themes.
