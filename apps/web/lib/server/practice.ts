import 'server-only'
import { randomInt, randomUUID } from 'node:crypto'
import type { z } from 'zod'
import { db } from '@chess/db'
import { STARTING_FEN, parsePgn } from '@chess/chess-core'
import type { rest } from '@chess/protocol'
import { buildPracticeRecord, sourceFromFen, sourceFromPgn, type BuildResult, type Source } from '@/features/practice/record'
import { redis } from './redis'

const PRACTICE_TTL_MS = 24 * 3600_000 // same as realtime PRACTICE_TTL_MS (spec 07)

type Start = z.infer<typeof rest.PracticeStart>
type Resolved = { ok: true; source: Source; ply: number } | { ok: false; message: string }

/** Turn a start choice into a real game / line plus the ply to start from. */
export async function resolveStart(start: Start, userId: string): Promise<Resolved> {
  switch (start.type) {
    case 'standard':
      return { ok: true, source: { initialFen: STARTING_FEN, moves: [] }, ply: 0 }
    case 'fen': {
      const s = sourceFromFen(start.fen)
      return s ? { ok: true, source: s, ply: 0 } : { ok: false, message: 'That FEN is not a legal position' }
    }
    case 'pgn': {
      const s = sourceFromPgn(start.pgn)
      return s ? { ok: true, source: s, ply: start.ply } : { ok: false, message: 'Could not read that PGN' }
    }
    case 'opening': {
      const rows = await db().opening.findMany({
        where: { eco: start.eco, ...(start.name ? { name: start.name } : {}) },
        select: { uci: true },
        take: 50,
      })
      const row = rows.sort((a, b) => a.uci.length - b.uci.length)[0]
      if (!row) return { ok: false, message: 'Unknown opening' }
      const moves = row.uci.split(' ').filter(Boolean)
      return { ok: true, source: { initialFen: STARTING_FEN, moves }, ply: moves.length }
    }
    case 'game': {
      const g = await db().game.findUnique({
        where: { id: start.gameId },
        select: {
          status: true,
          whiteId: true,
          blackId: true,
          initialFen: true,
          whiteRatingBefore: true,
          blackRatingBefore: true,
          moves: { select: { uci: true }, orderBy: { ply: 'asc' } },
        },
      })
      // Your own finished games only (spec 07 "my games").
      if (!g || g.status !== 'ended' || (g.whiteId !== userId && g.blackId !== userId)) return { ok: false, message: 'Game not found' }
      return {
        ok: true,
        source: { initialFen: g.initialFen, moves: g.moves.map((m) => m.uci), elo: { w: g.whiteRatingBefore, b: g.blackRatingBefore } },
        ply: start.ply,
      }
    }
    case 'library': {
      const g = await db().libraryGame.findUnique({ where: { id: start.libraryGameId } })
      if (!g) return { ok: false, message: 'Library game not found' }
      try {
        const p = parsePgn(g.pgn)
        return {
          ok: true,
          source: { initialFen: p.initialFen, moves: p.moves, elo: { w: g.whiteElo, b: g.blackElo }, libraryGameId: g.id },
          ply: start.ply,
        }
      } catch {
        return { ok: false, message: 'That library game could not be read' }
      }
    }
  }
}

export async function createPractice(userId: string, req: z.infer<typeof rest.PracticeCreateRequest>): Promise<BuildResult> {
  const r = await resolveStart(req.start, userId)
  if (!r.ok) return r
  const built = buildPracticeRecord({
    id: randomUUID().replace(/-/g, '').slice(0, 16),
    userId,
    source: r.source,
    ply: r.ply,
    colour: req.colour,
    level: req.level,
    mode: req.mode,
    now: Date.now(),
    seed: randomInt(0, 2 ** 31 - 1),
  })
  if (!built.ok) return built
  // Same layout as realtime's cas.ts: HSET practice:<id> v 1 s <json> (realtime keyPrefix is '' outside tests).
  const key = `practice:${built.doc.id}`
  await redis().multi().hset(key, 'v', '1', 's', JSON.stringify(built.doc)).pexpire(key, PRACTICE_TTL_MS).exec()
  return built
}

