import { z } from 'zod'
import { FriendRequestId, GameId, PresenceStatus, UserId, Username } from '../common.js'
import { ChallengeView } from '../challenge.js'

export const UserCard = z.object({
  userId: UserId,
  username: Username,
  avatarUrl: z.url().nullable(),
  country: z.string().length(2).nullable(),
  status: PresenceStatus,
  gameId: GameId.optional(),
  rating: z.int().nullable(),
  ratingCategory: z.enum(['bullet', 'blitz', 'rapid', 'daily']).nullable(),
  isFriend: z.boolean(),
})

// GET /api/search/users?q=
export const SearchUsersQuery = z.object({ q: z.string().trim().min(1).max(20) })
export const SearchUsersResponse = z.object({ users: z.array(UserCard) })

// GET /api/friends
export const FriendsResponse = z.object({
  friends: z.array(UserCard.extend({ lastSeenAt: z.iso.datetime().nullable() })),
  incoming: z.array(z.object({ requestId: FriendRequestId, from: UserCard })),
  outgoing: z.array(z.object({ requestId: FriendRequestId, to: UserCard })),
})

// POST /api/friends/requests
export const FriendRequestCreate = z.object({ username: Username })
export const FriendRequestCreateResponse = z.object({ requestId: FriendRequestId })

// POST /api/friends/requests/:id/accept | /decline, DELETE /api/friends/:userId, POST /api/blocks, DELETE /api/blocks/:userId
export const FriendRequestParams = z.object({ id: FriendRequestId })
export const UserIdParams = z.object({ userId: UserId })
export const BlockCreate = z.object({ userId: UserId })

// GET /api/challenges
export const ChallengesResponse = z.object({ incoming: z.array(ChallengeView), outgoing: z.array(ChallengeView) })
