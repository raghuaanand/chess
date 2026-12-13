-- Purpose: fuzzy/prefix search for player usernames, library players and opening names (pg_trgm).
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX IF NOT EXISTS "user_username_trgm_idx" ON "user" USING gin ("username" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "LibraryGame_white_trgm_idx" ON "LibraryGame" USING gin ("white" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "LibraryGame_black_trgm_idx" ON "LibraryGame" USING gin ("black" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Opening_name_trgm_idx" ON "Opening" USING gin ("name" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Game_open_status_idx" ON "Game" ("status") WHERE "status" IN ('created', 'started');
