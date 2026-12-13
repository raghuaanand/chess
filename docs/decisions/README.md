# Architecture decision records

One file per decision: `ADR-NNNN-short-title.md` with **Status**, **Context**, **Decision**, **Consequences** and **Alternatives considered**. Never edit a decided ADR's decision; write a new ADR that supersedes it and update the old one's status.

| ADR | Title | Status |
|---|---|---|
| [0001](ADR-0001-stack.md) | Technology stack | Accepted |
| [0002](ADR-0002-server-authoritative-clock.md) | Server-authoritative clock with capped lag compensation | Accepted |
| [0003](ADR-0003-stockfish-licensing.md) | Running Stockfish (GPL-3) | Accepted |
| [0004](ADR-0004-win-probability-model.md) | Win-probability model and its accuracy targets | Accepted |
| [0005](ADR-0005-rating-system.md) | Rating system: Glicko-1 per category, 5-game provisional | Accepted |

The `architect` agent writes new ADRs. Ask the owner before marking one Accepted if it changes product behaviour or cost.
