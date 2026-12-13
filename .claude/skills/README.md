# Skills index

Skills are step-by-step guides Claude Code loads when a task matches their `description`. They nest in three levels:

1. **Root skills** (`.claude/skills/<name>/SKILL.md`) - domain knowledge used across the repo. Short, with the procedure and pointers.
2. **References** (`<name>/references/*.md`, sometimes `references/<topic>/*.md`) - the detail, read only when needed: formulas, tables, test positions, code shapes.
3. **Folder skills** (`apps/*/.claude/skills/`, `packages/*/.claude/skills/`, `tools/*/.claude/skills/`) - how to do one concrete job inside one app or package. Claude Code picks these up when working in that folder.

The specs in `docs/features/` and the ADRs in `docs/decisions/` are the source of truth. When a skill and a spec disagree, the spec wins - fix the skill.

## Root skills

| Skill | Use it when | Key references |
|---|---|---|
| [feature-workflow](feature-workflow/SKILL.md) | starting or finishing any feature | definition-of-done, pr-checklist |
| [chess-domain](chess-domain/SKILL.md) | rules, notation, how games end | notation, end-conditions, edge-cases/{castling-rights, en-passant, promotion} |
| [time-controls](time-controls/SKILL.md) | presets, categories, clocks, flags, lag | presets, clock-algorithm, client-display-clock |
| [realtime-protocol](realtime-protocol/SKILL.md) | socket events, acks, reconnect, rooms, auth | events, reconnect, security |
| [rating-system](rating-system/SKILL.md) | Glicko, onboarding level, provisional | glicko, onboarding-and-provisional, test-vectors |
| [win-probability](win-probability/SKILL.md) | live win %, model, calibration, visibility | v1-lichess-curve, v2-model, evaluation, visibility-rules |
| [game-review](game-review/SKILL.md) | classifications, accuracy, key moments | classification, classifications/{brilliant, great-and-miss}, accuracy, key-moments |
| [practice-arena](practice-arena/SKILL.md) | start positions, computer levels, play-as, library | starting-positions, computer-strength, play-as-real-player, game-library |
| [stockfish](stockfish/SKILL.md) | UCI, engine pool, licensing | uci, process-pool, licensing |
| [design-system](design-system/SKILL.md) | any UI, tokens, board, motion | tokens, board, motion |
| [testing-strategy](testing-strategy/SKILL.md) | writing tests at any level | unit, e2e-two-players, fixtures, load |
| [chesscom-parity](chesscom-parity/SKILL.md) | any "(verify)" value | - |

## Folder skills

| Skill | Folder | Job |
|---|---|---|
| add-page | `apps/web/.claude/skills/add-page` | add a route/page with data loading, auth guard, loading/error states |
| board-ui | `apps/web/.claude/skills/board-ui` | change the board component and its interactions |
| add-socket-event | `apps/realtime/.claude/skills/add-socket-event` | add a command/fact pair end to end |
| game-lifecycle | `apps/realtime/.claude/skills/game-lifecycle` | game states, ownership lock, flag timer, end-of-game transaction |
| add-analysis-job | `apps/analysis/.claude/skills/add-analysis-job` | add a BullMQ queue/job backed by Stockfish |
| db-migration | `packages/db/.claude/skills/db-migration` | change the Prisma schema safely |
| tune-classification | `packages/review/.claude/skills/tune-classification` | tune review thresholds on labelled fixtures |
| train-and-evaluate | `tools/winprob-training/.claude/skills/train-and-evaluate` | build data, train, calibrate, export the win-% model |

## Attribution
`realtime-protocol/references/security.md` adapts the hardening list from the `realtime/websocket-engineer` agent in [davila7/claude-code-templates](https://github.com/davila7/claude-code-templates) (MIT).
