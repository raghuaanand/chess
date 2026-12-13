/**
 * Per-socket token buckets (in memory; a socket lives on one instance). Limits are generous for play and
 * strict for spammy actions. Cross-instance limits (e.g. challenges per 10 min) use Redis in the handlers.
 */
export type RateGroup = 'move' | 'command' | 'challenge'

const LIMITS: Record<RateGroup, { capacity: number; refillPerSec: number }> = {
  move: { capacity: 20, refillPerSec: 10 },
  command: { capacity: 20, refillPerSec: 5 },
  challenge: { capacity: 5, refillPerSec: 0.2 },
}

export class RateLimiter {
  private buckets = new Map<RateGroup, { tokens: number; at: number }>()
  constructor(private readonly now: () => number) {}

  take(group: RateGroup): boolean {
    const { capacity, refillPerSec } = LIMITS[group]
    const t = this.now()
    const b = this.buckets.get(group) ?? { tokens: capacity, at: t }
    b.tokens = Math.min(capacity, b.tokens + ((t - b.at) / 1000) * refillPerSec)
    b.at = t
    if (b.tokens < 1) {
      this.buckets.set(group, b)
      return false
    }
    b.tokens -= 1
    this.buckets.set(group, b)
    return true
  }
}

export function groupOf(event: string): RateGroup {
  if (event === 'game:move' || event === 'practice:move') return 'move'
  if (event === 'challenge:create') return 'challenge'
  return 'command'
}
