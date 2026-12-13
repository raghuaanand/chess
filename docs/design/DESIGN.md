# Design system

Our own visual identity: **dark-first, calm, polished, with purposeful motion**. The mood is taken from modern product sites (the vibrant.design gallery was used only as mood inspiration; its licence says showcased work belongs to its creators, so nothing from it is copied). We also do not copy Chess.com's look: no green-and-white board, no Chess.com piece set, icons, sounds or layouts.

Tokens live in `packages/ui/src/tokens.css` as CSS variables and are mapped into Tailwind v4 with `@theme`. Components are built on shadcn/ui (copied into `packages/ui`) and Motion.

## 1. Colour tokens

Values are starting points; the `ui-designer` agent may tune them, but every text/background pair must pass WCAG AA (4.5:1 body, 3:1 large text and UI parts).

### Surfaces and text
| Token | Dark (default) | Light |
|---|---|---|
| `--bg` | `#0B0D12` | `#F7F7F5` |
| `--surface` | `#12151C` | `#FFFFFF` |
| `--elevated` | `#1A1E27` | `#FFFFFF` (with shadow) |
| `--border` | `#262B36` | `#E4E4E0` |
| `--text` | `#E8EAF0` | `#14161B` |
| `--muted` | `#9AA1B2` | `#5B6170` |
| `--accent` | `#7C6CFF` (violet) | `#5B4BE8` |
| `--accent-contrast` | `#FFFFFF` | `#FFFFFF` |
| `--success` | `#3DD68C` | `#14965A` |
| `--warning` | `#F5B84A` | `#B7791F` |
| `--danger` | `#FF5D6C` | `#D32F45` |
| `--focus-ring` | `#A99FFF` | `#5B4BE8` |

### Chess-specific
| Token | Dark | Light | Use |
|---|---|---|---|
| `--board-light` | `#D9DEE8` | `#E9E4D8` | light squares ("Slate" default theme) |
| `--board-dark` | `#7A8599` | `#A48C6A` | dark squares |
| `--hl-last-move` | `rgba(124,108,255,.38)` | `rgba(91,75,232,.30)` | from/to squares |
| `--hl-check` | radial `#FF5D6C` → transparent | same | king in check |
| `--hl-premove` | `rgba(245,184,74,.45)` | same | queued premove |
| `--hl-selected` | `rgba(124,108,255,.55)` | same | selected piece |
| `--legal-dot` | `rgba(11,13,18,.28)` | same | move dots; ring for captures |
| `--arrow-best` | `#3DD68C` at 80 % | same | review best-move arrow |
| `--eval-white` | `#F2F3F7` | `#FFFFFF` | eval bar, White share |
| `--eval-black` | `#1C1F27` | `#2A2D35` | eval bar, Black share |
| `--eval-draw` | `#8A90A0` | `#9AA0AE` | three-part bar, draw share |
| `--clock-active` | `--text` on `--elevated` | | running clock |
| `--clock-low` | `--danger` | | low time |

### Review classification colours
Each has an icon (our own SVG) and a text label, so colour is never the only signal.

| Class | Token | Dark value | Icon idea |
|---|---|---|---|
| Brilliant | `--class-brilliant` | `#2EC4E0` | double exclamation |
| Great | `--class-great` | `#5A8DFF` | single exclamation |
| Best | `--class-best` | `#3DD68C` | star |
| Excellent | `--class-excellent` | `#7BD88F` | thumbs up |
| Good | `--class-good` | `#A3C9A8` | check |
| Book | `--class-book` | `#C2A27A` | open book |
| Inaccuracy | `--class-inaccuracy` | `#F2C94C` | ?! |
| Mistake | `--class-mistake` | `#F2994A` | ? |
| Miss | `--class-miss` | `#FF7A90` | crossed target |
| Blunder | `--class-blunder` | `#FF4D5E` | ?? |
| Forced | `--class-forced` | `#8A90A0` | arrow right |

### Board themes (user setting)
Slate (default), Walnut, Ocean, High contrast (black/white with thick highlights, for low vision). All are ours.

## 2. Typography
| Role | Font | Notes |
|---|---|---|
| UI | **Inter** (OFL) via `next/font` | weights 400/500/600/700 |
| Clocks, ratings, percentages | Inter with `font-variant-numeric: tabular-nums` | numbers don't jump as they change |
| Notation, FEN, PGN | **JetBrains Mono** (OFL) | |

Type scale (rem): 0.75 · 0.875 · 1 · 1.125 · 1.25 · 1.5 · 2 · 2.5 · 3.5. Clocks: 1.75 rem (desktop), 1.5 rem (mobile), weight 600.
Line height 1.5 body, 1.2 headings. Max text width 68ch.

## 3. Spacing, radius, shadow
- Spacing: 4 px grid: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64.
- Radius: `--r-sm 6px`, `--r-md 10px`, `--r-lg 16px`, `--r-xl 24px`, pill 999px. Board corners: `--r-md`.
- Shadows (dark mode uses light borders + glow more than shadow): `--shadow-1: 0 1px 2px rgba(0,0,0,.4)`, `--shadow-2: 0 8px 24px rgba(0,0,0,.45)`, `--glow-accent: 0 0 0 1px var(--accent), 0 0 24px rgba(124,108,255,.35)`.

