import { jobs } from '@chess/protocol'
import type { Ctx } from '../ctx.js'
import { bullJobId } from '../bull.js'
import { rooms } from '../keys.js'
import { isOver, type GameRecord } from '../games/types.js'
import { emitDelayedSpectatorEval } from './consumer.js'

/**
 * After a move: queue a short engine search for the new position (spec 05), but only if someone could
 * receive it (subscribed spectators or opted-in players). Also releases any delayed spectator eval.
 */
export async function enqueueLiveEval(ctx: Ctx, g: GameRecord): Promise<void> {
  try {
    await emitDelayedSpectatorEval(ctx, g)
    if (isOver(g) || g.timeControl.kind !== 'live') return
    const listeners = await ctx.io.in([rooms.evalSpectators(g.id), rooms.evalPlayers(g.id)]).fetchSockets()
    if (listeners.length === 0) return
    const ply = g.moves.length
    await ctx.queues.liveEval.add(
      jobs.QUEUE_NAMES.liveEval,
      {
        gameId: g.id,
        ply,
        initialFen: g.initialFen,
        moves: g.moves.map((m) => m.uci),
        fen: g.fen,
        deadline: ctx.cfg.now() + ctx.cfg.liveEvalBudgetMs,
        movetimeMs: ctx.cfg.liveEvalMovetimeMs,
      },
      { jobId: bullJobId(jobs.jobIds.liveEval(g.id, ply)), priority: 1, removeOnComplete: true, removeOnFail: true },
    )
  } catch (err) {
    ctx.log('warn', `live eval for ${g.id} not queued`, err)
  }
}
