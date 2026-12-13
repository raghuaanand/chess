# Agents

Specialist subagents for this repo. Claude Code picks them by their `description`; you can also ask for one by name ("use the realtime-engineer agent to…").

| Agent | Model | Owns / does | Main skills |
|---|---|---|---|
| `architect` | opus | Cross-package plans, ADRs, `docs/architecture.md` | feature-workflow |
| `chess-rules-engineer` | sonnet | `packages/chess-core`: rules, notation, time controls, clock maths | chess-domain, time-controls |
| `realtime-engineer` | sonnet | `apps/realtime`: sockets, presence, challenges, games, clocks | realtime-protocol, time-controls, add-socket-event, game-lifecycle |
| `rating-engineer` | sonnet | `packages/rating`: Glicko, onboarding levels, provisional | rating-system, chesscom-parity |
| `engine-analysis-engineer` | sonnet | `apps/analysis`, `packages/review`: Stockfish, queues, review | stockfish, game-review, add-analysis-job, tune-classification |
| `winprob-scientist` | opus | `tools/winprob-training`, `packages/winprob`: model, calibration | win-probability, train-and-evaluate |
| `frontend-engineer` | sonnet | `apps/web`: pages, board, clocks, client state | design-system, add-page, board-ui |
| `ui-designer` | sonnet | `packages/ui`, `docs/design/DESIGN.md`: tokens, components, motion | design-system |
| `db-engineer` | sonnet | `packages/db`: Prisma schema, migrations, query performance | db-migration |
| `test-engineer` | sonnet | Unit, integration, e2e tests and fixtures | testing-strategy |
| `code-reviewer` | opus | Read-only review against project rules | feature-workflow |
| `security-auditor` | opus | Read-only audit: auth, sockets, abuse, fair play | realtime-protocol |
| `load-tester` | sonnet | `tools/load`: k6 load, soak, clock fairness | testing-strategy, time-controls |
| `parity-researcher` | sonnet | `docs/research/chesscom-parity.md`: sourced Chess.com behaviour | chesscom-parity |

## Typical flow for a feature

1. `architect` turns the spec into a build plan (and asks `parity-researcher` about unconfirmed Chess.com behaviour).
2. The owning engineers build it in order: protocol → pure package → server → UI.
3. `test-engineer` fills test gaps.
4. `code-reviewer` reviews; `security-auditor` too when auth, sockets or user data changed.

## Credits

Some agents adapt material from [davila7/claude-code-templates](https://github.com/davila7/claude-code-templates) ([aitmpl.com](https://www.aitmpl.com/)), MIT licence, Copyright (c) 2025 Daniel (San) Ávila. Adapted (trimmed and rewritten for this project): `realtime-engineer` (from `realtime/websocket-engineer`), `frontend-engineer` (`development-team/frontend-developer`), `ui-designer` (`development-team/ui-ux-designer`), `code-reviewer` (`development-tools/code-reviewer`), `security-auditor` (`security/security-auditor`), `test-engineer` (`development-tools/test-engineer`), `db-engineer` (`database/postgres-pro`), `load-tester` (`performance-testing/load-testing-specialist`). The others were written for this repo.
