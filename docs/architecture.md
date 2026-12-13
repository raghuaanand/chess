# Architecture

## Big picture

```
Browser (Next.js app)
  │  HTTPS: pages, REST (profiles, search, friends, history, review)
  │  WSS: Socket.IO (presence, challenges, moves, clocks, win %)
  ▼
apps/web ──────────────┐            apps/realtime (N instances)
  Next.js, Better Auth │              Socket.IO + Redis adapter
  issues live token ───┼──────────▶   verifies token on connect
                       │              game rooms, clocks, presence
                       ▼                    │         ▲
                  PostgreSQL ◀──────────────┘         │ results (pub/sub)
                  (users, games,            jobs      │
                   ratings, reviews)  ──▶ BullMQ (Redis) ──▶ apps/analysis
                                                       Stockfish processes
                                                       live eval + review
```

## Socket event naming

Commands from the client are present tense (`game:move`); facts broadcast by the server are past tense (`game:moved`). The full list is in `docs/features/README.md` and the `realtime-protocol` skill, and every event is a zod schema in `packages/protocol`.

## Services

### apps/web (Next.js)
- Pages: home, play, game/[id], review/[id], profile/[username], friends, practice, settings, onboarding.
- REST route handlers under `/api/*` for search, friends, game history, review fetch. Bodies validated with `packages/protocol`.
- Auth with Better Auth (sessions in Postgres). Issues a **live token** (JWT, 10-minute life, `sub`=userId) that the browser sends when connecting to the realtime server, and refreshes it on reconnect.

### apps/realtime (Socket.IO)
- One connection per browser tab; one **user room** `user:<id>` per user (all their tabs), one **game room** `game:<id>` per game.
- Presence: a heartbeat updates `presence:<userId>` in Redis with a 45 s TTL. Status = `online | playing | offline`. Friends are told about changes.
- Challenges: stored in Redis `challenge:<id>` with a TTL. Sent to the recipient's user room → pop-up. Accept creates the game atomically (Lua script or `WATCH`), so both sides land in the same game exactly once.
- Games: the live state is in Redis `game:<id>` (moves, clocks, draw offers, status). Each game has exactly one **owner instance** at a time, which holds a Redis lock with a heartbeat. It runs the flag timer for that game. If the instance dies, another takes the lock and rebuilds the game from Redis.
- Every move: parse with protocol → check turn and legality (`chess-core`) → update clocks (`chess-core` clock maths, server time) → write to Redis → broadcast to the game room → queue a live-eval job.
- On game end: write Game + Moves to Postgres in one transaction, update ratings (`packages/rating`) in the same transaction, queue a review job, free the Redis keys after a grace period.

### apps/analysis (BullMQ worker)
- Pool of Stockfish processes (one per CPU core, NNUE, `UCI_ShowWDL true`).
- Queues:
  - `live-eval` (high priority, short budget, e.g. ~150 ms or depth 16–18): returns eval + WDL for the new position → `winprob` → published to `game:<id>` for those allowed to see it.
  - `review` (normal priority, deeper, multi-PV 2–3): analyses the whole game → `review` package → saved as Review in Postgres → browser told "review ready".
  - `practice-move` (high priority): computer moves for the Practice Arena at a chosen strength.
- Results are cached by `fen + settings` in Redis, so common positions are not analysed twice.

## Data model (first version)

```
User(id, email, username, createdAt)
Profile(userId, displayName, country, bio, avatarUrl, onboardingLevel)
Rating(userId, category[bullet|blitz|rapid|daily], rating, rd, vol, gamesPlayed, provisional, updatedAt)
RatingHistory(userId, category, gameId, before, after, at)
Friendship(userA, userB, status[pending|accepted|blocked], createdAt)
Challenge(id, fromId, toId, timeControl, colour, rated, status, createdAt, expiresAt)   -- history; live copy in Redis
Game(id, whiteId, blackId, timeControl, category, rated, status, result, termination,
     initialFen, pgn, startedAt, endedAt, whiteRatingBefore/After, blackRatingBefore/After, source[live|practice])
Move(gameId, ply, san, uci, fenAfter, clockWhiteMs, clockBlackMs, moveTimeMs, at)
Review(gameId, engineVersion, depth, perMove JSON, accuracyWhite, accuracyBlack, keyMoments JSON, createdAt)
LibraryGame(id, white, black, whiteElo, blackElo, event, date, eco, pgn, source)       -- Practice Arena
Opening(eco, name, uciMoves, epd)                                                      -- opening names (lichess-org/chess-openings, CC0 — verify)
```

`packages/db/CLAUDE.md` holds the indexes and the migration rules.

## Clock model (details in the `time-controls` skill)

Server state per side: `remainingMs`. Per game: `turnStartedAt` (server ms), `sideToMove`.
- On a move by side S at server time `t`: `elapsed = t - turnStartedAt - lagCredit`, `remainingMs[S] -= elapsed`. If ≤ 0, S lost on time (or a draw if the opponent cannot mate). Otherwise add increment, switch sides and set `turnStartedAt = t`.
- The flag timer on the owner instance fires at `turnStartedAt + remainingMs[sideToMove]`, so a player who never moves still loses on time.
- Lag compensation: the client reports how long it took to think and the server measures round-trip time. The credit is capped at 500 ms per move, from a quota of 2,000 ms that refills 100 ms per move (ADR-0002), so it cannot be abused.
- The browser runs a display clock from the last server snapshot plus local elapsed time and corrects it on every server message.

## Scaling notes
- Realtime instances are stateless apart from game ownership locks, so they can be added behind a load balancer with sticky sessions (needed by Socket.IO when HTTP long-polling is used).
- Analysis workers scale on queue length. Live evals have a deadline: if one is late, drop it, because the next move replaces it.

## Environments
- Local: Docker Compose (postgres, redis, stockfish binary in the analysis image).
- Production: containers (web, realtime×N, analysis×M), managed Postgres and Redis. Chosen in Phase 7.
