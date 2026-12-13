# Game library

## Sources
| Source | Licence | Use |
|---|---|---|
| Lichess open database (database.lichess.org) | CC0 | millions of real games with ratings and clocks; filter e.g. both players ≥ 2000 for a "strong games" set |
| Our own users' public games | our terms of service must allow it | "Top games this week" |
| Historic master games (pre-1950 etc.) | the moves are facts; **collections and annotations may be copyrighted** | only import from sources whose licence we've recorded |
| `lichess-org/chess-openings` | CC0 | opening names / ECO for Book moves and search |

Record every source with URL, licence and date in `packages/db/seed/library-sources.md`.

## Import pipeline (tools/ or apps/analysis job)
1. Download a monthly file (`.pgn.zst`), stream-decompress, parse PGN game by game (don't load the file into memory).
2. Filter (ratings, time control, minimum length, no abandoned games).
3. Insert into `LibraryGame` in batches of 1 000 with `COPY` or `createMany`; store moves as a space-separated UCI string plus the PGN.
4. Index: `white`, `black` (trigram for search), `eco`, `date`, `whiteElo/blackElo`.
5. Opening tag: compute from moves with the openings dataset.

## Search
By player name, opening/ECO, year range, rating range, result. Paginate with keyset (`id > lastId`), never `OFFSET` on big tables.
