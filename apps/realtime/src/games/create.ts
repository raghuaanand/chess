import { categoryOf, startClock, STARTING_FEN, type Colour, type TimeControl } from '@chess/chess-core'
import { randomUUID } from 'node:crypto'
import { casSet } from '../cas.js'
import type { Ctx } from '../ctx.js'
import { rooms } from '../keys.js'
import { playerInfo } from '../players.js'
import { startDailyClock } from './daily.js'
import { clockFields } from './view.js'
import type { GameRecord } from './types.js'

export interface NewGame {
  whiteId: string
  blackId: string
  timeControl: TimeControl
  rated: boolean
  /** Both players agreed to live win % (casual only, spec 05). */
  evalOptIn?: boolean
  challengeId?: string
}

export const newGameId = () => randomUUID().replace(/-/g, '').slice(0, 16)

/** Create a game in Redis and send `game:start` to both players (spec 02 "Accepting", spec 04). */
export async function createGame(ctx: Ctx, input: NewGame, id = newGameId()): Promise<GameRecord> {
  const category = categoryOf(input.timeControl)
  const [white, black] = await Promise.all([
    playerInfo(ctx, input.whiteId, category),
    playerInfo(ctx, input.blackId, category),
  ])
  if (!white || !black) throw new Error('player not found')
  const now = ctx.cfg.now()
  const tc = input.timeControl
  const clock = tc.kind === 'live' ? startClock(tc, now, ctx.cfg.clock) : startDailyClock(tc.daysPerMove, now)
  const g: GameRecord = {
    id,
    white,
    black,
    timeControl: tc,
    category,
    rated: input.rated,
    evalOptIn: input.evalOptIn === true && !input.rated,
    initialFen: STARTING_FEN,
    fen: STARTING_FEN,
    sideToMove: 'w',
    moves: [],
    moveIds: {},
    status: 'created',
    clock,
    createdAt: now,
    startedAt: null,
    endedAt: null,
    end: null,
    drawOffer: null,
    drawOffers: { w: 0, b: 0 },
    lastDrawOfferPly: { w: null, b: null },
    disconnectedAt: { w: null, b: null },
    rematch: null,
    persisted: false,
    ...(input.challengeId ? { challengeId: input.challengeId } : {}),
  }
  if (!(await casSet(ctx.redis, ctx.keys.game(id), 0, g))) throw new Error(`game ${id} already exists`)
  const multi = ctx.redis.multi().sadd(ctx.keys.activeGames, id)
  if (tc.kind === 'live') multi.sadd(ctx.keys.userGames(white.userId), id).sadd(ctx.keys.userGames(black.userId), id)
  await multi.exec()

  const start = {
    gameId: id,
    ply: 0,
    white,
    black,
    timeControl: tc,
    category,
    rated: input.rated,
    initialFen: g.initialFen,
    ...clockFields(g, now),
    ...(clock.firstMoveDeadlineAt !== null ? { firstMoveDeadline: clock.firstMoveDeadlineAt } : {}),
  }
  ctx.io.to([rooms.user(white.userId), rooms.user(black.userId)]).emit('game:start', start)
  ctx.hooks.gameTouched(id)
  await Promise.all([ctx.hooks.presenceChanged(white.userId), ctx.hooks.presenceChanged(black.userId)])
  return g
}

export const colourFor = (choice: 'w' | 'b' | 'random', rnd: () => number = Math.random): Colour =>
  choice === 'random' ? (rnd() < 0.5 ? 'w' : 'b') : choice
