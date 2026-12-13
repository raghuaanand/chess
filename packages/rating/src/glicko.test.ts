import { describe, expect, it } from 'vitest'
import {
  DEFAULT_PARAMS,
  expectedScore,
  formatRating,
  g,
  inflateRd,
  initialRating,
  initialRatings,
  isProvisional,
  rateGame,
  ratingChangePreview,
  updateRating,
  updateRatingPeriod,
  type RatingState,
} from './index.js'

const established = (rating: number, rd = 50, gamesPlayed = 20): RatingState => ({ rating, rd, gamesPlayed })

describe('V1: Glickman 1995 worked example (raw formulas, no floors)', () => {
  const me = { rating: 1500, rd: 200 }
  const results = [
    { opponentRating: 1400, opponentRd: 30, score: 1 },
    { opponentRating: 1550, opponentRd: 100, score: 0 },
    { opponentRating: 1700, opponentRd: 300, score: 0 },
  ] as const

  it('matches g and E from the paper', () => {
    expect(g(30)).toBeCloseTo(0.9955, 4)
    expect(g(100)).toBeCloseTo(0.9531, 4)
    expect(g(300)).toBeCloseTo(0.7242, 4)
    expect(expectedScore(1500, 1400, 30)).toBeCloseTo(0.639, 3)
    expect(expectedScore(1500, 1550, 100)).toBeCloseTo(0.432, 3)
    expect(expectedScore(1500, 1700, 300)).toBeCloseTo(0.303, 3)
  })

  it('gives r′ ≈ 1464.1 and RD′ ≈ 151.4', () => {
    const r = updateRatingPeriod(me, results)
    expect(r.rating).toBeCloseTo(1464.1, 1)
    expect(r.rd).toBeCloseTo(151.4, 1)
  })

  it('pinned through the app path (no floors hit: 3 games < 5 → floor 150 < 151.4)', () => {
    expect(updateRating({ rating: 1500, rd: 200, gamesPlayed: 0 }, results)).toEqual({
      rating: 1464,
      rd: 151.4,
      gamesPlayed: 3,
    })
  })

  it('an empty period changes nothing', () => {
    expect(updateRatingPeriod(me, [])).toEqual(me)
  })
})

describe('V2: provisional vs established, equal ratings', () => {
  it('1200/350 (0 games) beats 1200/50 → 1375, RD 248.1', () => {
    const r = updateRating(initialRating('intermediate'), [{ opponentRating: 1200, opponentRd: 50, score: 1 }])
    expect(r).toEqual({ rating: 1375, rd: 248.1, gamesPlayed: 1 })
  })
})

describe('V3: established vs established', () => {
  it('1500/50 beats 1500/50 → 1507, RD floored to 50', () => {
    const raw = updateRatingPeriod({ rating: 1500, rd: 50 }, [{ opponentRating: 1500, opponentRd: 50, score: 1 }])
    expect(raw.rating).toBeCloseTo(1507.0, 0)
    expect(raw.rd).toBeLessThan(50)
    expect(updateRating(established(1500), [{ opponentRating: 1500, opponentRd: 50, score: 1 }])).toEqual({
      rating: 1507,
      rd: 50,
      gamesPlayed: 21,
    })
  })
})

describe('V4: inactivity', () => {
  it('RD 50 after 100 days ≈ 187.8 (c = 18.1)', () => {
    expect(inflateRd(50, 100)).toBeCloseTo(187.8, 1)
  })
  it('caps at 350', () => {
    expect(inflateRd(50, 400)).toBe(350)
    expect(inflateRd(349, 10)).toBe(350)
  })
  it('c returns 50 → ~350 in about a year', () => {
    expect(inflateRd(50, 365)).toBeCloseTo(350, -1)
  })
  it('no inflation for 0 or negative days', () => {
    expect(inflateRd(80, 0)).toBe(80)
    expect(inflateRd(80, -3)).toBe(80)
  })
  it('is applied before the game in updateRating', () => {
    const withGap = updateRating(established(1500), [{ opponentRating: 1500, opponentRd: 50, score: 1 }], {
      daysInactive: 100,
    })
    expect(withGap.rating).toBeGreaterThan(1507)
    expect(withGap.rd).toBeGreaterThan(50)
  })
})

