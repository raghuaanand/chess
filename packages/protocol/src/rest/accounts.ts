import { z } from 'zod'
import { Category, OnboardingLevel, PresenceStatus, RatingSnapshot, UserId, Username } from '../common.js'

export const Profile = z.object({
  displayName: z.string().max(40).nullable(),
  country: z.string().length(2).nullable(),
  bio: z.string().max(500).nullable(),
  avatarUrl: z.url().nullable(),
})

// GET /api/me
export const MeResponse = z.object({
  userId: UserId,
  username: Username,
  email: z.email(),
  emailVerified: z.boolean(),
  onboardingLevel: OnboardingLevel.nullable(),
  profile: Profile,
  ratings: z.array(RatingSnapshot),
})

// POST /api/onboarding/level
export const OnboardingLevelRequest = z.object({ level: OnboardingLevel })
export const OnboardingLevelResponse = z.object({ ratings: z.array(RatingSnapshot) })

// PATCH /api/me/profile
export const ProfilePatchRequest = Profile.partial()

// GET /api/users/:username
export const PublicUserResponse = z.object({
  userId: UserId,
  username: Username,
  profile: Profile,
  ratings: z.array(RatingSnapshot),
  status: PresenceStatus,
  isFriend: z.boolean(),
  createdAt: z.iso.datetime(),
})

// GET /api/users/:username/ratings/:category/history?from&to
export const RatingHistoryQuery = z.object({ from: z.iso.datetime().optional(), to: z.iso.datetime().optional() })
export const RatingHistoryParams = z.object({ username: Username, category: Category })
export const RatingHistoryResponse = z.object({
  points: z.array(z.object({ at: z.iso.datetime(), before: z.int(), after: z.int(), gameId: z.string() })),
})

// POST /api/realtime/token
export const LiveTokenResponse = z.object({ token: z.string().min(1), expiresAt: z.int() })
