import { Chess, validateFen as cjValidateFen } from 'chess.js'
import { applyUci, newGame, type GameState } from './game.js'
import { STARTING_FEN, type Result } from './types.js'

export function validateFen(fen: string): { ok: true } | { ok: false; error: string } {
  const r = cjValidateFen(fen)
  if (!r.ok) return { ok: false, error: r.error ?? 'Invalid FEN' }
  try {
    new Chess(fen)
    return { ok: true }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Invalid FEN' }
  }
}

/** SAN for a UCI move in `fen`, or null if illegal. */
export function uciToSan(fen: string, uci: string): string | null {
  const r = applyUci(newGame(fen), uci)
  return r.ok ? r.move.san : null
}

/** UCI for a SAN move in `fen`, or null if illegal / ambiguous. */
export function sanToUci(fen: string, san: string): string | null {
  const chess = new Chess(fen)
  try {
    const mv = chess.move(san)
    return `${mv.from}${mv.to}${mv.promotion ?? ''}`
  } catch {
    return null
  }
}

/** `[%clk]` value: `h:mm:ss.t` (tenths, truncated). */
export function formatClk(ms: number): string {
  const tenths = Math.floor(Math.max(0, ms) / 100)
  const t = tenths % 10
  const totalSec = Math.floor(tenths / 10)
  const h = Math.floor(totalSec / 3600)
  const mm = Math.floor((totalSec % 3600) / 60)
  const ss = totalSec % 60
  return `${h}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}.${t}`
}

/** Parse `h:mm:ss`, `h:mm:ss.t` or `mm:ss(.d+)` into ms. */
export function parseClk(text: string): number | null {
  const m = /^(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:\.(\d+))?$/.exec(text.trim())
  if (!m) return null
  const [, h, mm, ss, frac] = m
  const fracMs = frac ? Math.round(Number(`0.${frac}`) * 1000) : 0
  return ((Number(h ?? 0) * 60 + Number(mm)) * 60 + Number(ss)) * 1000 + fracMs
}

export type PgnHeaders = Record<string, string>

export interface PgnGame {
  headers: PgnHeaders
  initialFen: string
  /** UCI moves of the main line. */
  moves: string[]
  sans: string[]
  /** Mover's remaining time after each move (from `[%clk]`), null where absent. */
  clocksMs: (number | null)[]
  /** White-POV eval from `[%eval]`: centipawns or mate, null where absent. */
  evals: ({ cp: number } | { mate: number } | null)[]
  result: Result | '*'
}

const HEADER_ORDER = ['Event', 'Site', 'Date', 'Round', 'White', 'Black', 'Result']

export interface ToPgnInput {
  headers: PgnHeaders
  initialFen?: string
  moves: readonly string[]
  /** Mover's remaining ms after each move (after increment); omit or null to skip. */
  clocksMs?: readonly (number | null)[]
  result: Result | '*'
}

/** Export a game as PGN with `[%clk]` comments. Throws if a move is illegal. */
export function toPgn(input: ToPgnInput): string {
  const initialFen = input.initialFen ?? STARTING_FEN
  const headers: PgnHeaders = {
    Event: '?',
    Site: '?',
    Date: '????.??.??',
    Round: '-',
    White: '?',
    Black: '?',
    ...input.headers,
    Result: input.result,
  }
  if (initialFen !== STARTING_FEN) {
    headers.SetUp = '1'
    headers.FEN = initialFen
  }
  const ordered = [
    ...HEADER_ORDER.filter((k) => k in headers),
    ...Object.keys(headers).filter((k) => !HEADER_ORDER.includes(k)),
  ]
  const headerText = ordered.map((k) => `[${k} "${(headers[k] ?? '').replace(/"/g, '\\"')}"]`).join('\n')

  let state: GameState = newGame(initialFen)
  const tokens: string[] = []
  input.moves.forEach((uci, i) => {
    const r = applyUci(state, uci)
    if (!r.ok) throw new Error(`toPgn: move ${i} (${uci}) rejected: ${r.code}`)
    const n = fullmoveNumberOf(initialFen, i)
    if (state.sideToMove === 'w') tokens.push(`${n}.`)
    else if (i === 0 || input.clocksMs?.[i - 1] != null) tokens.push(`${n}...`)
    tokens.push(r.move.san)
    const clk = input.clocksMs?.[i]
    if (clk != null) tokens.push(`{ [%clk ${formatClk(clk)}] }`)
    state = r.state
  })
  tokens.push(input.result)
  return `${headerText}\n\n${wrap(tokens.join(' '), 80)}\n`
}

