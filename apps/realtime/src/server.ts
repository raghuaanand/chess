import { db as getDb } from '@chess/db'
import { jobs } from '@chess/protocol'
import { createAdapter } from '@socket.io/redis-adapter'
import { Queue, QueueEvents } from 'bullmq'
import { createServer, type Server as HttpServer } from 'node:http'
import { Redis } from 'ioredis'
import { Server } from 'socket.io'
import { verifyLiveToken } from './auth.js'
import { registerChallengeHandlers, resendPending } from './challenges/handlers.js'
import { cancelOpenLive, expireDue } from './challenges/store.js'
import { on } from './command.js'
import { defaultConfig, type RealtimeConfig } from './config.js'
import type { Ctx, IO, Queues } from './ctx.js'
import { onLiveEvalResult } from './evals/consumer.js'
import { onGameEnded, retryPendingPersists } from './games/finish.js'
import { markConnected, markDisconnected, registerGameHandlers } from './games/handlers.js'
import { GameTimers } from './games/owner.js'
import { GameStore } from './games/store.js'
import { colourOf } from './games/types.js'
import { makeKeys, rooms } from './keys.js'
import { registerPracticeHandlers } from './practice/handlers.js'
import { goOffline, refreshPresence, touchPresence, userHasSockets } from './presence/presence.js'
import { RateLimiter } from './rate-limit.js'

export interface RealtimeServer {
  ctx: Ctx
  io: IO
  http: HttpServer
  timers: GameTimers
  listen(port?: number): Promise<number>
  /** One sweeper pass: deadlines (all games), challenge expiry, persistence retries. For tests. */
  tick(): Promise<void>
  close(): Promise<void>
}

const MAX_MESSAGE_BYTES = 16 * 1024

