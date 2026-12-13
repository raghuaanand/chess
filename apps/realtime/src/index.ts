import { loadRootEnv } from '@chess/env'

// First: the repo-root .env overrides the shell (which may point at unrelated databases).
loadRootEnv()

const { createRealtimeServer } = await import('./server.js')
const server = await createRealtimeServer()
const port = await server.listen()
console.log(`[realtime] listening on :${port}`)

const shutdown = async () => {
  await server.close()
  process.exit(0)
}
process.on('SIGINT', () => void shutdown())
process.on('SIGTERM', () => void shutdown())
