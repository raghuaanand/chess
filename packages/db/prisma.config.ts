import { loadRootEnv } from '@chess/env'
import { defineConfig } from 'prisma/config'

// The repo-root .env wins over a machine-wide DATABASE_URL (which may belong to another project).
loadRootEnv(import.meta.dirname)
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env['DATABASE_URL'] ?? 'postgresql://chess:chess@localhost:5433/chess' },
})
