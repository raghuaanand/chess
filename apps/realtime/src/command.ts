import {
  fail,
  parseCommand,
  type CommandAckData,
  type CommandName,
  type CommandPayload,
  type ErrorBody,
} from '@chess/protocol'
import type { AppSocket, Ctx } from './ctx.js'
import type { RateLimiter } from './rate-limit.js'
import { groupOf } from './rate-limit.js'

/**
 * Success ack for command K. protocol's empty acks (`z.object({})`) infer as Record<string, never>, which makes
 * `{ ok: true }` untypable through AckResult; treat those as "no extra fields".
 */
type AckData<K extends CommandName> = string extends keyof CommandAckData<K> ? object : CommandAckData<K>
export type Handler<K extends CommandName> = (
  data: CommandPayload<K>,
  socket: AppSocket,
) => Promise<({ ok: true } & AckData<K>) | ErrorBody>

/** Thrown inside handlers to answer with an error code. */
export class CommandError extends Error {
  constructor(readonly body: ErrorBody) {
    super(body.code)
  }
}
export const reject = (...args: Parameters<typeof fail>): never => {
  throw new CommandError(fail(...args))
}

/**
 * Wire one client command: zod parse → rate limit → handler → ack. Every command must be acked;
 * unexpected errors become INTERNAL (logged), never a crash.
 */
export function on<K extends CommandName>(ctx: Ctx, socket: AppSocket, limiter: RateLimiter, event: K, handler: Handler<K>) {
  // Socket.IO's typed `on` cannot express the generic K; the payload is validated below.
  const listen = socket.on.bind(socket) as unknown as (ev: string, fn: (payload: unknown, ack: unknown) => void) => void
  listen(event, (payload, ack) => {
    if (typeof ack !== 'function') return
    const reply = ack as (r: unknown) => void
    if (!limiter.take(groupOf(event))) return reply(fail('RATE_LIMITED'))
    const parsed = parseCommand(event, payload)
    if (!parsed.ok) return reply(fail(parsed.code, parsed.issues.join('; ').slice(0, 500)))
    handler(parsed.data, socket).then(reply, (err: unknown) => {
      if (err instanceof CommandError) return reply(err.body)
      ctx.log('error', `handler ${event} failed`, err)
      reply(fail('INTERNAL'))
    })
  })
}
