import { z } from 'zod'

/** Opaque ids: url-safe, 1–64 chars (cuid/nanoid/uuid all fit). */
const id = (label: string) =>
  z
    .string()
    .min(1)
    .max(64)
    .regex(/^[A-Za-z0-9_-]+$/, `${label} must be url-safe`)

export const UserId = id('userId')
export const GameId = id('gameId')
export const ChallengeId = id('challengeId')
export const PracticeId = id('practiceId')
export const FriendRequestId = id('friendRequestId')
export const LibraryGameId = id('libraryGameId')
/** Client-generated idempotency key for moves. */
export const MoveId = z.uuid()

export const RESERVED_USERNAMES = [
  'admin',
  'administrator',
  'support',
  'system',
  'anonymous',
  'moderator',
  'root',
  'help',
  'api',
  'null',
  'undefined',
] as const

/** Spec 01: 3–20 chars, [A-Za-z0-9_-], starts with a letter or digit, reserved words blocked. */
export const Username = z
  .string()
  .min(3)
  .max(20)
  .regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/, 'letters, digits, _ and -; must start with a letter or digit')
  .refine((u) => !(RESERVED_USERNAMES as readonly string[]).includes(u.toLowerCase()), 'username is reserved')

export const Colour = z.enum(['w', 'b'])
export type Colour = z.infer<typeof Colour>

export const ColourChoice = z.enum(['w', 'b', 'random'])
export type ColourChoice = z.infer<typeof ColourChoice>

/** Long algebraic move, wire format everywhere (`e2e4`, `e7e8q`). */
export const Uci = z.string().regex(/^[a-h][1-8][a-h][1-8][qrbn]?$/, 'not a UCI move')
export const San = z.string().min(2).max(10)

/** Shape check only (6 fields). Legality is checked by chess-core. */
export const Fen = z
  .string()
  .max(100)
  .regex(
    /^([pnbrqkPNBRQK1-8]{1,8}\/){7}[pnbrqkPNBRQK1-8]{1,8} [wb] (-|K?Q?k?q?) (-|[a-h][36]) \d+ \d+$/,
    'not a FEN string',
  )

export const STANDARD_START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

/** Wire bounds; product limits for custom controls (spec 03) are enforced by chess-core. */
export const LiveTimeControl = z.object({
  kind: z.literal('live'),
  baseMs: z.int().min(15_000).max(180 * 60_000),
  incrementMs: z.int().min(0).max(60_000),
})
export const DailyTimeControl = z.object({
  kind: z.literal('daily'),
  daysPerMove: z.int().min(1).max(14),
})
export const TimeControl = z.discriminatedUnion('kind', [LiveTimeControl, DailyTimeControl])
export type TimeControl = z.infer<typeof TimeControl>

export const Category = z.enum(['bullet', 'blitz', 'rapid', 'daily'])
export type Category = z.infer<typeof Category>

export const Result = z.enum(['1-0', '0-1', '1/2-1/2', '*'])
export type Result = z.infer<typeof Result>

/** Spec 04 termination codes. */
export const Termination = z.enum([
  'checkmate',
  'resign',
  'timeout',
  'timeout_vs_insufficient',
  'stalemate',
  'insufficient',
  'repetition',
  'fifty_moves',
  'agreement',
  'abandoned',
  'aborted',
])
export type Termination = z.infer<typeof Termination>

export const GameStatus = z.enum(['created', 'started', 'ended', 'aborted'])
export type GameStatus = z.infer<typeof GameStatus>

export const PresenceStatus = z.enum(['online', 'playing', 'offline'])
export type PresenceStatus = z.infer<typeof PresenceStatus>

export const ChallengeStatus = z.enum(['pending', 'accepted', 'declined', 'cancelled', 'expired'])
export type ChallengeStatus = z.infer<typeof ChallengeStatus>

export const DeclineReason = z.enum(['generic', 'later', 'timeControl', 'rated'])

export const OnboardingLevel = z.enum(['new', 'beginner', 'intermediate', 'advanced'])
export type OnboardingLevel = z.infer<typeof OnboardingLevel>

export const ServerTime = z.int().nonnegative()

/** Remaining clock per side, integer ms (rule 4 in root CLAUDE.md). */
export const RemainingMs = z.object({ w: z.int(), b: z.int() })

/** Probabilities in [0, 1]. */
export const Wdl = z.object({ w: z.number().min(0).max(1), d: z.number().min(0).max(1), l: z.number().min(0).max(1) })
/** Engine WDL in per mille, as Stockfish reports it. */
export const WdlPermille = z.object({ w: z.int().min(0).max(1000), d: z.int().min(0).max(1000), l: z.int().min(0).max(1000) })

export const RatingSnapshot = z.object({
  category: Category,
  rating: z.int(),
  rd: z.number().nonnegative(),
  gamesPlayed: z.int().nonnegative(),
  provisional: z.boolean(),
})

export const PlayerInfo = z.object({
  userId: UserId,
  username: Username,
  rating: z.int(),
  provisional: z.boolean(),
  /** Glicko RD (rounded), so clients can preview exact rating changes. */
  rd: z.int().nonnegative().optional(),
})
export type PlayerInfo = z.infer<typeof PlayerInfo>

export const RatingChange = z.object({
  userId: UserId,
  before: z.int(),
  after: z.int(),
  delta: z.int(),
  provisional: z.boolean(),
})

export const MoveClassification = z.enum([
  'book',
  'brilliant',
  'great',
  'best',
  'excellent',
  'good',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
  'forced',
])
export type MoveClassification = z.infer<typeof MoveClassification>

export const Cursor = z.string().max(200)
