'use client'
/** Small synthesized sounds (Web Audio, no sound files). Off unless the user turns them on. */
export type SoundKind = 'move' | 'capture' | 'end' | 'low'

const KEY = 'sound'
let ctx: AudioContext | null = null

export function soundEnabled(): boolean {
  try {
    return localStorage.getItem(KEY) === 'on'
  } catch {
    return false
  }
}

export function setSoundEnabled(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off')
  } catch {
    /* private mode */
  }
}

const TONES: Record<SoundKind, { f: number; ms: number; type: OscillatorType; gain: number }> = {
  move: { f: 520, ms: 60, type: 'triangle', gain: 0.12 },
  capture: { f: 300, ms: 90, type: 'square', gain: 0.08 },
  end: { f: 660, ms: 260, type: 'sine', gain: 0.12 },
  low: { f: 880, ms: 80, type: 'sine', gain: 0.08 },
}

export function playSound(kind: SoundKind): void {
  if (typeof window === 'undefined' || !soundEnabled()) return
  try {
    ctx ??= new AudioContext()
    const t = TONES[kind]
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = t.type
    osc.frequency.value = t.f
    g.gain.value = t.gain
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t.ms / 1000)
    osc.connect(g).connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + t.ms / 1000)
  } catch {
    /* no audio */
  }
}
