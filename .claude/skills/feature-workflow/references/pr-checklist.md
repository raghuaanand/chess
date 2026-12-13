# Pull request template

```markdown
## What
<one paragraph, plain language: what a player can now do>

## Spec
docs/features/NN-name.md (section …)

## How
- protocol: <schemas added/changed>
- pure packages: <functions added/changed>
- server: <handlers, Redis keys, tables>
- ui: <pages/components>

## Tests
- unit: <files>
- e2e: <scenario or "n/a">
- manual: <steps you clicked through>

## Parity
<Chess.com behaviours relied on, and their status in docs/research/chesscom-parity.md>

## Risk
<clocks / ratings / data migration / none>
```

## Reviewer checklist
- Server is the only authority for moves, clocks, results, ratings.
- Every new socket event: schema, rate limit, auth check, membership check (is the sender a player in this game?).
- Every new Redis key: name pattern documented, TTL set, cleaned up at game end.
- Migrations: backwards compatible with the running code (add column → deploy → backfill → enforce).
- Numbers: ratings/cp/ms are integers; probabilities are floats in [0,1].
- Copy: no Chess.com names, art, sounds or text.
