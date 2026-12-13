import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { createInterface } from 'node:readline'
import { InfoCollector, parseBestMove, type InfoLine } from './uci.js'

export type GoLimit = { depth: number } | { movetime: number } | { nodes: number }

export type SearchRequest = {
  fen: string
  moves?: string[]
  limit: GoLimit
  multipv?: number
  /** Strength limiting for the Practice Arena. */
  elo?: number
  skillLevel?: number
}

export type SearchResult = { bestmove: string | null; ponder?: string; lines: InfoLine[] }

/** One long-lived Stockfish process. Runs one search at a time (the pool serialises access). */
export class Engine {
  private proc: ChildProcessWithoutNullStreams
  private listeners: ((line: string) => void)[] = []
  name = 'stockfish'
  private dead = false
  private startError: Error | null = null

  private constructor(private readonly path: string, private readonly options: Record<string, string | number>) {
    this.proc = spawn(path, [], { stdio: 'pipe' })
    this.proc.on('exit', () => {
      this.dead = true
    })
    this.proc.on('error', (err) => {
      this.dead = true
      this.startError = err
      for (const fn of [...this.listeners]) fn('__engine_error__')
    })
    createInterface({ input: this.proc.stdout }).on('line', (l) => {
      for (const fn of [...this.listeners]) fn(l)
    })
  }

  static async start(path: string, options: Record<string, string | number> = {}): Promise<Engine> {
    const e = new Engine(path, options)
    await e.handshake()
    return e
  }

  get alive(): boolean {
    return !this.dead
  }

  private send(cmd: string): void {
    if (this.dead) return
    this.proc.stdin.write(cmd + '\n')
  }

  private waitFor(pred: (l: string) => boolean, onLine?: (l: string) => void, timeoutMs = 60_000): Promise<string> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.listeners = this.listeners.filter((x) => x !== fn)
        reject(new Error('engine timeout'))
      }, timeoutMs)
      const fn = (l: string) => {
        onLine?.(l)
        if (pred(l)) {
          clearTimeout(timer)
          this.listeners = this.listeners.filter((x) => x !== fn)
          resolve(l)
        }
      }
      this.listeners.push(fn)
    })
  }

  private async handshake(): Promise<void> {
    const idLine = this.waitFor(
      (l) => l === 'uciok' || l === '__engine_error__',
      (l) => {
        if (l.startsWith('id name ')) this.name = l.slice(8).trim()
      },
      10_000,
    )
    this.send('uci')
    await idLine
    if (this.startError) throw new Error(`cannot start engine at ${this.path}: ${this.startError.message}`)
    const opts = { Threads: 1, Hash: 64, UCI_ShowWDL: 'true', ...this.options }
    for (const [k, v] of Object.entries(opts)) this.send(`setoption name ${k} value ${v}`)
    await this.ready()
  }

  async ready(): Promise<void> {
    const p = this.waitFor((l) => l === 'readyok', undefined, 30_000)
    this.send('isready')
    await p
  }

  async newGame(): Promise<void> {
    this.send('ucinewgame')
    await this.ready()
  }

  async search(req: SearchRequest): Promise<SearchResult> {
    const limitStrength = req.elo !== undefined
    this.send(`setoption name MultiPV value ${req.multipv ?? 1}`)
    this.send(`setoption name UCI_LimitStrength value ${limitStrength}`)
    if (limitStrength) this.send(`setoption name UCI_Elo value ${req.elo}`)
    this.send(`setoption name Skill Level value ${req.skillLevel ?? 20}`)
    await this.ready()
    const collector = new InfoCollector()
    const done = this.waitFor((l) => l.startsWith('bestmove'), (l) => collector.push(l), 120_000)
    const moves = req.moves?.length ? ` moves ${req.moves.join(' ')}` : ''
    this.send(`position fen ${req.fen}${moves}`)
    const l = req.limit
    this.send('depth' in l ? `go depth ${l.depth}` : 'movetime' in l ? `go movetime ${l.movetime}` : `go nodes ${l.nodes}`)
    const bm = parseBestMove(await done)
    return { bestmove: bm?.best ?? null, ...(bm?.ponder ? { ponder: bm.ponder } : {}), lines: collector.result() }
  }

  stop(): void {
    this.send('stop')
  }

  quit(): void {
    if (!this.dead) this.send('quit')
  }
}
