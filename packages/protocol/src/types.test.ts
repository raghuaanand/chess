import { describe, expectTypeOf, it } from 'vitest'
import type { ClientToServerEvents, CommandAck, ServerToClientEvents } from './events.js'

describe('socket.io event map types', () => {
  it('game:move handler gets a typed payload and ack', () => {
    type Handler = ClientToServerEvents['game:move']
    expectTypeOf<Parameters<Handler>[0]['uci']>().toEqualTypeOf<string>()
    expectTypeOf<Parameters<Handler>[0]['premove']>().toEqualTypeOf<boolean>()
    expectTypeOf<Parameters<Parameters<Handler>[1]>[0]>().toEqualTypeOf<CommandAck<'game:move'>>()
  })
  it('challenge:accept ack carries gameId on success', () => {
    const ack = (res: CommandAck<'challenge:accept'>) => (res.ok ? res.gameId : res.code)
    expectTypeOf(ack).returns.toEqualTypeOf<string>()
  })
  it('server facts are single-argument listeners', () => {
    expectTypeOf<Parameters<ServerToClientEvents['game:end']>[0]['termination']>().toEqualTypeOf<
      | 'checkmate'
      | 'resign'
      | 'timeout'
      | 'timeout_vs_insufficient'
      | 'stalemate'
      | 'insufficient'
      | 'repetition'
      | 'fifty_moves'
      | 'agreement'
      | 'abandoned'
      | 'aborted'
    >()
  })
})
