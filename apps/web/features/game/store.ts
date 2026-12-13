'use client'
import { create } from 'zustand'
import type { FactPayload, GameState } from '@chess/protocol'
import { applyMoved, clocksRunning, fromSnapshot, withPending, type ClockSnap, type LiveView } from './logic'

export type EvalInfo = {
  ply: number
  features: FactPayload<'eval:update'>['features']
  prob: { w: number; d: number; b: number }
  modelVersion: string
}

type End = {
  result: string
  termination: string
  ratingChanges: FactPayload<'game:end'>['ratingChanges']
  reviewQueued: boolean
  /** True when we saw the game:end fact (the result dialog opens), false for a finished game opened later. */
  live: boolean
}

type GameStore = {
  view: LiveView | null
  clock: ClockSnap | null
  /** Ply being browsed in the move list; null = following the live position. */
  browsePly: number | null
  eval: EvalInfo | null
  end: End | null
  reviewReady: boolean
  /** Set when a fact arrives out of order: the page re-joins. */
  needsResync: boolean
  reset: () => void
  setSnapshot: (s: GameState) => void
  onMoved: (f: FactPayload<'game:moved'>) => void
  onClock: (f: FactPayload<'game:clock'>) => void
  playPending: (uci: string, moveId: string) => boolean
  dropPending: () => void
  setPremove: (uci: string | null) => void
  patch: (p: Partial<GameState>) => void
  onEnd: (f: FactPayload<'game:end'>) => void
  setEval: (e: EvalInfo) => void
  setReviewReady: () => void
  browse: (ply: number | null) => void
}

function clockFrom(s: Pick<GameState, 'remainingMs' | 'sideToMove' | 'status' | 'timeControl'>, ply: number): ClockSnap {
  return {
    remainingMs: s.remainingMs,
    sideToMove: s.sideToMove,
    running: clocksRunning(s.status, ply, s.timeControl.kind === 'live'),
    receivedAt: performance.now(),
  }
}

export const useGameStore = create<GameStore>((set, get) => ({
  view: null,
  clock: null,
  browsePly: null,
  eval: null,
  end: null,
  reviewReady: false,
  needsResync: false,
  reset: () => set({ view: null, clock: null, browsePly: null, eval: null, end: null, reviewReady: false, needsResync: false }),
  setSnapshot: (s) =>
    set((st) => ({
      view: { ...fromSnapshot(s), premove: st.view?.premove ?? null },
      clock: clockFrom(s, s.ply),
      needsResync: false,
      end:
        s.status === 'ended' || s.status === 'aborted'
          ? (st.end ?? { result: s.result ?? '*', termination: s.termination ?? 'aborted', ratingChanges: undefined, reviewQueued: false, live: false })
          : null,
    })),
  onMoved: (f) => {
    const v = get().view
    if (!v || f.gameId !== v.snapshot.gameId) return
    const r = applyMoved(v, f)
    if (r.kind === 'gap') return set({ needsResync: true })
    if (r.kind === 'stale') return
    set({ view: r.view, clock: clockFrom(r.view.snapshot, r.view.moves.length) })
  },
  onClock: (f) => {
    const v = get().view
    if (!v || f.gameId !== v.snapshot.gameId) return
    const snapshot = { ...v.snapshot, remainingMs: f.remainingMs, sideToMove: f.sideToMove, serverNow: f.serverNow }
    set({ view: { ...v, snapshot }, clock: clockFrom(snapshot, v.moves.length) })
  },
  playPending: (uci, moveId) => {
    const v = get().view
    if (!v) return false
    const next = withPending(v, uci, moveId)
    if (!next) return false
    set({ view: next, browsePly: null })
    return true
  },
  dropPending: () => {
    const v = get().view
    if (v) set({ view: { ...v, pending: null } })
  },
  setPremove: (uci) => {
    const v = get().view
    if (v) set({ view: { ...v, premove: uci } })
  },
  patch: (p) => {
    const v = get().view
    if (v) set({ view: { ...v, snapshot: { ...v.snapshot, ...p } } })
  },
  onEnd: (f) => {
    const v = get().view
    if (!v || f.gameId !== v.snapshot.gameId) return
    const snapshot: GameState = {
      ...v.snapshot,
      status: f.termination === 'aborted' ? 'aborted' : 'ended',
      result: f.result,
      termination: f.termination,
      remainingMs: f.remainingMs,
      drawOfferBy: undefined,
      claimableAt: undefined,
    }
    set({
      view: { ...v, snapshot, pending: null, premove: null },
      clock: { ...clockFrom(snapshot, v.moves.length), running: false },
      end: { result: f.result, termination: f.termination, ratingChanges: f.ratingChanges, reviewQueued: f.reviewQueued, live: true },
    })
  },
  setEval: (e) => {
    const cur = get().eval
    if (!cur || e.ply >= cur.ply) set({ eval: e })
  },
  setReviewReady: () => set({ reviewReady: true }),
  browse: (ply) => set({ browsePly: ply }),
}))
