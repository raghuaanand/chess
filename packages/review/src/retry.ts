import { expectedPointsFor } from '@chess/winprob'
import { DEFAULT_THRESHOLDS, type Thresholds } from './thresholds.js'
import type { Colour, EngineLine } from './types.js'

export type RetryVerdict = 'correct' | 'good' | 'try-again' | 'unknown'

/**
 * Judges a "Retry this mistake" attempt in the browser from the stored MultiPV lines, with no engine
 * call (spec 06, acceptance 6). Best/Excellent/Great → correct; Good → good; worse → try-again.
 * 'unknown' means the move is not among the stored lines: the caller asks `practice-move` (≤ 300 ms).
 */
export function judgeRetry(
  lines: readonly EngineLine[],
  mover: Colour,
  uci: string,
  t: Thresholds = DEFAULT_THRESHOLDS,
): RetryVerdict {
  const best = lines[0]
  if (!best) return 'unknown'
  if (best.uci === uci) return 'correct'
  const line = lines.find((l) => l.uci === uci)
  if (!line) return 'unknown'
  const loss = Math.max(0, expectedPointsFor(best, mover) - expectedPointsFor(line, mover))
  if (loss <= t.excellent) return 'correct'
  if (loss <= t.good) return 'good'
  return 'try-again'
}
