import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { findRootEnv, loadRootEnv } from './index.js'

const saved = { ...process.env }
afterEach(() => {
  process.env = { ...saved }
})

function repo(env: string | null): { root: string; deep: string } {
  const root = mkdtempSync(join(tmpdir(), 'envtest-'))
  writeFileSync(join(root, 'pnpm-workspace.yaml'), 'packages: []\n')
  if (env !== null) writeFileSync(join(root, '.env'), env)
  const deep = join(root, 'apps', 'x', 'src')
  mkdirSync(deep, { recursive: true })
  return { root, deep }
}

describe('loadRootEnv', () => {
  it('overrides an existing variable with the repo .env value', () => {
    const { deep } = repo('DATABASE_URL=postgresql://chess@localhost:5433/chess\nEMPTY=\n')
    process.env['DATABASE_URL'] = 'postgresql://someone-else@localhost:5432/postgres'
    expect(loadRootEnv(deep)).toMatch(/\.env$/)
    expect(process.env['DATABASE_URL']).toBe('postgresql://chess@localhost:5433/chess')
  })
  it('does not blank out variables that are empty in .env', () => {
    const { deep } = repo('EMPTY=\n')
    process.env['EMPTY'] = 'from-env'
    loadRootEnv(deep)
    expect(process.env['EMPTY']).toBe('from-env')
  })
  it('returns null when there is no .env (production)', () => {
    const { deep } = repo(null)
    expect(loadRootEnv(deep)).toBeNull()
    expect(findRootEnv(deep)).toBeNull()
  })
})
