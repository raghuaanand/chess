import { applyUci, DAY_MS, newGame, pgnTimeControl, toPgn } from '@chess/chess-core'
import { isProvisional, rateGame, type Score } from '@chess/rating'
import type { Ctx } from '../ctx.js'
import { ratingFor, type PlayerRating } from '../players.js'
import type { GameRecord } from './types.js'

export type RatingChangeOut = NonNullable<GameRecord['ratingChanges']>[number]

const scoreOf = (result: string): Score | null =>
  result === '1-0' ? 1 : result === '0-1' ? 0 : result === '1/2-1/2' ? 0.5 : null

const daysSince = (d: Date | null, now: number) => (d ? Math.max(0, (now - d.getTime()) / DAY_MS) : 0)

const pgnDate = (ms: number) => new Date(ms).toISOString().slice(0, 10).replace(/-/g, '.')

export function buildPgn(g: GameRecord): string {
  const result = g.end?.result ?? '*'
  return toPgn({
    headers: {
      Event: g.rated ? 'Rated game' : 'Casual game',
      Site: 'chess-platform',
      Date: pgnDate(g.startedAt ?? g.createdAt),
      White: g.white.username,
      Black: g.black.username,
      Result: result,
      WhiteElo: String(g.white.rating),
      BlackElo: String(g.black.rating),
      TimeControl: pgnTimeControl(g.timeControl),
      Termination: g.end?.termination ?? 'unterminated',
    },
    initialFen: g.initialFen,
    moves: g.moves.map((m) => m.uci),
    // mover's clock after each move (White moves on even plies from the standard start)
    clocksMs: g.timeControl.kind === 'live' ? g.moves.map((m, i) => (i % 2 === 0 ? m.clockW : m.clockB)) : undefined,
    result,
  })
}

/**
 * Game end persistence (spec 04 "Persistence"): Game + Moves + Ratings + RatingHistory in ONE transaction.
 * Returns the rating changes for `game:end`. Safe to call twice: the Game row id is the primary key.
 */
export async function persistGame(ctx: Ctx, g: GameRecord): Promise<RatingChangeOut[] | undefined> {
  const now = ctx.cfg.now()
  const ended = g.status === 'ended'
  const score = ended && g.end?.result ? scoreOf(g.end.result) : null
  let ratings: { w: PlayerRating; b: PlayerRating; after: { w: number; b: number; rdW: number; rdB: number } } | null = null
  if (g.rated && score !== null) {
    const [w, b] = await Promise.all([ratingFor(ctx, g.white.userId, g.category), ratingFor(ctx, g.black.userId, g.category)])
    const r = rateGame(w, b, score, {
      daysInactiveWhite: daysSince(w.lastPlayedAt, now),
      daysInactiveBlack: daysSince(b.lastPlayedAt, now),
    })
    ratings = { w, b, after: { w: r.white.rating, b: r.black.rating, rdW: r.white.rd, rdB: r.black.rd } }
  }

  // Moves with the position after each one.
  let pos = newGame(g.initialFen)
  const moveRows = g.moves.map((m, ply) => {
    const r = applyUci(pos, m.uci)
    if (!r.ok) throw new Error(`stored move ${m.uci} at ply ${ply} is illegal`)
    pos = r.state
    return {
      gameId: g.id,
      ply,
      san: m.san,
      uci: m.uci,
      fenAfter: r.state.fen,
      clockWhiteMs: g.timeControl.kind === 'live' ? m.clockW : null,
      clockBlackMs: g.timeControl.kind === 'live' ? m.clockB : null,
      moveTimeMs: m.moveTimeMs,
      at: new Date(m.at),
    }
  })

  const tc = g.timeControl
  const gameData = {
    whiteId: g.white.userId,
    blackId: g.black.userId,
    baseMs: tc.kind === 'live' ? tc.baseMs : null,
    incrementMs: tc.kind === 'live' ? tc.incrementMs : null,
    daysPerMove: tc.kind === 'daily' ? tc.daysPerMove : null,
    category: g.category,
    rated: g.rated,
    evalOptIn: g.evalOptIn,
    status: g.status,
    result: g.end?.result ?? null,
    termination: g.end?.termination ?? null,
    initialFen: g.initialFen,
    pgn: buildPgn(g),
    startedAt: g.startedAt ? new Date(g.startedAt) : null,
    endedAt: new Date(g.endedAt ?? now),
    whiteRatingBefore: ratings ? Math.round(ratings.w.rating) : g.white.rating,
    blackRatingBefore: ratings ? Math.round(ratings.b.rating) : g.black.rating,
    whiteRatingAfter: ratings ? ratings.after.w : null,
    blackRatingAfter: ratings ? ratings.after.b : null,
    source: 'live' as const,
  }

  await ctx.db.$transaction(async (tx) => {
    const exists = await tx.game.findUnique({ where: { id: g.id }, select: { id: true } })
    if (exists) return
    await tx.game.create({ data: { id: g.id, ...gameData } })
    if (moveRows.length) await tx.move.createMany({ data: moveRows })
    if (ratings) {
      for (const [c, userId] of [['w', g.white.userId], ['b', g.black.userId]] as const) {
        const before = ratings[c]
        const after = c === 'w' ? ratings.after.w : ratings.after.b
        const rdAfter = Math.round(c === 'w' ? ratings.after.rdW : ratings.after.rdB)
        const gamesPlayed = before.gamesPlayed + 1
        await tx.rating.upsert({
          where: { userId_category: { userId, category: g.category } },
          create: { userId, category: g.category, rating: after, rd: rdAfter, gamesPlayed, provisional: isProvisional(gamesPlayed), lastPlayedAt: new Date(now) },
          update: { rating: after, rd: rdAfter, gamesPlayed, provisional: isProvisional(gamesPlayed), lastPlayedAt: new Date(now) },
        })
        await tx.ratingHistory.create({
          data: { userId, category: g.category, gameId: g.id, before: Math.round(before.rating), after, rdAfter },
        })
      }
    }
    if (g.challengeId) {
      await tx.challenge.updateMany({ where: { id: g.challengeId }, data: { gameId: g.id } })
    }
  })

  if (!ratings) return undefined
  return (['w', 'b'] as const).map((c) => {
    const before = Math.round(ratings[c].rating)
    const after = c === 'w' ? ratings.after.w : ratings.after.b
    return {
      userId: c === 'w' ? g.white.userId : g.black.userId,
      before,
      after,
      delta: after - before,
      provisional: isProvisional(ratings[c].gamesPlayed + 1),
    }
  })
}
