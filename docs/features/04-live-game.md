# 04 · Live game

## Goal
Two players play a full game in real time. Every rule of chess is enforced by the server, the clocks are fair (spec 03), and the game survives refreshes, network drops and server restarts.

## User stories
- I make moves by drag-and-drop or click-click; illegal moves snap back.
- I can premove while my opponent thinks.
- I can offer a draw, accept or decline one, resign, abort early, and ask for a rematch at the end.
- If my internet drops, I come back to the same game with the right clocks.
- If my opponent disconnects and doesn't return, I can claim the win.
- When the game ends I see why, the rating change, and buttons for **Review**, **Rematch** and **New game**.

## Game lifecycle
```
created ──(white first move)──▶ started ──(…)──▶ ended
   │                                │
   └──(abort / first-move timeout)──┴─▶ aborted
```

| Status | Meaning |
|---|---|
| `created` | Game exists, no move yet |
| `started` | Both sides have made their first move (clocks running) |
| `ended` | Result decided, saved to Postgres |
| `aborted` | Ended without result; no rating change, not counted |

## Rules enforced (server, via `chess-core`)
All FIDE rules of play: legal moves, castling rights, en passant, promotion (Q/R/B/N chosen by the player), check, checkmate, stalemate.

| End | Result | `termination` |
|---|---|---|
| Checkmate | winner | `checkmate` |
| Resign | other side wins | `resign` |
| Time out, opponent can still mate | other side wins | `timeout` |
| Time out, opponent can't mate | draw | `timeout_vs_insufficient` |
| Stalemate | draw | `stalemate` |
| Insufficient material (neither side can mate) | draw, automatic | `insufficient` |
| Threefold repetition | draw, **automatic** (verify: automatic vs claim) | `repetition` |
| 50-move rule (100 plies with no capture or pawn move) | draw, **automatic** (verify) | `fifty_moves` |
| Draw agreed | draw | `agreement` |
| Abandoned (left and didn't return) | other side wins (or draw if they can't mate) | `abandoned` |
| Aborted | none | `aborted` |

## Abort and first-move rules (verify)
- Either player can **abort** until both players have made their first move. After that, the Abort button becomes Resign.
- **First-move timer:** White has 30 s (default) to make the first move after the game starts; then Black has 30 s for theirs. If a player doesn't move in time, the game is aborted. The player who didn't move is noted (repeated no-shows → 5-min matchmaking cool-down later).
- Aborted games never change ratings or count toward the provisional 5.

## Draw offers
- A player can offer a draw on their own turn or the opponent's (verify). The offer is shown to the opponent until they move (a move declines it) or they press Accept/Decline.
- Max 3 draw offers per player per game (default), and not twice in a row without the opponent moving in between.
- Threefold and the 50-move rule are automatic, so no "claim draw" button in v1.

## Premoves
- Allowed on the opponent's turn. Exactly one queued premove (multi-premove later).
- The client sends the premove as a normal `game:move` the moment the opponent's move arrives. If illegal in the new position, it is dropped quietly.
- Right-click or Esc cancels the premove.

## Disconnects and abandonment (verify)
- Disconnect = no socket for that player for 5 s (default) during a started game.
- The opponent sees "Opponent disconnected" with a countdown. **Their clock keeps running** when it is their turn.
- After **60 s** (default) gone (or their clock running out, whichever first), the opponent gets a **"Claim win"** button (and a "Draw" option). If not claimed, the game continues until the absent player's clock runs out.
- Reconnecting within the time: the game resumes; the countdown disappears.
- If **both** disconnect: clocks keep running for the side to move; the game ends by timeout as usual.

## Reconnect
- On (re)connect the client sends `game:join { gameId }` and gets the full state: move list (SAN + UCI), current FEN, clocks, pending draw offer, status, last move, `serverNow`.
- Moves carry a `ply` number. A client that sends a move for an old ply gets `STALE_PLY` and the current state.
- Each move command has a client-made `moveId` (UUID); sending the same move twice is safe (idempotent).

## Rematch
- After `ended`, either player can offer a rematch (60 s window, default). Same time control and rated setting, colours swapped. Accepting creates a new game and sends `game:start` to both.
- Leaving the page cancels your rematch offer.

## Spectators
- Anyone can open `/game/<id>` for an in-progress game (unless private later). They join `game:<id>:watch`, receive moves and clocks. Spectator win-probability rules are in spec 05.

## Socket events (proposed)

