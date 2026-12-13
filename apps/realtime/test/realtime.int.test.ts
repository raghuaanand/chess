import { DEFAULT_MODEL } from '@chess/winprob'
import { db } from '@chess/db'
import { jobs, type TimeControl } from '@chess/protocol'
import { Redis } from 'ioredis'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bullJobId } from '../src/bull.js'
import { ack, collect, next, REDIS_URL, sleep, startHarness, uuid, type Client, type Harness } from './helpers.js'

let h: Harness

beforeAll(async () => {
  h = await startHarness()
})
afterAll(async () => {
  await h?.close()
})

const BLITZ: TimeControl = { kind: 'live', baseMs: 180_000, incrementMs: 2_000 }
const BULLET: TimeControl = { kind: 'live', baseMs: 60_000, incrementMs: 0 }

interface Pair {
  gameId: string
  white: Client
  black: Client
  whiteUser: { id: string; username: string }
  blackUser: { id: string; username: string }
}

/** A challenges B (A plays white), B accepts, both join the game room. */
async function startGame(opts: { tc?: TimeControl; rated?: boolean; evalOptIn?: boolean } = {}): Promise<Pair> {
  const a = await h.makeUser()
  const b = await h.makeUser()
  const ca = await h.connect(a)
  const cb = await h.connect(b)
  const received = next(cb, 'challenge:received')
  const created = await ack(ca, 'challenge:create', { toUserId: b.id, timeControl: opts.tc ?? BLITZ, colour: 'w', rated: opts.rated ?? false, ...(opts.evalOptIn ? { evalOptIn: true } : {}) })
  expect(created.ok).toBe(true)
  const { challenge } = await received
  expect(challenge.evalOptIn).toBe(opts.evalOptIn === true)
  expect(challenge.from.rd).toBeTypeOf('number')
  const startA = next(ca, 'game:start')
  const startB = next(cb, 'game:start')
  const accepted = await ack(cb, 'challenge:accept', { challengeId: challenge.challengeId })
  if (!accepted.ok) throw new Error(JSON.stringify(accepted))
  const [sa, sb] = await Promise.all([startA, startB])
  expect(sa.gameId).toBe(accepted.gameId)
  expect(sb.white.userId).toBe(a.id)
  await ack(ca, 'game:join', { gameId: accepted.gameId })
  await ack(cb, 'game:join', { gameId: accepted.gameId })
  return { gameId: accepted.gameId, white: ca, black: cb, whiteUser: a, blackUser: b }
}

async function move(c: Client, gameId: string, ply: number, uci: string) {
  const r = await ack(c, 'game:move', { gameId, moveId: uuid(), ply, uci, clientThinkMs: 0, premove: false })
  if (!r.ok) throw new Error(`${uci}: ${JSON.stringify(r)}`)
}

async function play(p: Pair, ucis: string[], from = 0) {
  for (const [i, u] of ucis.entries()) await move((from + i) % 2 === 0 ? p.white : p.black, p.gameId, from + i, u)
}

