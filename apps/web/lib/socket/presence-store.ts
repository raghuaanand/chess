'use client'
import { create } from 'zustand'
import type { PresenceStatus } from '@chess/protocol'

type Entry = { status: PresenceStatus; gameId?: string | undefined }

type PresenceState = {
  byUser: Record<string, Entry>
  set: (userId: string, status: PresenceStatus, gameId?: string) => void
}

/** Live presence pushed by `presence:update`; pages fall back to the status they loaded from REST. */
export const usePresenceStore = create<PresenceState>((set) => ({
  byUser: {},
  set: (userId, status, gameId) => set((s) => ({ byUser: { ...s.byUser, [userId]: { status, gameId } } })),
}))

export function usePresence(userId: string, initial: PresenceStatus): PresenceStatus {
  return usePresenceStore((s) => s.byUser[userId]?.status ?? initial)
}
