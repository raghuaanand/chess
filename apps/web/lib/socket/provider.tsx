'use client'
import * as React from 'react'
import { io, type Socket } from 'socket.io-client'
import {
  rest,
  type ClientToServerEvents,
  type CommandAck,
  type CommandName,
  type CommandPayload,
  type ServerToClientEvents,
} from '@chess/protocol'
import { usePresenceStore } from './presence-store'

export type AppSocket = Socket<ServerToClientEvents, ClientToServerEvents>

type Ctx = { socket: AppSocket | null; connected: boolean }
const SocketContext = React.createContext<Ctx>({ socket: null, connected: false })

const HEARTBEAT_MS = 15_000

async function fetchLiveToken(): Promise<string | null> {
  const res = await fetch('/api/live-token', { cache: 'no-store' })
  if (!res.ok) return null
  const parsed = rest.LiveTokenResponse.safeParse(await res.json())
  return parsed.success ? parsed.data.token : null
}

/**
 * One Socket.IO connection per tab (apps/web/CLAUDE.md). The `auth` callback runs on every (re)connect,
 * so each attempt carries a fresh 10-minute live token.
 */
export function SocketProvider({ enabled, children }: { enabled: boolean; children: React.ReactNode }) {
  const [state, setState] = React.useState<Ctx>({ socket: null, connected: false })
  const setPresence = usePresenceStore((s) => s.set)

  React.useEffect(() => {
    if (!enabled) return
    // 'same-origin': a reverse proxy serves /socket.io on the site's own address (the server's IP may change).
    // Dot access so Next.js inlines the value at build time.
    const configured = process.env.NEXT_PUBLIC_REALTIME_URL ?? 'http://localhost:4000'
    const url = configured === 'same-origin' ? window.location.origin : configured
    const socket: AppSocket = io(url, {
      transports: ['websocket'],
      withCredentials: true,
      reconnectionDelayMax: 10_000,
      auth: (cb) => {
        fetchLiveToken()
          .then((token) => cb({ token }))
          .catch(() => cb({ token: null }))
      },
    })
    let beat: number | undefined
    socket.on('connect', () => {
      setState({ socket, connected: true })
      socket.emit('presence:heartbeat', {}, () => undefined)
      window.clearInterval(beat)
      beat = window.setInterval(() => socket.emit('presence:heartbeat', {}, () => undefined), HEARTBEAT_MS)
    })
    socket.on('disconnect', () => {
      window.clearInterval(beat)
      setState({ socket, connected: false })
    })
    socket.on('presence:update', (p) => setPresence(p.userId, p.status, p.gameId))
    setState({ socket, connected: false })
    return () => {
      window.clearInterval(beat)
      socket.removeAllListeners()
      socket.disconnect()
      setState({ socket: null, connected: false })
    }
  }, [enabled, setPresence])

  return <SocketContext.Provider value={state}>{children}</SocketContext.Provider>
}

export function useSocket(): Ctx {
  return React.useContext(SocketContext)
}

/**
 * Send a command and wait for its ack. Times out as `{ ok: false, code: 'INTERNAL' }` so callers
 * always get a typed AckResult.
 */
export async function sendCommand<K extends CommandName>(
  socket: AppSocket | null,
  event: K,
  payload: CommandPayload<K>,
  timeoutMs = 8000,
): Promise<CommandAck<K>> {
  if (!socket?.connected) return { ok: false, code: 'INTERNAL', message: 'Not connected to the game server' }
  // Socket.IO's ack typing doesn't model `timeout()` + our AckResult; the payload is protocol-typed above.
  type WithAck = { emitWithAck: (e: K, p: CommandPayload<K>) => Promise<CommandAck<K>> }
  try {
    return await (socket.timeout(timeoutMs) as unknown as WithAck).emitWithAck(event, payload)
  } catch {
    return { ok: false, code: 'INTERNAL', message: 'The game server did not answer in time' }
  }
}
