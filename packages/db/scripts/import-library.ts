// Imports strong games from a Lichess open-database dump (CC0) into LibraryGame for the Practice Arena.
// Filter (spec 07): both players >= 2200, base time >= 180 s, rated standard, no BOT accounts, normal finish.
// Run:  pnpm --filter @chess/db import:library <file.pgn.zst> [sourceLabel] [maxGames]
// A truncated .zst (partial download) is fine: we stop at the decode error.
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { resolve } from 'node:path'
import { parsePgn } from '@chess/chess-core'
import { db } from '../dist/index.js'

const file = resolve(import.meta.dirname, '../../..', process.argv[2] ?? 'data/lichess/2026-11.head500M.pgn.zst')
const source = process.argv[3] ?? 'lichess-db-2026-11'
const maxGames = Number(process.argv[4] ?? 25_000)

type Raw = { headers: Record<string, string>; text: string }

function keep(h: Record<string, string>): boolean {
  const we = Number(h['WhiteElo']), be = Number(h['BlackElo'])
  const base = Number((h['TimeControl'] ?? '').split('+')[0])
  return (
    h['Event']?.startsWith('Rated') === true &&
    (h['Variant'] ?? 'Standard') === 'Standard' &&
    we >= 2200 && be >= 2200 &&
    base >= 180 &&
    h['WhiteTitle'] !== 'BOT' && h['BlackTitle'] !== 'BOT' &&
    (h['Termination'] === 'Normal' || h['Termination'] === 'Time forfeit') &&
    ['1-0', '0-1', '1/2-1/2'].includes(h['Result'] ?? '')
  )
}

async function* games(path: string): AsyncGenerator<Raw> {
  const z = spawn('zstd', ['-dc', path], { stdio: ['ignore', 'pipe', 'ignore'] })
  let headers: Record<string, string> = {}
  let lines: string[] = []
  let inMoves = false
  for await (const line of createInterface({ input: z.stdout })) {
    if (line.startsWith('[')) {
      if (inMoves) {
        yield { headers, text: lines.join('\n') }
        headers = {}
        lines = []
        inMoves = false
      }
      const m = /^\[(\w+) "(.*)"\]$/.exec(line)
      if (m) headers[m[1]!] = m[2]!
      lines.push(line)
    } else if (line.trim() !== '') {
      inMoves = true
      lines.push(line)
    } else {
      lines.push(line)
    }
  }
  // The last game of a truncated stream is incomplete: drop it.
}

const prisma = db()
await prisma.libraryGame.deleteMany({ where: { source } })
let seen = 0, kept = 0, bad = 0
let batch: Parameters<typeof prisma.libraryGame.createMany>[0] extends { data: infer D } ? Extract<D, unknown[]> : never = []
for await (const g of games(file)) {
  seen++
  if (!keep(g.headers)) continue
  try {
    parsePgn(g.text) // validates every move
  } catch {
    bad++
    continue
  }
  const h = g.headers
  batch.push({
    white: h['White'] ?? '?',
    black: h['Black'] ?? '?',
    whiteElo: Number(h['WhiteElo']),
    blackElo: Number(h['BlackElo']),
    event: h['Event'] ?? null,
    date: (h['UTCDate'] ?? h['Date'] ?? '').replaceAll('.', '-') || null,
    eco: h['ECO'] ?? null,
    result: h['Result'] ?? null,
    pgn: g.text,
    source,
  })
  kept++
  if (batch.length >= 500) {
    await prisma.libraryGame.createMany({ data: batch })
    batch = []
    console.log(`seen ${seen}, kept ${kept}, rejected ${bad}`)
  }
  if (kept >= maxGames) break
}
if (batch.length) await prisma.libraryGame.createMany({ data: batch })
console.log(`done: seen ${seen} games, imported ${kept} into LibraryGame (source ${source}), ${bad} failed move validation`)
await prisma.$disconnect()
process.exit(0)
