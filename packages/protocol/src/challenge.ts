import { z } from 'zod'
import {
  ChallengeId,
  ChallengeStatus,
  ColourChoice,
  DeclineReason,
  GameId,
  PlayerInfo,
  ServerTime,
  TimeControl,
  UserId,
} from './common.js'

export const ChallengeView = z.object({
  challengeId: ChallengeId,
  from: PlayerInfo,
  toUserId: UserId,
  timeControl: TimeControl,
  colour: ColourChoice,
  rated: z.boolean(),
  status: ChallengeStatus,
  createdAt: ServerTime,
  expiresAt: ServerTime,
})
export type ChallengeView = z.infer<typeof ChallengeView>

// challenge:create → ack { challengeId, expiresAt }
export const ChallengeCreate = z.object({
  toUserId: UserId,
  timeControl: TimeControl,
  colour: ColourChoice,
  rated: z.boolean(),
})
export const ChallengeCreateAck = z.object({ challengeId: ChallengeId, expiresAt: ServerTime })

// challenge:cancel (sender only)
export const ChallengeCancel = z.object({ challengeId: ChallengeId })
export const ChallengeCancelAck = z.object({})

// challenge:accept → ack { gameId }
export const ChallengeAccept = z.object({ challengeId: ChallengeId })
export const ChallengeAcceptAck = z.object({ gameId: GameId })

// challenge:decline
export const ChallengeDecline = z.object({ challengeId: ChallengeId, reason: DeclineReason.optional() })
export const ChallengeDeclineAck = z.object({})

// challenge:received (S→C, to the recipient's user room)
export const ChallengeReceived = z.object({ challenge: ChallengeView })

// challenge:updated (S→C, both sides)
export const ChallengeUpdated = z.object({
  challengeId: ChallengeId,
  status: ChallengeStatus,
  reason: DeclineReason.optional(),
  gameId: GameId.optional(),
})
