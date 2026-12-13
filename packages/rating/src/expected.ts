import { Q } from './params.js'

/** Glicko g(RD): discounts an opponent whose rating is uncertain. */
export const g = (rd: number): number => 1 / Math.sqrt(1 + (3 * Q * Q * rd * rd) / (Math.PI * Math.PI))

/** Expected score of a player rated `r` against an opponent `rOpp` with deviation `rdOpp`. */
export const expectedScore = (r: number, rOpp: number, rdOpp: number): number =>
  1 / (1 + Math.pow(10, (-g(rdOpp) * (r - rOpp)) / 400))
