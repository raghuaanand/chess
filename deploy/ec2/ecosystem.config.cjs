// pm2 process list, run by systemd (chess.service) through pm2-runtime.
const root = require('node:path').resolve(__dirname, '../..')
const common = { cwd: root, max_memory_restart: '700M', restart_delay: 3000, time: true }
module.exports = {
  apps: [
    { ...common, name: 'realtime', cwd: `${root}/apps/realtime`, script: 'dist/index.js' },
    { ...common, name: 'analysis', cwd: `${root}/apps/analysis`, script: 'dist/worker.js',
      env: { ENGINE_POOL_SIZE: '1', ENGINE_HASH_MB: '64' } },
    { ...common, name: 'web', cwd: `${root}/apps/web`, script: 'node_modules/next/dist/bin/next',
      args: 'start -p 3000 -H 127.0.0.1' },
  ],
}
