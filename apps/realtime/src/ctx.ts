import type { PrismaClient } from '@chess/db'
import type { ClientToServerEvents, ServerToClientEvents } from '@chess/protocol'
import type { Queue, QueueEvents } from 'bullmq'
import type { Redis } from 'ioredis'
import type { Server, Socket } from 'socket.io'
import type { RealtimeConfig } from './config.js'
import type { GameStore } from './games/store.js'
import type { Keys } from './keys.js'

export interface SocketData {
  userId: string
  username: string
}

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export type IO = Server<ClientToServerEvents, ServerToClientEvents, {}, SocketData>
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export type AppSocket = Socket<ClientToServerEvents, ServerToClientEvents, {}, SocketData>

export interface Queues {
  liveEval: Queue
  review: Queue
  practiceMove: Queue
  practiceEvents: QueueEvents
}

/** Hooks that modules call on each other without import cycles. Filled in by server.ts. */
export interface Hooks {
  /** A game changed: its owner must (re)schedule timers. */
  gameTouched(gameId: string): void
  /** A game ended in Redis: persist, notify, queue review (idempotent). */
  gameEnded(gameId: string): Promise<void>
  /** A user's presence may have changed (game start/end). */
  presenceChanged(userId: string): Promise<void>
}

export interface Ctx {
  cfg: RealtimeConfig
  keys: Keys
  redis: Redis
  io: IO
  db: PrismaClient
  games: GameStore
  queues: Queues
  hooks: Hooks
  log: (level: 'info' | 'warn' | 'error', msg: string, extra?: unknown) => void
}
