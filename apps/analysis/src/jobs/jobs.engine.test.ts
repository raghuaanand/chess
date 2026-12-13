import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { STARTING_FEN } from '@chess/chess-core'
import { EnginePool } from '../engine/pool.js'
import { runLiveEval } from './live-eval.js'
import { runPracticeMove } from './practice-move.js'
import { analyseGame } from './review.js'

const path = process.env['STOCKFISH_PATH'] ?? new URL('../../../../bin/stockfish', import.meta.url).pathname
let pool: EnginePool
beforeAll(async () => {
  pool = await EnginePool.start(path, 2)
})
afterAll(() => pool.close())

// Scholar's mate: 1.e4 e5 2.Bc4 Nc6 3.Qh5 Nf6?? 4.Qxf7#
const MOVES = ['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6', 'h5f7']

describe('jobs with real Stockfish', () => {
  it('reviews a short game: 3...Nf6 is a blunder, the final move is best, last position is terminal', async () => {
    const review = await analyseGame(pool, STARTING_FEN, MOVES, { depth: 12, multipv: 3, bookPlies: 2, result: '1-0' })
    expect(review.moves).toHaveLength(7)
    expect(review.moves[0]!.classification).toBe('book')
    expect(review.moves[5]!.classification).toBe('blunder')
    expect(['best', 'great', 'brilliant']).toContain(review.moves[6]!.classification)
    expect(review.graph).toHaveLength(8)
    // Mate maps to the ±1000 cp ceiling (Lichess convention), i.e. ~97.5 % for White, not 100 %.
    expect(review.graph[7]).toBeGreaterThan(0.97)
  }, 60_000)

  it('live eval publishes a White-POV result and drops stale jobs', async () => {
    const published: string[] = []
    const pub = { publish: async (_c: string, m: string) => void published.push(m) } as never
    const fen = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4'
    const base = { gameId: 'g1', ply: 6, initialFen: STARTING_FEN, moves: MOVES.slice(0, 6), fen, movetimeMs: 100 }
    const r = await runLiveEval({ ...base, deadline: Date.now() + 10_000 }, { pool, pub })
    expect(r?.score.mate).toBe(1)
    expect(r?.score.cp).toBe(1000)
    expect(r?.score.bestUci).toBe('h5f7')
    expect(published).toHaveLength(1)
    expect(await runLiveEval({ ...base, deadline: Date.now() - 1 }, { pool, pub })).toBeNull()
  }, 30_000)

  it('practice move: level 10 finds the mate; level 1 always returns a legal move', async () => {
    const job = { practiceId: 'p1', ply: 6, initialFen: STARTING_FEN, moves: MOVES.slice(0, 6), seed: 7 }
    expect((await runPracticeMove({ ...job, level: 10 }, { pool })).uci).toBe('h5f7')
    const weak = await runPracticeMove({ ...job, level: 1 }, { pool })
    expect(weak.uci).toMatch(/^[a-h][1-8][a-h][1-8][qrbn]?$/)
  }, 30_000)
})
