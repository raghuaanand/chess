/**
 * Who may see live evaluation / win probability (spec 05 "Who can see it (firm rule)", owner-approved
 * 2026-12-13). Live evaluation is engine assistance: a player of a rated game in progress NEVER sees it.
 *
 * | Viewer    | Rated in progress | Casual in progress            | Finished / review | Practice |
 * |-----------|-------------------|-------------------------------|-------------------|----------|
 * | Player    | never             | only if both opted in pre-game | yes               | yes      |
 * | Spectator | yes (1-move delay default) | yes                  | yes               | n/a      |
 *
 * Pure: it knows roles and game flags, not users. apps/realtime maps sockets to a viewer role and
 * uses this to decide room membership for `eval:update` — hiding it in the UI is not enough.
 */
export type EvalViewerRole = 'player' | 'spectator'

export interface EvalGameContext {
  kind: 'live' | 'practice'
  status: 'created' | 'started' | 'ended' | 'aborted'
  rated: boolean
  /** True only if BOTH players switched "Show win probability" on before the first move. */
  bothPlayersOptedIn: boolean
}

export function isInProgress(game: EvalGameContext): boolean {
  return game.status === 'created' || game.status === 'started'
}

export function canSeeEval(viewer: { role: EvalViewerRole }, game: EvalGameContext): boolean {
  if (game.kind === 'practice') return viewer.role === 'player'
  if (!isInProgress(game)) return true
  if (viewer.role === 'spectator') return true
  if (game.rated) return false
  return game.bothPlayersOptedIn
}

/** How many plies spectators' evals lag behind (spec 05: 1-move delay, default on for rated games). */
export function spectatorDelayPlies(game: EvalGameContext, opts: { delayRated?: boolean } = {}): number {
  if (!isInProgress(game) || game.kind !== 'live') return 0
  return game.rated && opts.delayRated !== false ? 1 : 0
}
