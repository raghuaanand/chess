/**
 * A friendship row is keyed by (userA, userB) with userA < userB.
 * A request's public id, seen from either user, is the OTHER user's id (unique per viewer, fits protocol ids).
 */
export function pairOf(x: string, y: string): { userA: string; userB: string } {
  return x < y ? { userA: x, userB: y } : { userA: y, userB: x }
}

/** LIKE pattern for a case-insensitive username prefix, with %, _ and \ escaped. */
export function prefixPattern(q: string): string {
  return q.toLowerCase().replace(/[\\%_]/g, (c) => `\\${c}`) + '%'
}