describe('challenge → rated game → checkmate', () => {
  it('plays fool\'s mate end to end with ratings and Postgres rows', async () => {
    const a = await h.makeUser()
    const b = await h.makeUser()
    const ca = await h.connect(a)
    const cb = await h.connect(b)

    const received = next(cb, 'challenge:received')
    const created = await ack(ca, 'challenge:create', { toUserId: b.id, timeControl: BLITZ, colour: 'b', rated: true })
    expect(created.ok).toBe(true)
    const { challenge } = await received
    expect(challenge.from).toEqual({ userId: a.id, username: a.username, rating: 800, provisional: true, rd: 350 })
    expect(challenge.rated).toBe(true)

    const updatedA = next(ca, 'challenge:updated')
    const startA = next(ca, 'game:start')
    const acc = await ack(cb, 'challenge:accept', { challengeId: challenge.challengeId })
    expect(acc.ok).toBe(true)
    if (!acc.ok) return
    expect((await updatedA).status).toBe('accepted')
    const start = await startA
    expect(start.white.userId).toBe(b.id) // A asked for black
    expect(start.remainingMs).toEqual({ w: 180_000, b: 180_000 })
    expect(start.firstMoveDeadline).toBeGreaterThan(0)
    // Accepting again is idempotent.
    expect(await ack(cb, 'challenge:accept', { challengeId: challenge.challengeId })).toEqual({ ok: true, gameId: acc.gameId })

    const gameId = acc.gameId
    const [white, black] = [cb, ca]
    await ack(white, 'game:join', { gameId })
    await ack(black, 'game:join', { gameId })

    const movedOnBlack = next(black, 'game:moved', (m) => m.ply === 0)
    await move(white, gameId, 0, 'f2f3')
    expect(await movedOnBlack).toMatchObject({ gameId, ply: 0, san: 'f3', uci: 'f2f3' })
    await move(black, gameId, 1, 'e7e5')
    await move(white, gameId, 2, 'g2g4')
    const endW = next(white, 'game:end')
    const endB = next(black, 'game:end')
    await move(black, gameId, 3, 'd8h4')
    const end = await endW
    await endB
    expect(end).toMatchObject({ gameId, ply: 4, result: '0-1', termination: 'checkmate', winner: 'b', reviewQueued: true })
    expect(end.ratingChanges).toHaveLength(2)
    const byUser = Object.fromEntries(end.ratingChanges!.map((r) => [r.userId, r]))
    expect(byUser[a.id]!.delta).toBeGreaterThan(0)
    expect(byUser[b.id]!.delta).toBeLessThan(0)
    expect(byUser[a.id]!.before).toBe(800)

    const row = await db().game.findUnique({ where: { id: gameId }, include: { moves: { orderBy: { ply: 'asc' } } } })
    expect(row).toMatchObject({ status: 'ended', result: '0-1', termination: 'checkmate', rated: true, category: 'blitz' })
    expect(row!.moves.map((m) => m.san)).toEqual(['f3', 'e5', 'g4', 'Qh4#'])
    expect(row!.pgn).toContain('Qh4#')
    expect(row!.blackRatingAfter).toBe(byUser[a.id]!.after)
    const ratings = await db().rating.findMany({ where: { userId: { in: [a.id, b.id] } } })
    expect(ratings).toHaveLength(2)
    expect(ratings.every((r) => r.gamesPlayed === 1 && r.provisional && r.category === 'blitz')).toBe(true)
    expect(await db().ratingHistory.count({ where: { gameId } })).toBe(2)
    expect((await db().challenge.findUnique({ where: { id: challenge.challengeId } }))?.status).toBe('accepted')

    // Review job queued for apps/analysis.
    const r = new Redis(REDIS_URL)
    expect(await r.exists(`${h.prefix}bull:${jobs.QUEUE_NAMES.review}:${bullJobId(jobs.jobIds.review(gameId))}`)).toBe(1)
    r.disconnect()

    // A move after the end.
    const late = await ack(white, 'game:move', { gameId, moveId: uuid(), ply: 4, uci: 'a2a3', clientThinkMs: 0, premove: false })
    expect(late).toMatchObject({ ok: false, code: 'GAME_OVER' })
  })
})

describe('move validation', () => {
  it('rejects illegal, stale, out-of-turn moves and ignores duplicates', async () => {
    const p = await startGame()
    const moved = collect(p.black, 'game:moved')
    expect(await ack(p.white, 'game:move', { gameId: p.gameId, moveId: uuid(), ply: 0, uci: 'e2e5', clientThinkMs: 0, premove: false })).toMatchObject({ ok: false, code: 'ILLEGAL_MOVE' })
    expect(await ack(p.black, 'game:move', { gameId: p.gameId, moveId: uuid(), ply: 0, uci: 'e7e5', clientThinkMs: 0, premove: false })).toMatchObject({ ok: false, code: 'NOT_YOUR_TURN' })
    expect(await ack(p.white, 'game:move', { gameId: p.gameId, moveId: uuid(), ply: 3, uci: 'e2e4', clientThinkMs: 0, premove: false })).toMatchObject({ ok: false, code: 'STALE_PLY' })
    expect(await ack(p.white, 'game:move', { gameId: p.gameId, moveId: uuid(), ply: 0, uci: 'e7e8', clientThinkMs: 0, premove: false })).toMatchObject({ ok: false })
    const id = uuid()
    expect(await ack(p.white, 'game:move', { gameId: p.gameId, moveId: id, ply: 0, uci: 'e2e4', clientThinkMs: 0, premove: false })).toEqual({ ok: true })
    expect(await ack(p.white, 'game:move', { gameId: p.gameId, moveId: id, ply: 0, uci: 'e2e4', clientThinkMs: 0, premove: false })).toEqual({ ok: true })
    await sleep(100)
    expect(moved).toHaveLength(1)
    expect(await ack(p.white, 'game:move', { gameId: p.gameId, moveId: 'not-a-uuid' as never, ply: 1, uci: 'e2e4', clientThinkMs: 0, premove: false })).toMatchObject({ ok: false, code: 'INVALID_PAYLOAD' })
  })
})

