# packages/db: PostgreSQL schema and access

Prisma schema, migrations, seed data and typed query helpers. Every app that touches Postgres imports the client from here.

## Folder layout
```
prisma/
  schema.prisma
  migrations/        generated; never edit once applied
  seed.ts            dev users, friendships, a few finished games with reviews
src/
  client.ts          singleton PrismaClient
  queries/           helpers per area (users, friends, games, ratings, reviews, library)
  index.ts
```

## Model sketch (v1, from docs/architecture.md)
```prisma
model User        { id String @id @default(cuid()); email String @unique; username String @unique; createdAt DateTime @default(now()) }
model Profile     { userId String @id; displayName String?; country String?; bio String?; avatarUrl String?; onboardingLevel OnboardingLevel; showOnline Boolean @default(true) }
model Rating      { userId String; category Category; rating Int; rd Int; vol Float?; gamesPlayed Int @default(0); provisional Boolean @default(true); updatedAt DateTime @updatedAt; @@id([userId, category]) }
model RatingHistory { id String @id @default(cuid()); userId String; category Category; gameId String; before Int; after Int; at DateTime @default(now()) }
model Friendship  { userA String; userB String; status FriendStatus; requestedBy String; createdAt DateTime @default(now()); @@id([userA, userB]) }   // userA < userB
model Challenge   { id String @id; fromId String; toId String; baseMs Int?; incrementMs Int?; daysPerMove Int?; colour ColourChoice; rated Boolean; status ChallengeStatus; createdAt DateTime; expiresAt DateTime }
model Game        { id String @id; whiteId String?; blackId String?; baseMs Int?; incrementMs Int?; daysPerMove Int?; category Category; rated Boolean; status GameStatus; result Result?; termination String?;
                    initialFen String; pgn String?; startedAt DateTime?; endedAt DateTime?; whiteRatingBefore Int?; whiteRatingAfter Int?; blackRatingBefore Int?; blackRatingAfter Int?; source GameSource }
model Move        { gameId String; ply Int; san String; uci String; fenAfter String; clockWhiteMs Int?; clockBlackMs Int?; moveTimeMs Int?; at DateTime; @@id([gameId, ply]) }
model Review      { gameId String; engineVersion String; depth Int; thresholdsVersion Int; perMove Json; accuracyWhite Float; accuracyBlack Float; keyMoments Json; createdAt DateTime @default(now()); @@id([gameId, engineVersion]) }
model LibraryGame { id String @id; white String; black String; whiteElo Int?; blackElo Int?; event String?; date String?; eco String?; pgn String; source String }
model Opening     { id String @id @default(cuid()); eco String; name String; pgn String; uci String; epd String @unique }   // open ECO dataset (lichess-org/chess-openings, CC0); used for book detection and Practice Arena
enum Category { bullet blitz rapid daily }
```
White/black ids are nullable so practice games against the computer fit the same table.

## Indexes
- `User(lower(username))` unique + trigram (`pg_trgm`) for prefix/fuzzy search
- `Game(whiteId, endedAt desc)`, `Game(blackId, endedAt desc)`: profile history
- `Game(status)` partial where status in ('created','started') (daily games, crash recovery)
- `RatingHistory(userId, category, at)`: rating chart
- `Friendship(userB)`: reverse lookups
- `Challenge(toId, status)`
- `LibraryGame(white)`, `LibraryGame(black)`, `LibraryGame(eco)` (trigram on names)
- `Opening(eco)`, trigram on `Opening(name)` for `/api/openings?q=`; `epd` unique for position lookup (book detection)

## Migration rules
- Never edit or delete a migration that has been applied in any environment; add a new one.
- Rename or change type with expand → backfill → switch reads → contract, across separate deploys.
- Big tables (`Move`, `LibraryGame`): create indexes `CONCURRENTLY` in a hand-written migration.
- Each migration has a one-line purpose comment at the top of its SQL.
- Game end (Game + Moves + Rating + RatingHistory) is written in one `$transaction`.

## Commands
```bash
pnpm --filter @chess/db prisma migrate dev --name <change>
pnpm --filter @chess/db prisma generate
pnpm --filter @chess/db seed
pnpm --filter @chess/db test       # against docker postgres
```

## Gotchas
- Store `Friendship` with `userA < userB` to avoid duplicate pairs.
- Deleting a user anonymises their games (null id + "deleted" display), never deletes opponents' history.
- `Json` columns are not validated by Prisma; parse them with `packages/protocol` schemas when reading.

## Skills and agents
`db-migration` (in `packages/db/.claude/skills/`) · owner agent `db-engineer`.
