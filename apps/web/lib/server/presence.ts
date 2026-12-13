import 'server-only'
import type { PresenceStatus } from '@chess/protocol'
import { redis } from './redis'

export type PresenceValue = { status: PresenceStatus; gameId?: string }

/**
 * Parse the value apps/realtime stores at `presence:<userId>` (spec 02: "the value is the status and game id").
 * Accepts JSON `{ status, gameId? }`, or a plain `online` / `playing` / `playing:<gameId>` string.
 */
export function parsePresence(raw: string | null): PresenceValue {
  if (!raw) return { status: 'offline' }
  try {
    const v = JSON.parse(raw) as { status?: unknown; gameId?: unknown }
    if (v && (v.status === 'online' || v.status === 'playing')) {
      return typeof v.gameId === 'string' ? { status: v.status, gameId: v.gameId } : { status: v.status }
    }
  } catch {
    // not JSON
  }
  const [status, gameId] = raw.split(':')
  if (status === 'playing') return gameId ? { status, gameId } : { status }
  if (status === 'online') return { status }
  return { status: 'offline' }
}

/** Presence for many users at once; users who chose "show me as offline" are reported offline. */
export async function getPresence(userIds: string[], hidden: ReadonlySet<string> = new Set()): Promise<Map<string, PresenceValue>> {
  const out = new Map<string, PresenceValue>()
  if (userIds.length === 0) return out
  let values: (string | null)[] = []
  try {
    values = await redis().mget(...userIds.map((id) => `presence:${id}`))
  } catch {
    values = userIds.map(() => null)
  }
  userIds.forEach((id, i) => out.set(id, hidden.has(id) ? { status: 'offline' } : parsePresence(values[i] ?? null)))
  return out
}