describe('clocks', () => {
  it('flags the side to move when its time runs out', async () => {
    const p = await startGame({ tc: BULLET })
    await play(p, ['e2e4', 'e7e5'])
    const end = next(p.black, 'game:end')
    h.advance(61_000)
    await h.server.tick()
    expect(await end).toMatchObject({ result: '0-1', termination: 'timeout', winner: 'b' })
    expect((await end).remainingMs.w).toBe(0)
  })

  it('aborts when white makes no first move in 30 s', async () => {
    const p = await startGame()
    const end = next(p.white, 'game:end')
    h.advance(31_000)
    await h.server.tick()
    expect(await end).toMatchObject({ result: '*', termination: 'aborted', reviewQueued: false })
    expect((await db().game.findUnique({ where: { id: p.gameId } }))?.status).toBe('aborted')
  })
})

describe('resign, abort, draw, rematch', () => {
  it('abort only before both first moves; resign after', async () => {
    const p = await startGame()
    await play(p, ['e2e4', 'e7e5'])
    expect(await ack(p.white, 'game:abort', { gameId: p.gameId })).toMatchObject({ ok: false, code: 'CANNOT_ABORT' })
    const end = next(p.black, 'game:end')
    expect(await ack(p.white, 'game:resign', { gameId: p.gameId })).toEqual({ ok: true })
    expect(await end).toMatchObject({ result: '0-1', termination: 'resign' })
  })

  it('aborts at ply 1', async () => {
    const p = await startGame()
    await play(p, ['e2e4'])
    const end = next(p.white, 'game:end')
    expect(await ack(p.black, 'game:abort', { gameId: p.gameId })).toEqual({ ok: true })
    expect(await end).toMatchObject({ termination: 'aborted' })
  })

  it('draw offer → accept, then rematch with colours swapped', async () => {
    const p = await startGame()
    await play(p, ['e2e4', 'e7e5'])
    const offered = next(p.black, 'game:draw:offered')
    expect(await ack(p.white, 'game:draw:offer', { gameId: p.gameId })).toEqual({ ok: true })
    expect(await offered).toMatchObject({ by: 'w' })
    expect(await ack(p.white, 'game:draw:offer', { gameId: p.gameId })).toMatchObject({ ok: false, code: 'DRAW_OFFER_LIMIT' })
    expect(await ack(p.white, 'game:draw:accept', { gameId: p.gameId })).toMatchObject({ ok: false, code: 'NO_DRAW_OFFER' })
    const end = next(p.white, 'game:end')
    expect(await ack(p.black, 'game:draw:accept', { gameId: p.gameId })).toEqual({ ok: true })
    expect(await end).toMatchObject({ result: '1/2-1/2', termination: 'agreement' })

    const rematchOffered = next(p.black, 'game:rematch:offered')
    expect(await ack(p.white, 'game:rematch:offer', { gameId: p.gameId })).toEqual({ ok: true })
    await rematchOffered
    const start = next(p.white, 'game:start')
    const r = await ack(p.black, 'game:rematch:accept', { gameId: p.gameId })
    expect(r.ok).toBe(true)
    const s = await start
    expect(s.white.userId).toBe(p.blackUser.id)
    expect(s.black.userId).toBe(p.whiteUser.id)
    expect(s.timeControl).toEqual(BLITZ)
    // Accepting twice returns the same game.
    expect(await ack(p.black, 'game:rematch:accept', { gameId: p.gameId })).toEqual(r)
  })
})

