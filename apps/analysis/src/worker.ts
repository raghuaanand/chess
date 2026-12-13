import { db } from '@chess/db'
import { jobs } from '@chess/protocol'
import { Worker } from 'bullmq'
import { Redis } from 'ioredis'
import { config } from './config.js'
import { EnginePool } from './engine/pool.js'
import { runLiveEval } from './jobs/live-eval.js'
import { runPracticeMove } from './jobs/practice-move.js'
import { runReview } from './jobs/review.js'

const connection = { url: config.redisUrl, maxRetriesPerRequest: null }

async function main(): Promise<void> {
  const pool = await EnginePool.start(config.stockfishPath, config.poolSize, { Hash: config.hashMb })
  const pub = new Redis(config.redisUrl)
  const prisma = db()
  console.log(`[analysis] ${pool.engineName} × ${config.poolSize}`)

  // Live evals and practice moves are short and latency-sensitive: they share the pool with reviews,
  // but reviews get at most half the engines so a long review never starves live games.
  const workers = [
    new Worker(jobs.QUEUE_NAMES.liveEval, (j) => runLiveEval(j.data, { pool, pub }), { connection, concurrency: config.poolSize }),
    new Worker(jobs.QUEUE_NAMES.practiceMove, (j) => runPracticeMove(j.data, { pool }), {
      connection,
      concurrency: config.poolSize,
    }),
    new Worker(jobs.QUEUE_NAMES.review, (j) => runReview(j.data, { pool, pub, db: prisma }), {
      connection,
      concurrency: Math.max(1, Math.floor(config.poolSize / 2)),
    }),
  ]
  for (const w of workers) w.on('failed', (job, err) => console.error(`[analysis] ${w.name} ${job?.id} failed:`, err.message))

  const shutdown = async () => {
    await Promise.all(workers.map((w) => w.close()))
    pool.close()
    pub.disconnect()
    await prisma.$disconnect()
    process.exit(0)
  }
  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
