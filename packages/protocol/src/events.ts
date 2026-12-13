import type { z } from 'zod'
import * as C from './challenge.js'
import * as E from './eval.js'
import { fail, type AckResult, type ErrorCode } from './errors.js'
import * as G from './game.js'
import * as P from './presence.js'
import * as Pr from './practice.js'
import * as R from './review.js'

/** Every client → server command: payload schema + ack data schema. */
export const clientCommands = {
  'presence:heartbeat': { payload: P.PresenceHeartbeat, ack: P.PresenceHeartbeatAck },

  'challenge:create': { payload: C.ChallengeCreate, ack: C.ChallengeCreateAck },
  'challenge:cancel': { payload: C.ChallengeCancel, ack: C.ChallengeCancelAck },
  'challenge:accept': { payload: C.ChallengeAccept, ack: C.ChallengeAcceptAck },
  'challenge:decline': { payload: C.ChallengeDecline, ack: C.ChallengeDeclineAck },

  'game:join': { payload: G.GameJoin, ack: G.GameJoinAck },
  'game:move': { payload: G.GameMove, ack: G.GameMoveAck },
  'game:abort': { payload: G.GameAbort, ack: G.EmptyAck },
  'game:resign': { payload: G.GameResign, ack: G.EmptyAck },
  'game:draw:offer': { payload: G.GameDrawOffer, ack: G.EmptyAck },
  'game:draw:accept': { payload: G.GameDrawAccept, ack: G.EmptyAck },
  'game:draw:decline': { payload: G.GameDrawDecline, ack: G.EmptyAck },
  'game:claim-win': { payload: G.GameClaimWin, ack: G.EmptyAck },
  'game:claim-draw': { payload: G.GameClaimDraw, ack: G.EmptyAck },
  'game:rematch:offer': { payload: G.GameRematchOffer, ack: G.EmptyAck },
  'game:rematch:accept': { payload: G.GameRematchAccept, ack: G.RematchAcceptAck },
  'game:rematch:decline': { payload: G.GameRematchDecline, ack: G.EmptyAck },

  'eval:subscribe': { payload: E.EvalSubscribe, ack: G.EmptyAck },
  'eval:unsubscribe': { payload: E.EvalUnsubscribe, ack: G.EmptyAck },

  'practice:join': { payload: Pr.PracticeJoin, ack: Pr.PracticeJoinAck },
  'practice:move': { payload: Pr.PracticeMove, ack: Pr.PracticeMoveAck },
  'practice:takeback': { payload: Pr.PracticeTakeback, ack: Pr.PracticeTakebackAck },
  'practice:hint': { payload: Pr.PracticeHint, ack: Pr.PracticeHintAck },
  'practice:resign': { payload: Pr.PracticeResign, ack: Pr.PracticeResignAck },
} as const

/** Every server → client fact. */
export const serverFacts = {
  'presence:update': P.PresenceUpdate,

  'challenge:received': C.ChallengeReceived,
  'challenge:updated': C.ChallengeUpdated,

  'game:start': G.GameStart,
  'game:moved': G.GameMoved,
  'game:clock': G.GameClock,
  'game:draw:offered': G.GameDrawOffered,
  'game:draw:declined': G.GameDrawDeclined,
  'game:opponent:connection': G.GameOpponentConnection,
  'game:end': G.GameEnd,
  'game:rematch:offered': G.GameRematchOffered,
  'game:rematch:declined': G.GameRematchDeclined,

  'eval:update': E.EvalUpdate,

  'review:progress': R.ReviewProgress,
  'review:ready': R.ReviewReady,

  'practice:moved': Pr.PracticeMoved,
  'practice:end': Pr.PracticeEnd,
} as const

export type CommandName = keyof typeof clientCommands
export type FactName = keyof typeof serverFacts

export type CommandPayload<K extends CommandName> = z.infer<(typeof clientCommands)[K]['payload']>
export type CommandAckData<K extends CommandName> = z.infer<(typeof clientCommands)[K]['ack']>
export type CommandAck<K extends CommandName> = AckResult<CommandAckData<K>>
export type FactPayload<K extends FactName> = z.infer<(typeof serverFacts)[K]>

/** Use as `Server<ClientToServerEvents, ServerToClientEvents>` / `Socket<ServerToClientEvents, ClientToServerEvents>`. */
export type ClientToServerEvents = {
  [K in CommandName]: (payload: CommandPayload<K>, ack: (res: CommandAck<K>) => void) => void
}
export type ServerToClientEvents = {
  [K in FactName]: (payload: FactPayload<K>) => void
}

export const COMMAND_NAMES = Object.keys(clientCommands) as CommandName[]
export const FACT_NAMES = Object.keys(serverFacts) as FactName[]

export const isCommandName = (name: string): name is CommandName => Object.hasOwn(clientCommands, name)

export type ParseResult<K extends CommandName> =
  | { ok: true; data: CommandPayload<K> }
  | { ok: false; code: ErrorCode; issues: string[] }

/** Validate an incoming command payload. Unknown events and bad payloads → INVALID_PAYLOAD. */
export function parseCommand<K extends CommandName>(event: K, payload: unknown): ParseResult<K>
export function parseCommand(event: string, payload: unknown): ParseResult<CommandName>
export function parseCommand(event: string, payload: unknown): ParseResult<CommandName> {
  if (!isCommandName(event)) return { ok: false, code: 'INVALID_PAYLOAD', issues: [`unknown event ${event}`] }
  const res = clientCommands[event].payload.safeParse(payload)
  if (res.success) return { ok: true, data: res.data as CommandPayload<CommandName> }
  return {
    ok: false,
    code: 'INVALID_PAYLOAD',
    issues: res.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`),
  }
}

/** Validate an outgoing fact before emitting (server) or an incoming fact (client). */
export function parseFact<K extends FactName>(
  event: K,
  payload: unknown,
): { ok: true; data: FactPayload<K> } | { ok: false; issues: string[] } {
  const res = serverFacts[event].safeParse(payload)
  if (res.success) return { ok: true, data: res.data as FactPayload<K> }
  return { ok: false, issues: res.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`) }
}

/** Build a typed success ack. */
export const ok = <T extends object>(data: T): { ok: true } & T => ({ ok: true, ...data })
export { fail }
