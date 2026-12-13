import type { SearchRequest } from '../engine/engine.js'

/** Engine range of Stockfish 19's UCI_Elo (checked with `uci`). */
export const ENGINE_ELO_MIN = 1320
export const ENGINE_ELO_MAX = 3190

export type LevelSettings = Omit<SearchRequest, 'fen' | 'moves'> & { randomMoveChance: number; label: number | 'max' }

/** Spec 07 strength table (defaults; calibrated in Phase 6). */
export const LEVELS: Record<number, LevelSettings> = {
  1: { label: 400, skillLevel: 0, limit: { depth: 1 }, randomMoveChance: 0.15 },
  2: { label: 800, skillLevel: 3, limit: { depth: 3 }, randomMoveChance: 0 },
  3: { label: 1100, skillLevel: 6, limit: { movetime: 100 }, randomMoveChance: 0 },
  4: { label: 1350, elo: 1350, limit: { movetime: 300 }, randomMoveChance: 0 },
  5: { label: 1600, elo: 1600, limit: { movetime: 300 }, randomMoveChance: 0 },
  6: { label: 1900, elo: 1900, limit: { movetime: 300 }, randomMoveChance: 0 },
  7: { label: 2200, elo: 2200, limit: { movetime: 300 }, randomMoveChance: 0 },
  8: { label: 2500, elo: 2500, limit: { movetime: 300 }, randomMoveChance: 0 },
  9: { label: 2800, elo: 2800, limit: { movetime: 500 }, randomMoveChance: 0 },
  10: { label: 'max', limit: { movetime: 1000 }, randomMoveChance: 0 },
}

/** "Play the game as…" after deviation: the historical player's Elo, clamped; below the engine minimum use the nearest level. */
export function settingsForElo(elo: number): LevelSettings {
  if (elo >= ENGINE_ELO_MIN) {
    return { label: elo, elo: Math.min(ENGINE_ELO_MAX, Math.round(elo)), limit: { movetime: 300 }, randomMoveChance: 0 }
  }
  const lowLevels = [1, 2, 3] as const
  const nearest = lowLevels.reduce((best, l) =>
    Math.abs((LEVELS[l]!.label as number) - elo) < Math.abs((LEVELS[best]!.label as number) - elo) ? l : best,
  )
  return LEVELS[nearest]!
}

/** Deterministic PRNG (mulberry32) so seeded jobs are reproducible. */
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
