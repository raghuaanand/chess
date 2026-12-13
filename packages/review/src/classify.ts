import { DEFAULT_THRESHOLDS, type Thresholds } from './thresholds.js'
import type { Classification, MoveContext } from './types.js'

/** Plain EP-loss band (spec 06 table), ignoring the special classes. */
export function classifyByLoss(loss: number, t: Thresholds = DEFAULT_THRESHOLDS): Classification {
  if (loss <= t.excellent) return 'excellent'
  if (loss <= t.good) return 'good'
  if (loss <= t.inaccuracy) return 'inaccuracy'
  if (loss <= t.mistake) return 'mistake'
  return 'blunder'
}

export function isBrilliant(m: MoveContext, t: Thresholds = DEFAULT_THRESHOLDS): boolean {
  const b = t.brilliant
  if (m.loss > b.maxLoss) return false
  if (m.isForced || m.isRecapture) return false
  if (m.sacrificePoints < b.minSacPoints) return false
  if (m.epBefore >= b.alreadyWinning) return false
  if (m.epAfter < b.minEpAfter) return false
  return true
}

export function isGreat(m: MoveContext, t: Thresholds = DEFAULT_THRESHOLDS): boolean {
  const g = t.great
  if (m.loss > g.maxLoss) return false
  if (m.isForced || m.isRecapture) return false
  // "The only good move": the second-best move loses ≥ gap EP more (needs MultiPV ≥ 2).
  const onlyMove = m.pv2Ep !== null && m.epBefore - m.pv2Ep >= g.gap
  // "Turns the game": from losing to level-or-better.
  const turnsGame = m.epBefore < g.turnFrom && m.epAfter >= g.turnTo
  return onlyMove || turnsGame
}

export function isMiss(m: MoveContext, t: Thresholds = DEFAULT_THRESHOLDS): boolean {
  const x = t.miss
  if (m.epBeforeOpponentMove === null) return false
  const chanceGiven = m.epBeforeOpponentMove < x.beforeMax && m.epBefore >= x.chance
  return chanceGiven && m.loss >= x.minLoss && m.loss <= x.maxLoss
}

const WORSE_THAN_GOOD: ReadonlySet<Classification> = new Set(['inaccuracy', 'mistake', 'miss', 'blunder'])

/**
 * Classifies one move. Order (spec 06): Forced → Book → Brilliant → Great → Miss → Best → loss bands,
 * then the decided-position cap (both EP before and after ≥ 0.98 → at worst Good).
 */
export function classifyMove(m: MoveContext, t: Thresholds = DEFAULT_THRESHOLDS): Classification {
  if (m.isForced) return 'forced'
  if (m.inBook && !m.startedFromCustomFen && m.ply < t.bookMaxPly) return 'book'
  let c: Classification
  if (isBrilliant(m, t)) c = 'brilliant'
  else if (isGreat(m, t)) c = 'great'
  else if (isMiss(m, t)) c = 'miss'
  else if (m.isBest || m.loss <= t.bestTolerance) c = 'best'
  else c = classifyByLoss(m.loss, t)
  if (WORSE_THAN_GOOD.has(c) && m.epBefore >= t.decided && m.epAfter >= t.decided) c = 'good'
  return c
}
