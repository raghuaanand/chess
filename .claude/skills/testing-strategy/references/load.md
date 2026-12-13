# k6 load scenario

Goal (PLAN.md Phase 7): 5 000 concurrent games per realtime node; clock fairness under 200 ms jitter.

```js
// tools/load/games.js - run: k6 run -e TARGET=wss://staging.example/socket.io/ games.js
import ws from 'k6/ws';
import { check } from 'k6';
export const options = { scenarios: { games: { executor: 'constant-vus', vus: 10000, duration: '10m' } } };
export default function () {
  // 1. get a test token (load-test users seeded), 2. connect with Engine.IO v4 framing ("40" connect packet),
  // 3. join a pre-created game (pairs of VUs share a game id), 4. play moves from a PGN with random think time,
  // 5. record: ack latency, game:moved fan-out latency, clock drift vs expected.
}
```
Notes:
- k6 talks raw WebSocket; Socket.IO framing must be done by hand (`42["game:move",{...}]` with ack ids) - or use the xk6 socket.io extension if maintained.
- Measure p50/p95/p99 ack latency, CPU and memory per node, Redis ops/s.
- Add network jitter with Toxiproxy in front of the node for the fairness test: compare server-charged time with the client's real think time; the difference must stay within the lag-credit cap.
