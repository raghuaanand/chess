# Race conditions and their rules

| Race | Rule |
|---|---|
| Move and flag at the same instant | A move that arrives within the 100 ms grace after the flag time (spec 03) is processed first; its clock charge uses server time minus capped lag credit. If the move counts, the flag timer is cancelled inside the same atomic update. |
| Both players resign / offer draw at once | Atomic update; the first applied wins; the second gets `GAME_OVER`. |
| Draw offer and move together | A move by the receiver declines the pending offer (spec 04). Flag while an offer is pending: the flag wins. |
| Accept rematch from both sides | One `rematch:<gameId>` key with `SET NX`; both land in the same new game. |
| Same player in two tabs moves twice | Second move has a stale `ply` → rejected with `STALE_PLY`. |
| Owner instance dies after writing a move but before emitting | The new owner tells clients to re-send `game:join` (or pushes the full state as in the `game:join` ack); clients reconcile by `ply`.|
| Persist fails after `ended` | Redis keeps state; retry job; reads of the game fall back to Redis until persisted. |
