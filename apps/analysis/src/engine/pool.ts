import { Engine, type SearchRequest, type SearchResult } from './engine.js'

/** N engines; each search borrows one. Dead engines are replaced on next use. */
export class EnginePool {
  private idle: Engine[] = []
  private waiters: ((e: Engine) => void)[] = []
  private all: Engine[] = []

  private constructor(private readonly path: string, private readonly options: Record<string, string | number>) {}

  static async start(path: string, size: number, options: Record<string, string | number> = {}): Promise<EnginePool> {
    const pool = new EnginePool(path, options)
    const engines = await Promise.all(Array.from({ length: size }, () => Engine.start(path, options)))
    pool.all = engines
    pool.idle = [...engines]
    return pool
  }

  get engineName(): string {
    return this.all[0]?.name ?? 'stockfish'
  }

  private async acquire(): Promise<Engine> {
    const e = this.idle.pop()
    if (e) return e.alive ? e : this.replace(e)
    return new Promise((resolve) => this.waiters.push(resolve))
  }

  private async replace(dead: Engine): Promise<Engine> {
    const fresh = await Engine.start(this.path, this.options)
    this.all = this.all.map((x) => (x === dead ? fresh : x))
    return fresh
  }

  private release(e: Engine): void {
    const w = this.waiters.shift()
    if (w) w(e)
    else this.idle.push(e)
  }

  /** Run a function with exclusive use of one engine (e.g. a whole game review). */
  async with<T>(fn: (e: Engine) => Promise<T>): Promise<T> {
    const e = await this.acquire()
    try {
      return await fn(e)
    } finally {
      this.release(e)
    }
  }

  search(req: SearchRequest): Promise<SearchResult> {
    return this.with((e) => e.search(req))
  }

  close(): void {
    for (const e of this.all) e.quit()
  }
}
