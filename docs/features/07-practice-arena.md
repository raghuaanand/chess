# 07 · Practice Arena

## Goal
A place to practise against the computer from **any** starting point: the start, any position, any move of any game (your own or real players' games), or by stepping into a real game as one of its players. Practice games are unrated and can be reviewed like any other game.

## User stories
- I paste a FEN or a PGN, scrub to move 23, and press **Play from here**, choosing my colour and the computer's strength.
- I pick an opening ("Sicilian Najdorf") and start playing from its main position.
- From any of my past games, or from a review, I press **Practise from this position**.
- I browse a library of real games (masters and strong online players), open one, and either play from any move or choose **Play as White/Black**. The computer then plays the real player's moves until I play something different, and after that it plays on its own at about that player's strength.
- After the game I open its review.

## Starting points

| Source | How | Notes |
|---|---|---|
| Standard start | default | |
| FEN | paste; validated by `chess-core` (`validateFen`) | Refuse illegal positions (e.g. side not to move in check, pawns on rank 1/8, wrong king count) |
| PGN | paste or upload `.pgn` (≤ 1 MB, first game used, or pick from a list if several) | Move slider to choose the ply; headers shown |
| Opening | search by name or ECO code (open ECO dataset, e.g. lichess-org/chess-openings, CC0) | Starts after the last book move |
| My games | any finished game from my history, any ply | |
| Review | "Practise from here" button on any review position | |
| Library game | see "Game library" | |

## Computer opponent

### Strength levels
| Level | Label | Engine settings (Stockfish) (defaults, tuned in Phase 6) |
|---|---|---|
| 1 | ~400 | `Skill Level 0`, depth 1, plus 15 % random legal move |
| 2 | ~800 | `Skill Level 3`, depth 3 |
| 3 | ~1100 | `Skill Level 6`, movetime 100 ms |
| 4 | ~1350 | `UCI_LimitStrength true`, `UCI_Elo 1350` |
| 5 | ~1600 | `UCI_Elo 1600` |
| 6 | ~1900 | `UCI_Elo 1900` |
| 7 | ~2200 | `UCI_Elo 2200` |
| 8 | ~2500 | `UCI_Elo 2500` |
| 9 | ~2800 | `UCI_Elo 2800`, movetime 500 ms |
| 10 | Max | full strength, movetime 1 s |

- Stockfish's `UCI_Elo` has a minimum (check the engine version in use); levels below it use `Skill Level` and search limits instead.
- Labels are **approximate** and say so ("about 1600"). We calibrate them in Phase 6 by having levels play rated humans in casual games and fitting the results.
- **Human-like option (later):** a neural engine trained to play like humans of a given rating (e.g. Maia). It is only adopted after checking its licence (ADR needed) and its hosting cost.

### Time
- Practice can be untimed (default) or use any live time control. The computer uses its own time management, capped by its level's limits.
- Takebacks are allowed in practice (unlimited, default). Hints: "Show best move" (uses the engine; marks the game as "assisted").

## "Play the game as…" (real-game mode)
1. Pick a library game and a side (say White = you, Black = the historical player).
2. Optionally choose a start ply (default: move 1).
3. The opponent plays the **real** moves from the game while you play the same moves as history ("on book" indicator in the side panel). Each of your moves is compared with the real one:
   - Same move → continue on book. ✔ shown.
   - Different move → "You left the game at move 14 (real: Nf5)". From now on the computer plays at the historical player's rating (nearest level; uses `UCI_Elo` = their Elo, clamped to the engine's range).
4. At the end: result, review, and a "Your moves vs the real moves" summary (how many matched, and accuracy of both).

## Game library

| Source | Licence | Use |
|---|---|---|
| Lichess open database (database.lichess.org) | CC0 | Strong online players' games, filtered (both ≥ 2200 rated, ≥ 3+0) |
| Lichess Elite database (curated subset of the above) | Derived from CC0 data (check the page's terms before importing) | Main library source at launch |
| Other master-game collections (e.g. PGN Mentor, TWIC) | **Unknown / varies; must check before import** | Only after a licence check, noted in `docs/decisions/` |

- Import tool: `tools/` script that loads PGNs into `LibraryGame` (white, black, Elo, event, date, ECO, PGN, source).
- Search: player name (trigram), opening (ECO), year range, result, min rating. Paginated 25 per page.
- Famous-games collection: hand-picked list (public-domain historic games, e.g. 19th–20th century classics) with short descriptions written by us.

## Socket events and endpoints (proposed)

| Kind | Name | Payload |
|---|---|---|
| POST | `/api/practice` | `{ start: {type, fen?, pgn?, ply?, libraryGameId?, gameId?, eco?}, colour, level, timeControl?, mode: 'free'|'replay' }` → `{ practiceId }` |
| C→S | `practice:join` | `{ practiceId }` → ack: full practice state (used on reload or reconnect) |
| C→S | `practice:move` | `{ practiceId, ply, uci }` |
| S→C | `practice:moved` | `{ practiceId, ply, uci, san, fen, onBook?, deviation? }` |
| C→S | `practice:takeback` · `practice:hint` · `practice:resign` | `{ practiceId }` |
| S→C | `practice:end` | `{ practiceId, result, termination, gameId }` |
| GET | `/api/library/games?q&eco&from&to&minElo&cursor` | Library search |
| GET | `/api/openings?q=` | Opening search |

The computer's moves come from the `practice-move` analysis queue (high priority). Practice state is in Redis (`practice:<id>`, 24 h TTL). The finished game is saved as `Game` with `source = practice` and `rated = false`.

## UI
- **Setup screen:** tabs Position / PGN / Opening / My games / Library; a mini board preview with a ply slider; colour picker; strength slider with labels; time control (untimed default); **Start**.
- **Play screen:** like the live game, plus Takeback, Hint, and (in replay mode) an "on book" panel showing the real move after you move.
- States: setup errors (invalid FEN with the reason, empty PGN, game not found), engine thinking (small spinner on the opponent's clock), engine unavailable (retry; queue full message), ended.

## Edge cases
- FEN with a game already over (mate/stalemate): refused with the reason.
- PGN with variations or comments: main line only.
- Start ply is the last ply of a finished game: refused ("Game already over at this move").
- Replay mode where the real game ended by resignation/time: after the last real move, the computer continues at its level.
- User leaves mid-game: the practice game is kept for 24 h; can resume from "Continue practice".

## Acceptance tests
1. **Given** a PGN of 60 plies, **when** the user starts at ply 45 as Black at level 5, **then** the board shows the position after ply 45, the computer moves only when it is White's turn, and the game saves as unrated practice.
2. **Given** an illegal FEN (two white kings), **then** start is refused with `INVALID_FEN` and the reason.
3. **Given** replay mode as White, **when** the user plays the real moves for 10 plies, **then** the computer answers with the real moves; **when** the user plays a different move at ply 11, **then** the deviation is shown and the computer plays at the historical player's level.
4. **Given** a finished practice game, **when** Review is opened, **then** a full review is produced (spec 06) with no Book class if the start was a custom FEN.
5. **Given** level 1, **then** the computer answers in ≤ 1 s; level 10 in ≤ 1.5 s (excluding queueing).

## Out of scope (for now)
Puzzles, endgame trainer with tablebases, opening repertoire trainer, a coach bot that chats.
