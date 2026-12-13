# Reconnect and resync

## Client
1. Socket.IO reconnects automatically (exponential backoff, max 5 s).
2. On `connect`: re-send `game:join { gameId }` for the open game → the ack is the full `GameState` (moves, FEN, clocks, pending draw offer, status, `serverNow`) → replace local state, reset the display clock.
3. If `connect_error` is `TOKEN_EXPIRED`: fetch `/api/live-token`, set `socket.auth.token`, `socket.connect()`.
4. Unacked moves are re-sent with the same `moveId`; the server's idempotency returns the original result. A `STALE_PLY` answer → `game:join` again.
5. A `game:moved` whose `ply` is not `lastPly + 1` → `game:join` for a fresh snapshot.
6. UI: "Reconnecting…" spinner; after 30 s "Still trying" (spec 04).

## Server (spec 04, all (verify) defaults)
- A player is **disconnected** when they have had no socket for 5 s during a started game.
- The opponent gets `game:opponent:connection { connected: false, claimableAt: now + 60 000 }`. The absent player's clock keeps running on their turn.
- After `claimableAt` (or when the absent player's clock runs out, whichever first) the opponent may send `game:claim-win` (result `abandoned`, or a draw if they cannot mate) or `game:claim-draw`. If nobody claims, the game goes on until a clock runs out.
- Reconnect in time → `game:opponent:connection { connected: true }`.
- Both disconnected: clocks run for the side to move; the game ends by timeout as usual.
- Before both sides' first moves, the first-move timer aborts instead (see `time-controls`).

## Instance failure
The game's owner lock (`gameowner:<id>`, 10 s TTL, renewed every 3 s) expires → another instance takes it, rebuilds the game from Redis (`game:<id>`, `game:<id>:moves`) and re-arms the flag timer (flagging at once if the time is past). Clients reconnect to any instance and send `game:join`.
