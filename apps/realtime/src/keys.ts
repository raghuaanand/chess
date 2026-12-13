/** Every Redis key and channel name, in one place (apps/realtime/CLAUDE.md "Redis keys"). */
export function makeKeys(prefix: string) {
  const p = prefix
  return {
    presence: (userId: string) => `${p}presence:${userId}`,
    challenge: (id: string) => `${p}challenge:${id}`,
    challengesOut: (userId: string) => `${p}user:${userId}:challenges-out`,
    challengesIn: (userId: string) => `${p}user:${userId}:challenges-in`,
    challengeExpiries: `${p}challenge-expiries`,
    game: (id: string) => `${p}game:${id}`,
    gameEvals: (id: string) => `${p}game:${id}:evals`,
    gameOwner: (id: string) => `${p}game-owner:${id}`,
    activeGames: `${p}active-games`,
    userGames: (userId: string) => `${p}user-games:${userId}`,
    persistPending: `${p}persist-pending`,
    evalEmitted: (id: string, ply: number) => `${p}eval-emitted:${id}:${ply}`,
    practice: (id: string) => `${p}practice:${id}`,
    rate: (scope: string, id: string) => `${p}rate:${scope}:${id}`,
    /** pub/sub: another instance changed a game, its owner must reschedule timers. */
    touchedChannel: `${p}realtime:game-touched`,
  }
}
export type Keys = ReturnType<typeof makeKeys>

/** Socket.IO room names. */
export const rooms = {
  user: (userId: string) => `user:${userId}`,
  game: (gameId: string) => `game:${gameId}`,
  evalSpectators: (gameId: string) => `game:${gameId}:eval:spectators`,
  evalPlayers: (gameId: string) => `game:${gameId}:eval:players`,
  practice: (id: string) => `practice:${id}`,
}
