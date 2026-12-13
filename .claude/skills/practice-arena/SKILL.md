---
name: practice-arena
description: Use when building the Practice Arena - starting a game against the computer from any position (FEN, PGN at move N, opening, own game, library game), setting computer strength, "play the game as" a real player and taking over, or importing and searching the real-games library.
---

# Practice Arena

## What a practice session is
```ts
interface PracticeSession {
  id: string; userId: string;
  start: { fen: string; history: string[]; source: StartSource };   // history = moves before the start point (for repetition rules + display)
  userColour: 'w' | 'b';
  opponent: { kind: 'engine'; level: EngineLevel } | { kind: 'replay'; libraryGameId: string; fallbackLevel: EngineLevel };
  timeControl: TimeControl | null;            // null = untimed
  showWinProbability: boolean;                // allowed here (see win-probability visibility rules)
}
```
Practice games are saved as `Game` with `source = 'practice'`, never rated, and can be reviewed like any game.

## Flow
1. Pick a start (`references/starting-positions.md`) → board shows the position and the moves that led there.
2. Pick opponent and strength (`references/computer-strength.md`) or "play as" (`references/play-as-real-player.md`).
3. Moves go over `practice:move` → `practice:moved` (spec 07; state in Redis `practice:<id>`, 24 h TTL). User moves are validated by `chess-core` in the browser and on the server; computer moves come from the `practice-move` queue (or Stockfish WASM in the browser later - see `stockfish/references/licensing.md` first).
4. End → offer Review, Retry from start, or Play from any move of this game.

## Game library
Real games to start from or replay: `references/game-library.md`.

## Rules
- Practice never touches ratings or the rating categories.
- Takebacks and hints are allowed in practice (setting); they mark the game "assisted" in its review.
