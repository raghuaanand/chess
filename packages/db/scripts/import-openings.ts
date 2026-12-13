// Imports opening names from lichess-org/chess-openings (CC0-1.0, checked 2026-12-13) into the Opening table.
// Download first:  for f in a b c d e; do gh api repos/lichess-org/chess-openings/contents/$f.tsv \
//                    -H "Accept: application/vnd.github.raw" > data/openings/$f.tsv; done
// Run:  pnpm --filter @chess/db import:openings [dir]
import { readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { parsePgn, replay } from '@chess/chess-core'
import { db } from '../dist/index.js'

const dir = resolve(import.meta.dirname, '../../..', process.argv[2] ?? 'data/openings')
const epd = (fen: string) => fen.split(' ').slice(0, 4).join(' ')

const rows = new Map<string, { eco: string; name: string; pgn: string; uci: string; epd: string }>()
for (const file of readdirSync(dir).filter((f) => f.endsWith('.tsv')).sort()) {
  const lines = readFileSync(join(dir, file), 'utf8').split('\n').slice(1)
  for (const line of lines) {
    const [eco, name, pgn] = line.split('\t')
    if (!eco || !name || !pgn) continue
    const parsed = parsePgn(pgn)
    const state = replay(parsed.initialFen, parsed.moves)
    const key = epd(state.fen)
    // Several names can reach one position (transpositions); keep the first (most general file order).
    if (!rows.has(key)) rows.set(key, { eco, name, pgn, uci: parsed.moves.join(' '), epd: key })
  }
}

console.log(`parsed ${rows.size} positions in ${Math.round(performance.now())} ms`)
const prisma = db()
const data = [...rows.values()]
await prisma.$transaction([prisma.opening.deleteMany(), prisma.opening.createMany({ data })])
console.log(`imported ${data.length} openings from ${dir}`)
await prisma.$disconnect()
