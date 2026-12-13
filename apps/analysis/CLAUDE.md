# apps/analysis: engine worker

Runs Stockfish for three jobs: live evals during games, full reviews after games, and computer moves in the Practice Arena. Pure maths (classification, accuracy, win %) lives in `packages/review` and `packages/winprob`; this app only drives the engine and moves data.

## Stack
Node 24 · BullMQ · ioredis · Stockfish (native binary, NNUE, UCI) · Prisma (`packages/db`) · `packages/review`, `packages/winprob`, `packages/protocol`.

## Folder layout (create as you go)
```
src/
  worker.ts             starts queues with concurrency = engine pool size
  engine/
    pool.ts             N long-lived Stockfish processes, one per core
    uci.ts              UCI line parser (info depth/score/wdl/pv, bestmove)
    analyse.ts          analyse(fen, {depth|movetime, multipv}) → lines (White POV)
  jobs/
    live-eval.ts        short budget; result → winprob → publish to game channel
    review.ts           whole game; → packages/review → save Review → notify
    practice-move.ts    strength-limited move for Practice Arena
  cache.ts              Redis cache by fen+engineVersion+settings
test/
```

## Getting the engine (local)
```bash
mkdir -p bin/sf19 && cd bin/sf19
gh release download sf_19 --repo official-stockfish/Stockfish --pattern 'stockfish-linux-x86-64-universal.tar.gz'
tar -xzf stockfish-linux-x86-64-universal.tar.gz && cd .. && ln -sf sf19/stockfish/stockfish-linux-x86-64-universal stockfish
```
`bin/` is git-ignored. `STOCKFISH_PATH` in the root `.env` is resolved from the **repo root** when relative. Stockfish 19: `UCI_Elo` 1320–3190.

## How results flow back
- `live-eval` → publishes `LiveEvalResult` on `jobs.CHANNELS.liveEvalResult` (White POV, cp clamped ±1000, `wdl` = white win / draw / white loss ‰).
- `review` → upserts `Review` (`summary` JSON holds counts, graph, tooShort) and publishes `{ gameId }` on `jobs.CHANNELS.reviewReady`.
- `practice-move` → returns `PracticeMoveResult` as the BullMQ job result (realtime waits for it).

## Engine settings (defaults, tune with measurements)
| job | budget | multipv | notes |
|---|---|---|---|
| live-eval | ~150 ms or depth 16–18 | 1 | `UCI_ShowWDL true`; drop if stale |
| review | depth 18 per position (configurable per load) | 3 | spec 06; MultiPV needed for Great/only-move checks and "Retry" |
| practice-move | by level | 1 | `UCI_LimitStrength` + `UCI_Elo`, or Skill Level; small random choice among close moves |

## Rules
- Stockfish is GPL-3 and runs only as a separate process here (ADR-0003). Record the engine version in every result.
- Convert scores to White's point of view in `analyse.ts` and nowhere else.
- Mate scores are kept as mate in the data; conversion to cp for win % uses the shared ceiling in `packages/winprob`.
- Jobs are idempotent (job id = `review:<gameId>:<engineVersion>`).
- Live-eval jobs older than the game's latest ply are discarded.
- Never hold an engine process across jobs with leftover state: send `ucinewgame` between games and `stop` on cancel.

## Commands
```bash
pnpm --filter @chess/analysis dev        # needs STOCKFISH_PATH and docker compose up
pnpm --filter @chess/analysis test       # unit tests use recorded engine output
pnpm --filter @chess/analysis test:engine   # tagged tests with a real binary
```

## Gotchas
- Stockfish prints scores at many depths; use the last complete `info` line for each multipv before `bestmove`.
- `Threads` > 1 per process makes results non-deterministic; for reviews prefer 1 thread × many processes.
- Hash size × processes must fit in container memory.

## Skills and agents
- Skills: `add-analysis-job` (here), `stockfish`, `game-review`, `win-probability`, `practice-arena`.
- Agent: `engine-analysis-engineer` (owner), `winprob-scientist`.
- Specs: `docs/features/05-*.md`, `06-*.md`, `07-*.md`.
