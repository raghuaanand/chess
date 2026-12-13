# Computer strength

Stockfish options (Stockfish 16+; check the exact range of the version we ship):
- `UCI_LimitStrength true` + `UCI_Elo <n>` - supported range about **1320-3190**. Calibrated by Stockfish against CCRL 40/4, so these "Elo" values are not our ratings - map them by testing.
- `Skill Level 0-20` - lower = more random mistakes; usable below the `UCI_Elo` floor.
- Search limits: `go nodes <n>` or `go movetime <ms>` make play weaker and faster.

## Our levels
`docs/features/07-practice-arena.md` → "Strength levels" holds the table (9 levels, ~400 to ~2800) and is the source of truth. Summary:
- Levels below the engine's `UCI_Elo` floor use `Skill Level` plus depth/movetime limits (and level 1 adds random legal moves).
- Levels from about 1350 up use `UCI_LimitStrength true` + `UCI_Elo`.
- Labels say "about 1600" - they are approximate until calibrated.
- "Play as a real player" fallback: `UCI_Elo` = the historical player's Elo, clamped to the engine's range.

Tuning method: play many games between our level k and Stockfish at known `UCI_Elo`, and between levels, and fit the displayed rating so expected scores match (Glicko expected score). Then compare with real users' results vs each level once we have data, and shift the labels.

## Human-like play (optional, later)
"Maia" networks (trained on Lichess games per rating band, run with Lc0) play more human mistakes than a weakened Stockfish. Check the licence of the weights and of Lc0 (GPL-3) before use - server-side only, same as Stockfish.

## Think time
Add a small random delay (300-1500 ms, scaled by the time control) so the computer doesn't answer instantly; never count this delay against the user's clock.
