import { NextResponse } from 'next/server'
import { db } from '@chess/db'
import { rest, ReviewBody } from '@chess/protocol'
import { errorResponse, okResponse, withUser } from '@/lib/server/http'
import { rateLimit } from '@/lib/server/redis'
import { loadReview, queueReview, reviewStatus } from '@/lib/server/reviews'

type Ctx = { params: Promise<{ id: string }> }

async function finishedGame(id: string) {
  return db().game.findUnique({ where: { id }, select: { id: true, status: true, whiteId: true, blackId: true } })
}

// GET /api/games/:id/review → 200 ReviewBody, or 202 { status } while queued / running (spec 06).
export const GET = withUser<Ctx>(async (_req, _user, ctx) => {
  const { id } = await ctx.params
  const game = await finishedGame(id)
  if (!game) return errorResponse('GAME_NOT_FOUND')
  const review = await loadReview(id)
  if (review) return okResponse(ReviewBody, review)
  if (game.status !== 'ended') return okResponse(rest.ReviewPendingResponse, { status: 'unavailable' }, 202)
  return okResponse(rest.ReviewPendingResponse, await reviewStatus(id), 202)
})

// HEAD: 200 when a review exists, 202 otherwise (cheap check for the "Review game" button).
export const HEAD = withUser<Ctx>(async (_req, _user, ctx) => {
  const { id } = await ctx.params
  const row = await db().review.findFirst({ where: { gameId: id }, select: { gameId: true } })
  return new NextResponse(null, { status: row ? 200 : 202, headers: { 'cache-control': 'no-store' } })
})

// POST /api/games/:id/review → 202 { status: 'queued' } ((re)queue the analysis).
export const POST = withUser<Ctx>(async (_req, user, ctx) => {
  const { id } = await ctx.params
  const game = await finishedGame(id)
  if (!game) return errorResponse('GAME_NOT_FOUND')
  if (game.status !== 'ended') return errorResponse('NOT_ALLOWED', 'The game is not finished')
  if (!(await rateLimit(`review:${user.id}`, 10, 60))) return errorResponse('RATE_LIMITED')
  return okResponse(rest.ReviewRequestResponse, await queueReview(id, user.id), 202)
})