describe('reconnect and abandonment', () => {
  it('a reconnecting player gets the full state; a long absence lets the opponent claim the win', async () => {
    const p = await startGame()
    await play(p, ['e2e4', 'e7e5', 'g1f3'])
    const lost = next(p.white, 'game:opponent:connection', (e) => !e.connected)
    p.black.disconnect()
    const ev = await lost
    expect(ev.claimableAt).toBeGreaterThan(0)
    expect(await ack(p.white, 'game:claim-win', { gameId: p.gameId })).toMatchObject({ ok: false, code: 'CANNOT_CLAIM' })

    // Comes back: same position and clocks.
    const back = next(p.white, 'game:opponent:connection', (e) => e.connected)
    const black2 = await h.connect(p.blackUser)
    const joined = await ack(black2, 'game:join', { gameId: p.gameId })
    await back
    expect(joined.ok).toBe(true)
    if (!joined.ok) return
    expect(joined.state).toMatchObject({ ply: 3, you: 'b', status: 'started', sideToMove: 'b', opponentConnected: true, evalVisible: false })
    expect(joined.state.moves.map((m) => m.san)).toEqual(['e4', 'e5', 'Nf3'])

    // Gone again for longer than the claim window.
    const lost2 = next(p.white, 'game:opponent:connection', (e) => !e.connected)
    black2.disconnect()
    await lost2
    h.advance(61_000)
    const end = next(p.white, 'game:end')
    expect(await ack(p.white, 'game:claim-win', { gameId: p.gameId })).toEqual({ ok: true })
    expect(await end).toMatchObject({ result: '1-0', termination: 'abandoned' })
  })
})

describe('presence and challenge rules', () => {
  it('refuses live challenges to offline players and to people who blocked you; notifies friends', async () => {
    const a = await h.makeUser()
    const b = await h.makeUser()
    const ca = await h.connect(a)
    expect(await ack(ca, 'challenge:create', { toUserId: b.id, timeControl: BLITZ, colour: 'random', rated: false })).toMatchObject({ ok: false, code: 'RECIPIENT_OFFLINE' })
    const daily = await ack(ca, 'challenge:create', { toUserId: b.id, timeControl: { kind: 'daily', daysPerMove: 3 }, colour: 'random', rated: false })
    expect(daily.ok).toBe(true)

    const [x, y] = a.id < b.id ? [a.id, b.id] : [b.id, a.id]
    await db().friendship.create({ data: { userA: x, userB: y, status: 'accepted', requestedBy: a.id } })
    const online = next(ca, 'presence:update', (u) => u.userId === b.id && u.status === 'online')
    const cb = await h.connect(b)
    await online
    // Pending incoming challenges are re-sent on connect.

    await db().friendship.update({ where: { userA_userB: { userA: x, userB: y } }, data: { status: 'blocked', requestedBy: b.id } })
    expect(await ack(ca, 'challenge:create', { toUserId: b.id, timeControl: BLITZ, colour: 'random', rated: false })).toMatchObject({ ok: false, code: 'CHALLENGE_UNAVAILABLE' })
    cb.disconnect()
  })

  it('rated challenges need verified emails; live challenges expire', async () => {
    const a = await h.makeUser({ verified: false })
    const b = await h.makeUser()
    const ca = await h.connect(a)
    const cb = await h.connect(b)
    expect(await ack(ca, 'challenge:create', { toUserId: b.id, timeControl: BLITZ, colour: 'w', rated: true })).toMatchObject({ ok: false, code: 'EMAIL_NOT_VERIFIED' })
    const c = await ack(ca, 'challenge:create', { toUserId: b.id, timeControl: BLITZ, colour: 'w', rated: false })
    expect(c.ok).toBe(true)
    if (!c.ok) return
    const expired = next(cb, 'challenge:updated', (u) => u.challengeId === c.challengeId)
    h.advance(61_000)
    await h.server.tick()
    expect((await expired).status).toBe('expired')
    expect(await ack(cb, 'challenge:accept', { challengeId: c.challengeId })).toMatchObject({ ok: false })
  })

  it('two simultaneous cross-accepts create exactly one game', async () => {
    const a = await h.makeUser()
    const b = await h.makeUser()
    const ca = await h.connect(a)
    const cb = await h.connect(b)
    const c1 = await ack(ca, 'challenge:create', { toUserId: b.id, timeControl: BLITZ, colour: 'w', rated: false })
    const c2 = await ack(cb, 'challenge:create', { toUserId: a.id, timeControl: BLITZ, colour: 'w', rated: false })
    if (!c1.ok || !c2.ok) throw new Error('create failed')
    const starts = collect(ca, 'game:start')
    const [r1, r2] = await Promise.all([
      ack(cb, 'challenge:accept', { challengeId: c1.challengeId }),
      ack(ca, 'challenge:accept', { challengeId: c2.challengeId }),
    ])
    await sleep(200)
    expect([r1.ok, r2.ok].filter(Boolean)).toHaveLength(1)
    expect(starts).toHaveLength(1)
  })
})

