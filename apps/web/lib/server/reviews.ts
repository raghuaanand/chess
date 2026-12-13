import 'server-only'
import { Queue } from 'bullmq'
import type { z } from 'zod'
import { Redis } from 'ioredis'
import { db } from '@chess/db'
import { replay } from '@chess/chess-core'
import { jobs, type rest, type ReviewBody } from '@chess/protocol'
import { env } from '../env'

/** EPD = the first four FEN fields (how the Opening table is keyed). */
export const epdOf = (fen: string) => fen.split(' ').slice(0, 4).join(' ')

/** The deepest named opening reached by the move list (book positions only, max 30 plies). */
export async function openingFor(initialFen: string, ucis: readonly string[]): Promise<{ eco: string; name: string } | null> {
  const epds: string[] = []
  const max = Math.min(ucis.length, 30)
  for (let i = 1; i <= max; i++) {
    try {
      epds.push(epdOf(replay(initialFen, ucis.slice(0, i)).fen))
    } catch {
      break
    }
  }
  if (epds.length === 0) return null
  const rows = await db().opening.findMany({ where: { epd: { in: epds } }, select: { eco: true, name: true, epd: true } })
  const byEpd = new Map(rows.map((r) => [r.epd, r]))
  for (let i = epds.length - 1; i >= 0; i--) {
    const r = byEpd.get(epds[i]!)
    if (r) return { eco: r.eco, name: r.name }
  }
  return null
}

const asArray = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])

/** The latest stored review for a game, shaped as the protocol ReviewBody, or null. */
export async function loadReview(gameId: string): Promise<ReviewBody | null> {
  const row = await db().review.findFirst({ where: { gameId }, orderBy: [{ createdAt: 'desc' }, { depth: 'desc' }] })
  if (!row) return null
  const game = await db().game.findUnique({
    where: { id: gameId },
    select: { initialFen: true, moves: { select: { uci: true }, orderBy: { ply: 'asc' } } },
  })
  const summary = (row.summary ?? {}) as { counts?: unknown; graph?: unknown; tooShort?: unknown }
  const counts = (summary.counts ?? { w: {}, b: {} }) as ReviewBody['counts']
  const body: ReviewBody = {
    gameId,
    engineVersion: row.engineVersion,
    depth: row.depth,
    multipv: row.multipv,
    thresholdsVersion: row.thresholdsVersion,
    moves: asArray(row.perMove) as ReviewBody['moves'],
    accuracy: { w: row.accuracyWhite < 0 ? null : row.accuracyWhite, b: row.accuracyBlack < 0 ? null : row.accuracyBlack },
    tooShort: summary.tooShort === true,
    counts: { w: counts.w ?? {}, b: counts.b ?? {} },
    keyMoments: asArray(row.keyMoments) as ReviewBody['keyMoments'],
    graph: asArray(summary.graph) as ReviewBody['graph'],
    opening: game ? await openingFor(game.initialFen, game.moves.map((m) => m.uci)) : null,
    createdAt: row.createdAt.toISOString(),
  }
  return body
}

let queue: Queue | undefined
function reviewQueue(): Queue {
  queue ??= new Queue(jobs.QUEUE_NAMES.review, {
    connection: new Redis(env.redisUrl, { maxRetriesPerRequest: null }),
    prefix: `${process.env['REALTIME_KEY_PREFIX'] ?? ''}bull`,
  })
  return queue
}

const bullJobId = (id: string) => id.replace(/:/g, '_')

/** Where the review job stands, for the 202 body. */
export async function reviewStatus(gameId: string): Promise<z.infer<typeof rest.ReviewPendingResponse>> {
  const job = await reviewQueue().getJob(bullJobId(jobs.jobIds.review(gameId)))
  if (!job) return { status: 'unavailable' }
  const state = await job.getState()
  if (state === 'failed') return { status: 'failed' }
  if (state === 'active') {
    const p = job.progress as { done?: number; total?: number } | number
    return typeof p === 'object' && p && typeof p.done === 'number' && typeof p.total === 'number'
      ? { status: 'in_progress', done: p.done, total: p.total }
      : { status: 'in_progress' }
  }
  if (state === 'completed') return { status: 'unavailable' }
  return { status: 'queued' }
}

/** (Re)queue a review. A finished or failed job with the same id is removed first so it runs again. */
export async function queueReview(gameId: string, requestedBy: string): Promise<z.infer<typeof rest.ReviewRequestResponse>> {
  const id = bullJobId(jobs.jobIds.review(gameId))
  const q = reviewQueue()
  const existing = await q.getJob(id)
  if (existing) {
    const state = await existing.getState()
    if (state === 'active' || state === 'waiting' || state === 'delayed' || state === 'prioritized') return { status: 'queued' }
    await existing.remove().catch(() => undefined)
  }
  await q.add('review', jobs.ReviewJob.parse({ gameId, depth: 18, multipv: 3, requestedBy }), {
    jobId: id,
    removeOnComplete: 1000,
    removeOnFail: 1000,
  })
  return { status: 'queued' }
}
