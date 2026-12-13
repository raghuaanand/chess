# Handler template

```ts
import { GameResignC2S, type Ack } from '@chess/protocol'
import { requireAuth, rateLimit } from '../../guards'
import { gameStore } from '../game-store'
import { finishGame } from '../finish-game'

export function registerResign(io: Server, socket: Socket) {
  socket.on('game:resign', async (raw, ack: (a: Ack) => void) => {
    const userId = requireAuth(socket); if (!userId) return ack({ ok: false, code: 'UNAUTHENTICATED' })
    const p = GameResignC2S.safeParse(raw); if (!p.success) return ack({ ok: false, code: 'BAD_REQUEST' })
    if (!(await rateLimit(userId, 'game:resign'))) return ack({ ok: false, code: 'RATE_LIMITED' })

    const res = await gameStore.update(p.data.gameId, (g) => {
      const colour = g.seatOf(userId); if (!colour) return { error: 'NOT_A_PLAYER' }
      if (g.status !== 'active') return { error: 'GAME_OVER' }
      return { next: g.end({ result: colour === 'w' ? '0-1' : '1-0', termination: 'resignation' }) }
    })
    if (!res.ok) return ack(res)

    io.to(`game:${p.data.gameId}`).emit('game:end', res.value.endPayload)
    await finishGame(res.value)          // Postgres transaction + ratings + review job
    ack({ ok: true })
  })
}
```