describe('V5: rating floor', () => {
  it('a loss that would go below 100 stops at 100', () => {
    // 105/50 losing to 105/50 would be ≈ 98
    expect(updateRatingPeriod({ rating: 105, rd: 50 }, [{ opponentRating: 105, opponentRd: 50, score: 0 }]).rating).toBeLessThan(100)
    expect(updateRating(established(105), [{ opponentRating: 105, opponentRd: 50, score: 0 }]).rating).toBe(100)
    // provisional player at the floor stays there
    expect(updateRating({ rating: 120, rd: 350, gamesPlayed: 0 }, [{ opponentRating: 120, opponentRd: 50, score: 0 }]).rating).toBe(100)
  })
  it('an expected loss to a much stronger player costs little (110 → 108 vs 400)', () => {
    expect(updateRating(established(110), [{ opponentRating: 400, opponentRd: 50, score: 0 }]).rating).toBe(108)
  })
})

describe('provisional rule: 5 rated games (owner decision)', () => {
  it('isProvisional is true for 0..4 games and false from 5', () => {
    expect([0, 1, 2, 3, 4, 5, 6].map((n) => isProvisional(n))).toEqual([true, true, true, true, true, false, false])
  })
  it('formats provisional ratings with "?"', () => {
    expect(formatRating(812, 3)).toBe('812?')
    expect(formatRating(812, 5)).toBe('812')
  })
  it('RD cannot drop below 150 before the 5th game, and can after it', () => {
    let p = initialRating('beginner')
    const strongOpp = { opponentRating: 800, opponentRd: 50, score: 1 } as const
    const rds: number[] = []
    for (let i = 0; i < 12; i++) {
      p = updateRating(p, [strongOpp])
      rds.push(p.rd)
    }
    // games 1..4: floor 150 holds
    for (const rd of rds.slice(0, 4)) expect(rd).toBeGreaterThanOrEqual(150)
    // after the 5th game the 150 floor is gone and RD keeps shrinking toward 50
    expect(rds[11]!).toBeLessThan(150)
    expect(Math.min(...rds)).toBeGreaterThanOrEqual(50)
  })
  it('a provisional player moves much more per game than an established one', () => {
    const opp = { opponentRating: 1200, opponentRd: 50, score: 1 } as const
    const newbie = updateRating(initialRating('intermediate'), [opp]).rating - 1200
    const veteran = updateRating(established(1200), [opp]).rating - 1200
    expect(newbie).toBeGreaterThan(veteran * 10)
  })
})

describe('onboarding levels', () => {
  it('maps levels to 400/800/1200/1600 at RD 350, 0 games', () => {
    expect(initialRating('new')).toEqual({ rating: 400, rd: 350, gamesPlayed: 0 })
    expect(initialRating('beginner').rating).toBe(800)
    expect(initialRating('intermediate').rating).toBe(1200)
    expect(initialRating('advanced').rating).toBe(1600)
  })
  it('skip = Beginner', () => {
    expect(initialRating()).toEqual(initialRating('beginner'))
  })
  it('gives one rating per category', () => {
    expect(Object.keys(initialRatings('advanced')).sort()).toEqual(['blitz', 'bullet', 'daily', 'rapid'])
  })
})

describe('symmetry and sanity', () => {
  it('expected scores of two players sum to 1 when RDs are equal', () => {
    expect(expectedScore(1600, 1400, 80) + expectedScore(1400, 1600, 80)).toBeCloseTo(1, 12)
  })
  it('equal established players: win and loss are mirror images, draw is 0', () => {
    const p = ratingChangePreview(established(1500), established(1500))
    expect(p).toEqual({ win: 7, draw: 0, loss: -7 })
  })
  it('favourite gains less for a win than it loses for a loss', () => {
    const p = ratingChangePreview(established(1800), established(1500))
    expect(p.win).toBeGreaterThan(0)
    expect(p.loss).toBeLessThan(0)
    expect(Math.abs(p.loss)).toBeGreaterThan(p.win)
    expect(p.draw).toBeLessThan(0)
  })
  it('rateGame moves equal players in opposite directions by the same amount', () => {
    const { white, black } = rateGame(established(1500, 60), established(1500, 60), 1)
    expect(white.rating - 1500).toBe(1500 - black.rating)
    expect(white.gamesPlayed).toBe(21)
  })
  it('a draw between equal players changes nothing but RD', () => {
    const { white, black } = rateGame(established(1500, 80), established(1500, 80), 0.5)
    expect(white.rating).toBe(1500)
    expect(black.rating).toBe(1500)
    expect(white.rd).toBeLessThan(80)
  })
  it('never raises RD above rdMax', () => {
    const r = updateRating({ rating: 1500, rd: 350, gamesPlayed: 0 }, [{ opponentRating: 3000, opponentRd: 350, score: 1 }], {
      daysInactive: 10_000,
    })
    expect(r.rd).toBeLessThanOrEqual(DEFAULT_PARAMS.rdMax)
  })
})
