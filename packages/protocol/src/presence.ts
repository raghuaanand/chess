import { z } from 'zod'
import { GameId, PresenceStatus, UserId } from './common.js'

// presence:heartbeat (C→S, every 15 s) → ack {}
export const PresenceHeartbeat = z.object({}).strict()
export const PresenceHeartbeatAck = z.object({})

// presence:update (S→C) → pushed to online friends
export const PresenceUpdate = z.object({
  userId: UserId,
  status: PresenceStatus,
  gameId: GameId.optional(),
})
