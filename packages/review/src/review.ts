import { Chess } from 'chess.js'
import { expectedPointsFor, winPercentFromEval, type EngineEval } from '@chess/winprob'
import { gameAccuracy, moveAccuracy } from './accuracy.js'
import { classifyMove } from './classify.js'
import { keyMoments } from './key-moments.js'
import { parseUci, sacrificePoints } from './material.js'
import { DEFAULT_THRESHOLDS, type Thresholds } from './thresholds.js'
import {
  CLASSIFICATIONS,
  type ClassCounts,
  type Classification,
  type Colour,
  type MoveContext,
  type MoveReview,
  type PositionAnalysis,
  type Review,
  type ReviewInput,
} from './types.js'

export class ReviewInputError extends Error {}

/** White-POV eval of a position: the best line, or the board result for terminal positions. */
export function positionEval(p: PositionAnalysis | undefined, sideToMove: Colour): EngineEval | null {
  if (!p) return null
  if (p.terminal === 'checkmate') return { mate: sideToMove === 'w' ? -1 : 1 }
  if (p.terminal === 'draw') return { cp: 0 }
  const best = p.lines[0]
  if (!best) return null
  return { cp: best.cp ?? null, mate: best.mate ?? null }
}

const emptyCounts = (): ClassCounts =>
  Object.fromEntries(CLASSIFICATIONS.map((c) => [c, 0])) as ClassCounts

/**
 * Builds the full review for a finished game (spec 06). Pure: data in, data out.
 * The analysis worker supplies MultiPV engine lines for every position (White POV scores).
 */
export function buildReview(input: ReviewInput, t: Thresholds = DEFAULT_THRESHOLDS): Review {
  const { moves, positions } = input
  if (positions.length !== moves.length + 1)
    throw new ReviewInputError(`positions must have moves + 1 entries (got ${positions.length} for ${moves.length})`)

  const chess = new Chess(input.initialFen)
  const startColour = chess.turn() as Colour
  const custom = input.startedFromCustomFen ?? false
  const bookPlies = custom ? 0 : (input.bookPlies ?? 0)

  // Replay once to get FENs, SAN, legal-move counts and captures.
  type Step = { fenBefore: string; colour: Colour; san: string; legalCount: number; captureSquare: string | null }
  const steps: Step[] = []
  for (const [i, uci] of moves.entries()) {
    const fenBefore = chess.fen()
    const colour = chess.turn() as Colour
    const legalCount = chess.moves().length
    let res
    try {
      res = chess.move(parseUci(uci))
    } catch {
      throw new ReviewInputError(`illegal move ${uci} at ply ${i}`)
    }
    steps.push({ fenBefore, colour, san: res.san, legalCount, captureSquare: res.captured ? res.to : null })
  }
  const sideToMoveAt = (i: number): Colour =>
    i < steps.length ? steps[i]!.colour : (chess.turn() as Colour)

  const evals = positions.map((p, i) => positionEval(p, sideToMoveAt(i)))
  const whiteEp = evals.map((e) => (e ? expectedPointsFor(e, 'w') : null))
  const winPctWhite = evals.map((e) => (e ? winPercentFromEval(e) : null))

  const reviews: MoveReview[] = []
  const forced = new Set<number>()
  for (const [i, uci] of moves.entries()) {
    const step = steps[i]!
    const before = evals[i]
    const after = evals[i + 1]
    const lines = positions[i]!.lines
    const isForced = step.legalCount === 1
    if (isForced) forced.add(i)
    const bestLine = lines[0] ?? null
    const best = bestLine ? sanLine(step.fenBefore, bestLine.pv.length ? bestLine.pv : [bestLine.uci]) : null

    if (!before || !after) {
      reviews.push({
        ply: i,
        colour: step.colour,
        uci,
        san: step.san,
        fenBefore: step.fenBefore,
        classification: isForced ? 'forced' : null,
        epLoss: null,
        epBefore: null,
        epAfter: null,
        accuracy: null,
        best: best && bestLine ? { uci: bestLine.uci, san: best[0] ?? '', line: best } : null,
        evalAfter: after ?? null,
        lines,
      })
      continue
    }

    const epBefore = expectedPointsFor(before, step.colour)
    const epAfter = expectedPointsFor(after, step.colour)
    const loss = Math.max(0, epBefore - epAfter)
    const second = lines[1]
    const prevEval = i > 0 ? evals[i - 1] : null
    const prevStep = i > 0 ? steps[i - 1] : null
    const ctx: MoveContext = {
      ply: i,
      mover: step.colour,
      epBefore,
      epAfter,
      loss,
      isBest: bestLine?.uci === uci,
      pv2Ep: second ? expectedPointsFor(second, step.colour) : null,
      epBeforeOpponentMove: prevEval ? expectedPointsFor(prevEval, step.colour) : null,
      inBook: i < bookPlies,
      isForced,
      isRecapture: !!(prevStep?.captureSquare && step.captureSquare === prevStep.captureSquare),
      sacrificePoints: sacrificePoints(
        step.fenBefore,
        uci,
        positions[i + 1]!.lines[0]?.pv ?? [],
        t.brilliant.pvHorizonPlies,
      ),
      startedFromCustomFen: custom,
    }
    const classification = classifyMove(ctx, t)
    const wb = winPercentFromEval(before)
    const wa = winPercentFromEval(after)
    const moverBefore = step.colour === 'w' ? wb : 100 - wb
    const moverAfter = step.colour === 'w' ? wa : 100 - wa
    reviews.push({
      ply: i,
      colour: step.colour,
      uci,
      san: step.san,
      fenBefore: step.fenBefore,
      classification,
      epLoss: loss,
      epBefore,
      epAfter,
      accuracy: isForced ? null : moveAccuracy(moverBefore, moverAfter),
      best: best && bestLine ? { uci: bestLine.uci, san: best[0] ?? '', line: best } : null,
      evalAfter: after,
      lines,
    })
  }

  const tooShort = moves.length < 6
  const accuracy = tooShort ? { w: null, b: null } : gameAccuracy(winPctWhite, startColour, forced)
  const counts = { w: emptyCounts(), b: emptyCounts() }
  for (const r of reviews) if (r.classification) counts[r.colour][r.classification as Classification] += 1

  return {
    thresholdsVersion: t.version,
    moves: reviews,
    accuracy,
    tooShort,
    counts,
    keyMoments: keyMoments(
      whiteEp,
      reviews.map((r) => ({
        colour: r.colour,
        classification: r.classification,
        epBefore: r.epBefore,
        epAfter: r.epAfter,
      })),
      input.result,
    ),
    graph: whiteEp,
  }
}

/** SAN for a UCI line from a position; stops at the first move that can't be played. */
export function sanLine(fen: string, uciLine: readonly string[]): string[] {
  const c = new Chess(fen)
  const out: string[] = []
  for (const u of uciLine) {
    try {
      out.push(c.move(parseUci(u)).san)
    } catch {
      break
    }
  }
  return out
}
