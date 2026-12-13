import { afterAll, describe, expect, it } from 'vitest'
import { EnginePool } from './pool.js'

const path = process.env['STOCKFISH_PATH'] ?? new URL('../../../../bin/stockfish', import.meta.url).pathname

describe('real Stockfish', () => {
  let pool: EnginePool
  afterAll(() => pool?.close())

  it('finds mate in one and returns multipv lines with wdl', async () => {
    pool = await EnginePool.start(path, 1)
    // White to move: Qh5xf7# (scholar's mate pattern)
    const fen = 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4'
    const r = await pool.search({ fen, limit: { depth: 10 }, multipv: 2 })
    expect(r.bestmove).toBe('h5f7')
    expect(r.lines[0]?.mate).toBe(1)
    expect(r.lines).toHaveLength(2)
    expect(r.lines[0]?.wdl).toHaveLength(3)
    expect(pool.engineName).toMatch(/Stockfish/)
  }, 30_000)
})
