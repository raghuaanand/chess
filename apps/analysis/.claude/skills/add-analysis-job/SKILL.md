---
name: add-analysis-job
description: Add or change a BullMQ job in apps/analysis that runs Stockfish (live eval, review, practice move or a new kind), covering the payload schema, queue priority, time budget, caching, cancellation and tests with recorded engine output. Use whenever engine work is added or its settings change.
---

# Add an analysis job

## 1. Contract
- Payload and result schemas in `packages/protocol/src/jobs/<job>.ts`.
- Job id is deterministic for idempotency, e.g. `review:<gameId>:<engineVersion>`, `live:<gameId>:<ply>`.

## 2. Queue settings
| Kind | Priority | Budget | Concurrency notes |
|---|---|---|---|
| live-eval | highest | ~150 ms / depth 16–18 | drop if `ply` < game's latest ply |
| practice-move | high | by level (see `practice-arena` skill) | per-user limit 1 in flight |
| review | normal | depth 18 per position, MultiPV 3 (spec 06) | can be split into chunks per N plies; emits `review:progress` |
New kinds must state where they fit here.

## 3. Implement (`src/jobs/<job>.ts`)
1. Parse payload with its schema.
2. Check the cache (`cache.ts`, key `fen|engineVersion|settings`).
3. Borrow an engine from `pool.ts`; always return it in `finally`.
4. Send `ucinewgame` if the position is from a different game, `position fen … moves …`, then `go` with the budget.
5. Parse with `uci.ts`; convert to White POV in `analyse.ts` only.
6. Pass to the pure package (`packages/review` / `packages/winprob`) for meaning.
7. Store the result (Postgres for reviews, Redis pub/sub for live evals) and fill the cache.
8. Cancellation: on job abort send `stop`, wait for `bestmove`, then release the engine.

## 4. Tests
- Unit: feed recorded Stockfish output (`test/fixtures/uci/*.txt`) into `uci.ts`/`analyse.ts`; no binary needed.
- Engine-tagged: one real run on a short game with `STOCKFISH_PATH` set (`pnpm test:engine`).
- Stale live-eval is dropped; duplicate job id is a no-op.

## 5. Measure
Record p50/p95 time per job and positions/sec per core in the PR.

See `references/uci-cheatsheet.md`.
