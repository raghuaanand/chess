import { db } from '@chess/db'
import type { ClientToServerEvents, CommandName, ServerToClientEvents } from '@chess/protocol'
import { Redis } from 'ioredis'
import { SignJWT } from 'jose'
import { randomUUID } from 'node:crypto'
import { io as ioClient, type Socket } from 'socket.io-client'
import { LIVE_TOKEN_AUDIENCE, LIVE_TOKEN_ISSUER } from '../src/auth.js'
import { createRealtimeServer, type RealtimeServer } from '../src/server.js'

export type Client = Socket<ServerToClientEvents, ClientToServerEvents>

export const SECRET = 'ef'.repeat(32)
/** Always the project's docker Redis (see vitest.config.ts and test/setup.ts). */
export const REDIS_URL = 'redis://localhost:6380'

export interface Harness {
  server: RealtimeServer
  port: number
  prefix: string
  /** Move the server clock forward. */
  advance(ms: number): void
  users: { id: string; username: string }[]
  clients: Client[]
  makeUser(opts?: { verified?: boolean }): Promise<{ id: string; username: string }>
  connect(user: { id: string; username: string }): Promise<Client>
  close(): Promise<void>
}

export async function startHarness(): Promise<Harness> {
  const prefix = `t${randomUUID().slice(0, 8)}:`
  let offset = 0
  const server = await createRealtimeServer({
    liveTokenSecret: SECRET,
    keyPrefix: prefix,
    redisUrl: REDIS_URL,
    now: () => Date.now() + offset,
    autoTimers: false,
    disconnectGraceMs: 100,
    webOrigin: 'http://localhost:3000',
  })
  const port = await server.listen(0)
  const h: Harness = {
    server,
    port,
    prefix,
    advance: (ms) => {
      offset += ms
    },
    users: [],
    clients: [],
    async makeUser({ verified = true } = {}) {
      const id = `t${randomUUID().replace(/-/g, '').slice(0, 15)}`
      const username = `u${id.slice(1, 12)}`
      await db().user.create({ data: { id, name: username, email: `${id}@test.local`, emailVerified: verified, username } })
      const u = { id, username }
      h.users.push(u)
      return u
    },
    async connect(user) {
      const token = await new SignJWT({ username: user.username })
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject(user.id)
        .setAudience(LIVE_TOKEN_AUDIENCE)
        .setIssuer(LIVE_TOKEN_ISSUER)
        .setIssuedAt()
        .setExpirationTime('10m')
        .sign(new TextEncoder().encode(SECRET))
      const c: Client = ioClient(`http://localhost:${port}`, { auth: { token }, transports: ['websocket'], forceNew: true })
      h.clients.push(c)
      await new Promise<void>((resolve, reject) => {
        c.once('connect', () => resolve())
        c.once('connect_error', reject)
      })
      // The heartbeat ack arrives after presence is written.
      await ack(c, 'presence:heartbeat', {})
      return c
    },
    async close() {
      for (const c of h.clients) c.disconnect()
      await server.close()
      const ids = h.users.map((u) => u.id)
      const games = await db().game.findMany({ where: { OR: [{ whiteId: { in: ids } }, { blackId: { in: ids } }] }, select: { id: true } })
      await db().ratingHistory.deleteMany({ where: { userId: { in: ids } } })
      await db().challenge.deleteMany({ where: { OR: [{ fromId: { in: ids } }, { toId: { in: ids } }] } })
      await db().game.deleteMany({ where: { id: { in: games.map((g) => g.id) } } })
      await db().friendship.deleteMany({ where: { OR: [{ userA: { in: ids } }, { userB: { in: ids } }] } })
      await db().user.deleteMany({ where: { id: { in: ids } } })
      const r = new Redis(REDIS_URL)
      let cursor = '0'
      do {
        const [next, keys] = await r.scan(cursor, 'MATCH', `${prefix}*`, 'COUNT', 500)
        if (keys.length) await r.del(...keys)
        cursor = next
      } while (cursor !== '0')
      r.disconnect()
    },
  }
  return h
}

/** Emit a command and wait for its ack. */
export function ack<K extends CommandName>(c: Client, event: K, payload: Parameters<ClientToServerEvents[K]>[0]) {
  type Ack = Parameters<Parameters<ClientToServerEvents[K]>[1]>[0]
  const emit = c.timeout(5000).emitWithAck.bind(c) as unknown as (ev: string, p: unknown) => Promise<Ack>
  return emit(event, payload)
}

/** Wait for the next fact of a kind (optionally matching). */
export function next<K extends keyof ServerToClientEvents>(
  c: Client,
  event: K,
  match: (p: Parameters<ServerToClientEvents[K]>[0]) => boolean = () => true,
  timeoutMs = 5000,
): Promise<Parameters<ServerToClientEvents[K]>[0]> {
  type P = Parameters<ServerToClientEvents[K]>[0]
  const onAny = c.on.bind(c) as unknown as (ev: string, fn: (p: P) => void) => void
  const offAny = c.off.bind(c) as unknown as (ev: string, fn: (p: P) => void) => void
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      offAny(event, fn)
      reject(new Error(`timeout waiting for ${event}`))
    }, timeoutMs)
    const fn = (p: P) => {
      if (!match(p)) return
      clearTimeout(timer)
      offAny(event, fn)
      resolve(p)
    }
    onAny(event, fn)
  })
}

/** Collect every fact of a kind into an array (for "never received" checks). */
export function collect<K extends keyof ServerToClientEvents>(c: Client, event: K): Parameters<ServerToClientEvents[K]>[0][] {
  type P = Parameters<ServerToClientEvents[K]>[0]
  const out: P[] = []
  const onAny = c.on.bind(c) as unknown as (ev: string, fn: (p: P) => void) => void
  onAny(event, (p) => out.push(p))
  return out
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export const uuid = () => randomUUID()
