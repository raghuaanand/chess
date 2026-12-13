'use client'
import { create } from 'zustand'
import type { z } from 'zod'
import type { ChallengeStatus, ChallengeView, DeclineReason as DeclineReasonSchema } from '@chess/protocol'

type DeclineReason = z.infer<typeof DeclineReasonSchema>

export type Outgoing = {
  challengeId: string
  toUserId: string
  toUsername: string
  expiresAt: number
  status: ChallengeStatus
  reason?: DeclineReason | undefined
}

type ChallengeState = {
  incoming: ChallengeView[]
  outgoing: Outgoing | null
  addIncoming: (c: ChallengeView) => void
  removeIncoming: (id: string) => void
  setOutgoing: (o: Outgoing | null) => void
  update: (id: string, status: ChallengeStatus, reason?: DeclineReason) => void
}

export const useChallengeStore = create<ChallengeState>((set) => ({
  incoming: [],
  outgoing: null,
  addIncoming: (c) =>
    set((s) => ({ incoming: [c, ...s.incoming.filter((x) => x.challengeId !== c.challengeId)] })),
  removeIncoming: (id) => set((s) => ({ incoming: s.incoming.filter((x) => x.challengeId !== id) })),
  setOutgoing: (outgoing) => set({ outgoing }),
  update: (id, status, reason) =>
    set((s) => ({
      incoming: status === 'pending' ? s.incoming : s.incoming.filter((x) => x.challengeId !== id),
      outgoing: s.outgoing?.challengeId === id ? { ...s.outgoing, status, reason } : s.outgoing,
    })),
}))