## 4. Motion
| Thing | Duration | Easing |
|---|---|---|
| Piece move (own and opponent) | 150 ms (range 120–180, user setting: none / fast / normal) | `cubic-bezier(.2,.8,.2,1)` |
| Capture fade | 120 ms | ease-out |
| Eval bar / win-% bar | 300 ms | `cubic-bezier(.3,.7,.2,1)` |
| Challenge pop-up in | 220 ms slide + fade, spring (stiffness 380, damping 30) | Motion spring |
| Modal | 180 ms scale .98→1 + fade | ease-out |
| Rating change chip | 600 ms count-up | ease-out |
| Page transitions | 160 ms fade | ease |

Rules:
- `prefers-reduced-motion: reduce` → piece moves become instant, springs become fades ≤ 100 ms, no count-ups or decorative loops.
- Motion must never delay input: a move can be made while the previous animation runs.
- No decorative motion on the game screen while a game is running (no looping backgrounds).

## 5. Layouts (wireframes)

### Home / Play
```
┌ nav: logo · Play · Practice · Friends · [search] ·········· avatar ┐
│                                                                   │
│  Play a friend            Practice                 Friends online │
│  ┌───────────────┐        ┌───────────────┐        ● anna  1520   │
│  │ time presets  │        │ from position │        ● raj   1198?  │
│  │ 1|0 3|2 10|0  │        │ vs computer   │        ◐ li (playing) │
│  │ [Challenge…]  │        │ [Start]       │        ○ omar 2h ago  │
│  └───────────────┘        └───────────────┘                       │
│  Recent games  (result, opponent, time control, accuracy, Review) │
└───────────────────────────────────────────────────────────────────┘
```

### Game
See spec 04. Board takes the most space (min 320 px, max ~ 90vh), clocks attached to the player strips, move list and actions on the right (desktop) or below (mobile). The eval bar appears only when visibility rules allow (spec 05).

### Review
See spec 06. Eval bar left of the board; accuracy, graph, class counts, key moments and move list on the right.

### Profile
```
┌ avatar  username  🇮🇳  ● online        [Challenge] [Add friend] ┐
│ Bullet 1310?  Blitz 1422  Rapid 1505  Daily 1200?              │
│ ┌ rating chart (tabs per category) ───────────────────────────┐ │
│ └─────────────────────────────────────────────────────────────┘ │
│ Recent games …                                                   │
└──────────────────────────────────────────────────────────────────┘
```

### Practice setup
Tabs (Position · PGN · Opening · My games · Library), board preview with ply slider, colour toggle, strength slider (labels "about 1600"), time control, Start.

### Challenge pop-up
```
┌────────────────────────────────────┐
│ (avatar) anna  1520 · blitz        │
│ 3 | 2 · Rated · You play: Random   │
│ [ Decline ]   [ Accept ]  ◔ 0:47   │
└────────────────────────────────────┘
```
Top-right, stacks up to 3, keyboard focus moves to Accept when it appears only if no input is focused.

## 6. Components (in `packages/ui`)
Built on shadcn/ui: Button, IconButton, Input, Select, Tabs, Dialog, Sheet, Popover, Tooltip, Toast (Sonner), Avatar, Badge, Card, Skeleton, Progress, Slider, Switch, DropdownMenu, Command (search).
Chess components (web app, styled with tokens): `Board`, `PlayerStrip` (avatar, name, rating, status, clock), `Clock`, `MoveList`, `EvalBar`, `WinProbBar`, `ClassificationIcon`, `EvalGraph`, `ChallengeCard`, `ChallengePopup`, `TimeControlPicker`, `RatingChip`, `PresenceDot`, `PromotionPicker`.
Icons: Lucide (ISC) or Tabler Icons (MIT); pick one and stay with it (default: Lucide, which ships with shadcn/ui).

## 7. Pieces and sounds
- Choose an openly licensed piece set (CC0, MIT, or CC-BY with credit). **Check the licence of any candidate before use**; some popular sets (e.g. ones bundled with Lichess) are GPL or CC-BY-SA, which may not suit us. Record the choice and licence in `packages/ui/ASSETS.md`.
- Do not reuse the PNGs and WAVs from the old repo (unknown origin).
- Sounds: our own or CC0 (e.g. recorded/synthesised): move, capture, check, castle, promote, low-time, game-start, game-end, challenge. Volume setting + mute.

## 8. Accessibility
- Contrast AA everywhere; high-contrast board theme.
- **Keyboard play:** focusable board; arrow keys move a square cursor, Enter/Space selects and drops; or type a move in SAN/UCI in a "Type move" box (`e4`, `Nf3`, `e7e8q`).
- **Screen readers:** the live region announces each move in words ("Black knight from g8 to f6", "Check") and clock warnings; the move list is a table with proper headers.
- Focus rings always visible (`--focus-ring`, 2 px).
- Touch targets ≥ 44 px. Board drag works with touch and with tap-tap.
- Never rely on colour alone (review classes have icons and labels; presence has text on hover).

## 9. Responsive
Breakpoints: `sm 640`, `md 768`, `lg 1024`, `xl 1280`. Below `lg`, side panels move under the board; game actions go into a bottom bar. The board is always a square sized to the smaller of the width and (height − player strips).
