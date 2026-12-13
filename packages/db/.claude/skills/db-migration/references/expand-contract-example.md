# Expand/contract example: Game.timeControl string → baseMs/incrementMs ints

1. **Expand** (migration A): add `baseMs Int?`, `incrementMs Int?`. Deploy code that writes both old and new fields.
2. **Backfill** (script): parse old `timeControl` ("3+2") in batches → fill the new columns.
3. **Switch reads**: deploy code that reads only the new columns (still writes both).
4. **Contract** (migration B, next release): stop writing the old field; drop `timeControl`.

Each step is its own PR and deploy. If step 3 misbehaves, roll back the code; the data is still complete.
