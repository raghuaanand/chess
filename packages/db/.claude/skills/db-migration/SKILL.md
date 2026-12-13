---
name: db-migration
description: Make a safe PostgreSQL schema change with Prisma in packages/db, covering additive vs expand/contract changes, reviewing generated SQL, lock risk, concurrent indexes, backfills, seed and tests. Use for any change to prisma/schema.prisma.
---

# Database migration

## 1. Classify the change
| Change | Path |
|---|---|
| New table, new nullable column, new index on a small table | **Additive**: one migration |
| New NOT NULL column | add nullable → backfill → set NOT NULL (with default) in a later migration |
| Rename column/table, change type | **Expand/contract**: add new → dual-write → backfill → switch reads → drop old (separate deploys) |
| Index on a big table (`Move`, `LibraryGame`, `RatingHistory`) | hand-written migration with `CREATE INDEX CONCURRENTLY` |
| Drop column/table | only after no deployed code reads it; keep one release in between |

## 2. Make it
```bash
# edit prisma/schema.prisma
pnpm --filter @chess/db prisma migrate dev --name <short-change-name>
```
For concurrent indexes use `--create-only`, then edit the SQL (CONCURRENTLY can't run inside a transaction, so it must be the only statement in its migration file).

## 3. Review the SQL
- First line: `-- purpose: …` comment.
- No unexpected `DROP`, no table rewrite on a big table (`ALTER COLUMN TYPE`, adding a column with a volatile default).
- Foreign keys have indexes on the referencing column.
- Enum changes: adding values is fine; removing/renaming needs expand/contract.

## 4. Code and data
- Update query helpers in `src/queries/` and any `Json` column schemas in `packages/protocol`.
- Backfills run as a script (`scripts/backfill-<name>.ts`) in batches of ≤ 5,000 rows with progress logs, never inside the migration for big tables.
- Update `prisma/seed.ts` so `pnpm --filter @chess/db seed` works on an empty database.

## 5. Test
- `pnpm --filter @chess/db test` (throwaway Docker Postgres): migrate from zero, seed, run query helper tests.
- For hot queries, paste `EXPLAIN (ANALYZE, BUFFERS)` output into the PR.

## Never
- Edit or delete an applied migration.
- Use `prisma db push` outside local experiments.
- Put secrets or real user data in seed files.

See `references/expand-contract-example.md`.