describe('live evaluation visibility (spec 05)', () => {
  it('spectators of a rated game get delayed evals; players never do', async () => {
    const p = await startGame({ rated: true })
    const watcher = await h.connect(await h.makeUser())
    const joined = await ack(watcher, 'game:join', { gameId: p.gameId })
    expect(joined.ok && joined.state.evalVisible).toBe(true)
    expect(joined.ok && joined.state.you).toBeUndefined()
    expect(await ack(watcher, 'eval:subscribe', { gameId: p.gameId })).toEqual({ ok: true })
    expect(await ack(p.white, 'eval:subscribe', { gameId: p.gameId })).toMatchObject({ ok: false, code: 'EVAL_NOT_VISIBLE' })
    const playerEvals = collect(p.white, 'eval:update')

    await play(p, ['e2e4', 'e7e5'])
    const got = next(watcher, 'eval:update', (e) => e.ply === 1)
    const pub = new Redis(REDIS_URL)
    const result = { gameId: p.gameId, ply: 1, sideToMove: 'b', score: { cp: 35, mate: null, wdl: { w: 60, d: 900, l: 40 }, depth: 14, bestUci: 'e7e5' } }
    await pub.publish(`${h.prefix}${jobs.CHANNELS.liveEvalResult}`, JSON.stringify(result))
    const ev = await got
    pub.disconnect()
    expect(ev.cp).toBe(35)
    expect(ev.prob.w + ev.prob.d + ev.prob.l).toBeCloseTo(1, 6)
    expect(ev.prob.w).toBeGreaterThan(ev.prob.l)
    expect(ev.modelVersion).toBe(`${DEFAULT_MODEL.name}@${DEFAULT_MODEL.version}`) // trained v2 model in use
    await sleep(200)
    expect(playerEvals).toHaveLength(0)
  })
  it('players of an opted-in casual game get live evals (spec 05, owner decision)', async () => {
    const p = await startGame({ rated: false, evalOptIn: true })
    const joined = await ack(p.white, 'game:join', { gameId: p.gameId })
    expect(joined.ok && joined.state.evalVisible).toBe(true)
    expect(await ack(p.white, 'eval:subscribe', { gameId: p.gameId })).toEqual({ ok: true })
    await play(p, ['e2e4'])
    const got = next(p.white, 'eval:update', (e) => e.ply === 1)
    const pub = new Redis(REDIS_URL)
    const result = { gameId: p.gameId, ply: 1, sideToMove: 'b', score: { cp: 30, mate: null, wdl: { w: 50, d: 920, l: 30 }, depth: 14, bestUci: 'e7e5' } }
    await pub.publish(`${h.prefix}${jobs.CHANNELS.liveEvalResult}`, JSON.stringify(result))
    const ev = await got
    pub.disconnect()
    expect(ev.cp).toBe(30)
  })

  it('a casual game without opt-in hides evals from players; rated + opt-in is refused', async () => {
    const p = await startGame({ rated: false })
    expect(await ack(p.white, 'eval:subscribe', { gameId: p.gameId })).toMatchObject({ ok: false, code: 'EVAL_NOT_VISIBLE' })
    const r = await ack(p.white, 'challenge:create', { toUserId: p.blackUser.id, timeControl: BLITZ, colour: 'w', rated: true, evalOptIn: true })
    expect(r.ok).toBe(false)
  })
})

describe('auth', () => {
  it('rejects connections without a valid token', async () => {
    const { io } = await import('socket.io-client')
    const c = io(`http://localhost:${h.port}`, { auth: { token: 'bad' }, transports: ['websocket'], forceNew: true })
    const err = await new Promise<Error>((resolve) => c.once('connect_error', resolve))
    expect(err.message).toBe('UNAUTHORIZED')
    c.disconnect()
  })
})
