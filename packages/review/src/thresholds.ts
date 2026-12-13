/**
 * Classification thresholds (spec 06). EP = expected points for the mover, 0..1.
 * The EP-loss bands are Chess.com's published bands as far as we know — (verify), see
 * docs/research/chesscom-parity.md. Brilliant / Great / Miss parameters are OUR definitions.
 *
 * Change these only via packages/review/.claude/skills/tune-classification: run the fixtures,
 * show the diff, bump `version`, add a CHANGELOG entry. Stored reviews keep their version.
 */
export interface Thresholds {
  version: number
  /** A non-top move within this loss still counts as Best (rounding). */
  bestTolerance: number
  excellent: number
  good: number
  inaccuracy: number
  mistake: number
  /** Book only before this ply (0-based). */
  bookMaxPly: number
  /** Both EP before and after ≥ this → at worst Good. */
  decided: number
  brilliant: { maxLoss: number; minSacPoints: number; pvHorizonPlies: number; alreadyWinning: number; minEpAfter: number }
  great: { maxLoss: number; gap: number; turnFrom: number; turnTo: number }
  miss: { beforeMax: number; chance: number; minLoss: number; maxLoss: number }
}

export const THRESHOLDS_VERSION = 1

export const DEFAULT_THRESHOLDS: Thresholds = {
  version: THRESHOLDS_VERSION,
  bestTolerance: 0.005,
  excellent: 0.02, // (verify)
  good: 0.05, // (verify)
  inaccuracy: 0.1, // (verify)
  mistake: 0.2, // (verify) — above this: Blunder
  bookMaxPly: 20,
  decided: 0.98,
  brilliant: { maxLoss: 0.02, minSacPoints: 2, pvHorizonPlies: 6, alreadyWinning: 0.97, minEpAfter: 0.5 },
  great: { maxLoss: 0.02, gap: 0.1, turnFrom: 0.4, turnTo: 0.5 },
  miss: { beforeMax: 0.6, chance: 0.8, minLoss: 0.1, maxLoss: 0.2 },
}