export async function createRealtimeServer(overrides: Partial<RealtimeConfig> = {}): Promise<RealtimeServer> {
  const cfg = defaultConfig(overrides)
  if (!cfg.liveTokenSecret) throw new Error('LIVE_TOKEN_SECRET is not set')
  const keys = makeKeys(cfg.keyPrefix)
  const redis = new Redis(cfg.redisUrl)
  const sub = redis.duplicate()
  const adapterPub = redis.duplicate()
  const adapterSub = redis.duplicate()
  const bullConn = () => new Redis(cfg.redisUrl, { maxRetriesPerRequest: null })
  const bullPrefix = `${cfg.keyPrefix}bull`
  const queues: Queues = {
    liveEval: new Queue(jobs.QUEUE_NAMES.liveEval, { connection: bullConn(), prefix: bullPrefix }),
    review: new Queue(jobs.QUEUE_NAMES.review, { connection: bullConn(), prefix: bullPrefix }),
    practiceMove: new Queue(jobs.QUEUE_NAMES.practiceMove, { connection: bullConn(), prefix: bullPrefix }),
    practiceEvents: new QueueEvents(jobs.QUEUE_NAMES.practiceMove, { connection: bullConn(), prefix: bullPrefix }),
  }

  const http = createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/plain' }).end('ok')
  })
  const io: IO = new Server(http, {
    cors: { origin: cfg.webOrigin, credentials: true },
    maxHttpBufferSize: MAX_MESSAGE_BYTES,
    // Browsers always send Origin; reject any other site (cross-site WebSocket hijacking).
    allowRequest: (req, cb) => {
      const origin = req.headers.origin
      cb(null, !origin || origin === cfg.webOrigin)
    },
    adapter: createAdapter(adapterPub, adapterSub, { key: `${cfg.keyPrefix}socket.io` }),
  })

  const ctx: Ctx = {
    cfg,
    keys,
    redis,
    io,
    db: getDb(),
    games: new GameStore(redis, keys, cfg.endedGameTtlMs),
    queues,
    hooks: {
      gameTouched: (id) => void timers.touch(id).catch((e: unknown) => ctx.log('error', 'touch', e)),
      gameEnded: (id) => onGameEnded(ctx, id),
      presenceChanged: (userId) => refreshPresence(ctx, userId),
    },
    log: (level, msg, extra) => {
      const line = `[realtime ${cfg.instanceId}] ${msg}`
      if (level === 'error') console.error(line, extra ?? '')
      else if (level === 'warn') console.warn(line, extra ?? '')
      else console.log(line)
    },
  }
  const timers = new GameTimers(ctx)

  io.use(async (socket, next) => {
    const auth = socket.handshake.auth as { token?: unknown } | undefined
    const id = await verifyLiveToken(auth?.token, cfg.liveTokenSecret, cfg.now())
    if (!id) return next(new Error('UNAUTHORIZED'))
    socket.data.userId = id.userId
    socket.data.username = id.username
    next()
  })

  io.on('connection', (socket) => {
    const userId = socket.data.userId
    const limiter = new RateLimiter(cfg.now)
    void socket.join(rooms.user(userId))
    registerGameHandlers(ctx, socket, limiter)
    registerChallengeHandlers(ctx, socket, limiter)
    registerPracticeHandlers(ctx, socket, limiter)
    on(ctx, socket, limiter, 'presence:heartbeat', async () => {
      await touchPresence(ctx, userId)
      return { ok: true }
    })

    void (async () => {
      await touchPresence(ctx, userId)
      await resendPending(ctx, socket)
      for (const gameId of await redis.smembers(keys.userGames(userId))) {
        const g = await ctx.games.get(gameId)
        const c = g ? colourOf(g, userId) : null
        if (c) await markConnected(ctx, gameId, c)
      }
    })().catch((e: unknown) => ctx.log('error', 'on connect', e))

    socket.on('disconnect', () => {
      const since = cfg.now()
      setTimeout(() => {
        void (async () => {
          if (await userHasSockets(ctx, userId)) return
          await goOffline(ctx, userId)
          await cancelOpenLive(ctx, userId)
          for (const gameId of await redis.smembers(keys.userGames(userId))) {
            const g = await ctx.games.get(gameId)
            const c = g ? colourOf(g, userId) : null
            if (c) await markDisconnected(ctx, gameId, c, since)
          }
        })().catch((e: unknown) => ctx.log('error', 'on disconnect', e))
      }, cfg.disconnectGraceMs)
    })
  })

  const evalChannel = `${cfg.keyPrefix}${jobs.CHANNELS.liveEvalResult}`
  const reviewChannel = `${cfg.keyPrefix}${jobs.CHANNELS.reviewReady}`
  await sub.subscribe(keys.touchedChannel, evalChannel, reviewChannel)
  sub.on('message', (channel: string, message: string) => {
    if (channel === keys.touchedChannel) void timers.onTouched(message)
    else if (channel === evalChannel) void onLiveEvalResult(ctx, message).catch((e: unknown) => ctx.log('error', 'eval', e))
    else if (channel === reviewChannel) void onReviewReady(ctx, message).catch((e: unknown) => ctx.log('error', 'review', e))
  })

  let sweeping: NodeJS.Timeout | null = null
  const sweep = async () => {
    await expireDue(ctx)
    await retryPendingPersists(ctx)
  }
  if (cfg.autoTimers) {
    timers.start()
    sweeping = setInterval(() => void sweep().catch((e: unknown) => ctx.log('error', 'sweep', e)), cfg.sweepIntervalMs)
  }

  return {
    ctx,
    io,
    http,
    timers,
    listen: (port = cfg.port) =>
      new Promise((resolve) => {
        http.listen(port, () => {
          const addr = http.address()
          resolve(typeof addr === 'object' && addr ? addr.port : port)
        })
      }),
    tick: async () => {
      await timers.runAllDeadlines()
      await sweep()
    },
    close: async () => {
      if (sweeping) clearInterval(sweeping)
      await timers.close()
      await new Promise<void>((r) => io.close(() => r()))
      await Promise.all([
        queues.liveEval.close(),
        queues.review.close(),
        queues.practiceMove.close(),
        queues.practiceEvents.close(),
      ])
      for (const c of [redis, sub, adapterPub, adapterSub]) c.disconnect()
    },
  }
}

/** apps/analysis saved a review: tell both players (spec 06 `review:ready`). */
async function onReviewReady(ctx: Ctx, raw: string): Promise<void> {
  const { gameId } = jobs.ReviewReady.parse(JSON.parse(raw))
  const game = await ctx.db.game.findUnique({ where: { id: gameId }, select: { whiteId: true, blackId: true } })
  if (!game) return
  const targets = [game.whiteId, game.blackId].filter((x): x is string => !!x).map(rooms.user)
  targets.push(rooms.game(gameId), rooms.practice(gameId))
  ctx.io.to(targets).emit('review:ready', { gameId })
}
