# ADR-0003 · Running Stockfish (GPL-3)

**Status:** Accepted (2026-12-13). This is an engineering summary, not legal advice; get a lawyer's view before launch.

## Context
Stockfish is the strongest free engine and is licensed GPL-3. We need it for live evaluation, reviews and the Practice Arena.

## Decision
1. **Server side (default):** run the unmodified Stockfish binary as a **separate process** in `apps/analysis`, talking UCI over stdin/stdout. Our code does not link to it. Running GPL software on our own servers to provide a service does not require releasing our code.
2. **In the browser (only if needed later, e.g. offline practice):** shipping Stockfish WASM to browsers *is distribution*. If we do it, we:
   - serve it as a separate file, unmodified, loaded in a Web Worker (no bundling into our JS),
   - include the GPL licence text and a link to the exact source we serve,
   - list it on an "Open-source licences" page.
   This needs a new ADR before it ships.
3. Record the exact Stockfish version and network file in every `Review` (`engineVersion`).
4. Never add other GPL/AGPL code to shipped client code without an ADR (see CLAUDE.md rule 7).

## Consequences
- All engine work costs server CPU. We plan capacity per CPU core (`live-eval` budget ~150 ms per move per game).
- Reviews are reproducible because the engine version is stored.

## Alternatives considered
- Client-side analysis for everything (saves server CPU, but distribution duties and weak phones).
- A paid engine API (cost, dependency).