/** Full-move number of the move at `ply` (0-based) in a game starting at `initialFen`. */
export function fullmoveNumberOf(initialFen: string, ply: number): number {
  const parts = initialFen.trim().split(/\s+/)
  const start = Number(parts[5] ?? 1)
  const blackFirst = parts[1] === 'b'
  return start + Math.floor((ply + (blackFirst ? 1 : 0)) / 2)
}

function wrap(text: string, width: number): string {
  const out: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    if (line && line.length + 1 + word.length > width) {
      out.push(line)
      line = word
    } else line = line ? `${line} ${word}` : word
  }
  if (line) out.push(line)
  return out.join('\n')
}

/**
 * Parse one PGN game: headers, main line (variations skipped), `[%clk]` and `[%eval]` comments.
 * Throws on an illegal move.
 */
export function parsePgn(pgn: string): PgnGame {
  const headers: PgnHeaders = {}
  const headerRe = /^\s*\[(\w+)\s+"((?:[^"\\]|\\.)*)"\]\s*$/gm
  let m: RegExpExecArray | null
  while ((m = headerRe.exec(pgn))) headers[m[1] as string] = (m[2] as string).replace(/\\"/g, '"')
  const movetext = pgn.replace(/^\s*\[.*\]\s*$/gm, '').trim()

  const initialFen = headers.FEN ?? STARTING_FEN
  let state = newGame(initialFen)
  const sans: string[] = []
  const moves: string[] = []
  const clocksMs: (number | null)[] = []
  const evals: PgnGame['evals'] = []
  let result: PgnGame['result'] = '*'

  let i = 0
  let depth = 0
  while (i < movetext.length) {
    const ch = movetext[i] as string
    if (/\s/.test(ch)) {
      i++
      continue
    }
    if (ch === '{') {
      const end = movetext.indexOf('}', i)
      const comment = movetext.slice(i + 1, end === -1 ? movetext.length : end)
      i = end === -1 ? movetext.length : end + 1
      if (depth === 0 && moves.length > 0) {
        const idx = moves.length - 1
        const clk = /\[%clk\s+([\d:.]+)\]/.exec(comment)
        if (clk) clocksMs[idx] = parseClk(clk[1] as string)
        const ev = /\[%eval\s+(#?-?[\d.]+)/.exec(comment)
        if (ev) {
          const v = ev[1] as string
          evals[idx] = v.startsWith('#') ? { mate: Number(v.slice(1)) } : { cp: Math.round(Number(v) * 100) }
        }
      }
      continue
    }
    if (ch === ';') {
      const end = movetext.indexOf('\n', i)
      i = end === -1 ? movetext.length : end + 1
      continue
    }
    if (ch === '(') {
      depth++
      i++
      continue
    }
    if (ch === ')') {
      depth = Math.max(0, depth - 1)
      i++
      continue
    }
    const tokEnd = movetext.slice(i).search(/[\s{}();]/)
    const token = tokEnd === -1 ? movetext.slice(i) : movetext.slice(i, i + tokEnd)
    i += token.length || 1
    if (depth > 0) continue
    if (token === '1-0' || token === '0-1' || token === '1/2-1/2' || token === '*') {
      result = token
      continue
    }
    if (/^\$\d+$/.test(token) || /^\d+\.+$/.test(token)) continue
    const san = token.replace(/^\d+\.+/, '').replace(/[!?]+$/, '')
    if (!san) continue
    const uci = sanToUci(state.fen, san)
    if (!uci) throw new Error(`parsePgn: illegal or unknown move "${san}" at ply ${moves.length}`)
    const r = applyUci(state, uci)
    if (!r.ok) throw new Error(`parsePgn: move ${san} rejected: ${r.code}`)
    state = r.state
    moves.push(uci)
    sans.push(r.move.san)
    clocksMs.push(null)
    evals.push(null)
  }
  if (result === '*' && headers.Result && ['1-0', '0-1', '1/2-1/2'].includes(headers.Result)) {
    result = headers.Result as Result
  }
  return { headers, initialFen: state.initialFen, moves, sans, clocksMs, evals, result }
}
