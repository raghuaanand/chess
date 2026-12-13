# Socket hardening

Adapted from the `realtime/websocket-engineer` agent in davila7/claude-code-templates (MIT), narrowed to this project.

- **TLS only:** `wss://` everywhere except local dev.
- **Origin check:** `cors: { origin: [WEB_ORIGIN] }` and reject handshakes whose `Origin` is not ours (stops cross-site WebSocket hijacking).
- **Short-lived token:** live token 10 min, checked on connect; the user id comes only from `socket.data.userId`, never from a payload.
- **Membership check:** every `game:*` command verifies the sender is the player whose turn/role it is.
- **Rate limits (per user, Redis token bucket):** moves 10/s burst, chat/draw/rematch 5/10 s, challenges 10/min, presence queries 30/min. Over limit → `RATE_LIMITED`, repeat offenders disconnected.
- **Message size:** `maxHttpBufferSize: 16_384` bytes.
- **Schema validation** on every event; unknown events are dropped and counted.
- **Backpressure:** don't queue unbounded messages for slow sockets; if a spectator is too slow, drop it.
- **Compression:** `perMessageDeflate: false` (messages are tiny; avoids CPU and compression attacks).
- **Logs:** never log tokens; log userId, event, code, latency.
