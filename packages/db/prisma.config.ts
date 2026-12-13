import { defineConfig } from 'prisma/config'

// DATABASE_URL comes from the root .env (loaded by the scripts with --env-file) or the environment.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env['DATABASE_URL'] ?? 'postgresql://chess:chess@localhost:5433/chess' },
})