| Dir | Event | Payload |
|---|---|---|
| C→S | `game:join` | `{ gameId }` → ack full `GameState` |
| C→S | `game:move` | `{ gameId, moveId, ply, uci, clientThinkMs, premove: boolean }` → ack `{ ok }` / `ILLEGAL_MOVE`, `NOT_YOUR_TURN`, `STALE_PLY`, `GAME_OVER` |
| S→C | `game:moved` | `{ gameId, ply, san, uci, fen, remainingMs, sideToMove, serverNow }` |
| S→C | `game:clock` | `{ gameId, remainingMs, sideToMove, serverNow }` |
| C→S | `game:abort` / `game:resign` | `{ gameId }` |
| C→S | `game:draw:offer` / `game:draw:accept` / `game:draw:decline` | `{ gameId }` |
| S→C | `game:draw:offered` / `game:draw:declined` | `{ gameId, by }` |
| S→C | `game:opponent:connection` | `{ gameId, connected, claimableAt? }` |
| C→S | `game:claim-win` / `game:claim-draw` | `{ gameId }` |
| S→C | `game:end` | `{ gameId, result: '1-0'|'0-1'|'1/2-1/2'|'*', termination, ratingChanges?, reviewQueued }` |
| C→S | `game:rematch:offer` / `accept` / `decline` | `{ gameId }` |
| S→C | `game:rematch:offered` / `declined` | `{ gameId, by }` |

## REST
| Method | Path | Purpose |
|---|---|---|
| GET | `/api/games/:id` | Finished game (PGN, players, clocks per move, result) |
| GET | `/api/users/:username/games?cursor&category&result` | Game history (paginated, 20 per page) |
| GET | `/api/games/:id/pgn` | Download PGN with `[%clk]` |

## UI
```
┌───────────────────────────────────────────┬─────────────────────┐
│  Opponent  ● online   1432?      [ 2:41 ] │  Moves (SAN table)  │
│ ┌───────────────────────────────────────┐ │  1. e4   e5         │
│ │                                       │ │  2. Nf3  Nc6        │
│ │               BOARD                   │ │  …                  │
│ │  (last move, check, premove, dots)    │ │                     │
│ └───────────────────────────────────────┘ │  [½ Draw] [⚑ Resign]│
│  You            1388           [ 2:57 ]   │  [Abort] (early)    │
└───────────────────────────────────────────┴─────────────────────┘
```
- States: connecting (skeleton board), waiting for first move (first-move countdown), playing, opponent disconnected banner, draw offered banner, ended modal (result, reason, rating change, Review / Rematch / New game), error (reconnecting… with spinner; after 30 s "Still trying").
- Sounds: move, capture, check, castle, promote, low time, game start/end: our own files.
- Board flips to the player's colour. Coordinates on. Move list keyboard-navigable (← → to step through; viewing history doesn't change the live game; a "back to live" chip appears).
- Mobile: board full width, clocks above/below, actions in a bottom bar.

## Persistence
- During the game: Redis `game:<id>` (hash: state JSON, version counter) + `game:<id>:moves` (list).
- At the end (one Postgres transaction): `Game`, all `Move` rows, rating updates (spec 01), `RatingHistory`. Then the review job is queued (spec 06) and the Redis keys expire after 10 min.
- If the Postgres write fails: retry with backoff. The Redis copy is kept until it succeeds (alert after 3 failures).

## Edge cases
- Promotion without a piece chosen: the client must send `uci` with the promotion letter; missing → `ILLEGAL_MOVE`.
- Two moves sent quickly from two tabs of the same player: the version counter means only the first is applied; the second gets `STALE_PLY`.
- A move arrives after `game:end`: `GAME_OVER`.
- The flag falls while a draw offer is pending: the flag wins (timeout rules).
- Resign on the opponent's turn: allowed.
- Server restart mid-game: the new owner rebuilds from Redis; clients reconnect and `game:join`.
- Checkmate delivered with the last 0.1 s on the clock: the move is processed first, so checkmate stands.

## Acceptance tests
1. **Given** a started game, **when** White sends an illegal move, **then** ack `ILLEGAL_MOVE`, state unchanged, nothing broadcast.
2. **Given** Fool's mate moves, **then** `game:end` with `0-1`, `checkmate`, ratings updated if rated.
3. **Given** a position repeated three times, **then** the game ends `1/2-1/2`, `repetition`.
4. **Given** White hasn't moved 30 s after start, **then** the game is `aborted` and ratings untouched.
5. **Given** Black disconnects for 60 s during their turn, **then** White sees "Claim win"; clicking it ends `1-0`, `abandoned`.
6. **Given** Black reconnects after 20 s, **then** `game:join` returns the same FEN and clocks within 50 ms of the server's.
7. **Given** the realtime instance owning the game is killed mid-game, **then** within 5 s another instance owns it and both players can continue.
8. **Given** a rematch is offered and accepted, **then** a new game starts with colours swapped and the same time control.
9. (Playwright) Two browsers play a scripted 3|2 game to checkmate; both see the same final PGN and the Review button.

## Out of scope (for now)
Chat in game (later, with moderation), takebacks (verify whether friend games allow them; v1: no), Chess960 and other variants, conditional premoves, tournaments.
