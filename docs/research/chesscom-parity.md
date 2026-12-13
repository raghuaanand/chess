# Chess.com parity checklist

Chess.com's help pages block automated reading (HTTP 403 on 2026-12-13), so the behaviours below are **our defaults based on general knowledge** and must be confirmed by a person who opens the pages in a browser. Every item is a config value in code, so a correction is a one-line change plus its test.

How to use this file:
- When you confirm an item, set its status to `confirmed` (or `differs`), write what you saw and the date, and update the config and the spec that mentions it.
- The `parity-researcher` agent prepares the list of pages to check. A human checks the ones that are blocked.
- Where Chess.com is silent or unclear, follow the documented Lichess behaviour and mark it `lichess-fallback`.

Verified facts (from Lichess source code, not Chess.com), kept here for reference:
- Win% from centipawns: `50 + 50 × (2 / (1 + exp(−0.00368208 × cp)) − 1)`, cp clamped ±1000. Source: `lichess-org/scalachess`, `core/src/main/scala/eval.scala`.
- Accuracy %: formula in spec 06. Source: `lichess-org/lila`, `modules/analyse/src/main/AccuracyPercent.scala`.

## Checklist

| # | Behaviour | Our default | Where in our docs/code | Source to check | Status |
|---|---|---|---|---|---|
| 1 | Bullet presets | 1\|0, 1\|1, 2\|1 (+30s, 20s\|1 under More) | spec 03; `chess-core/time-control/presets.ts` | Chess.com "New Game" time picker; help article on time controls | unverified |
| 2 | Blitz presets | 3\|0, 3\|2, 5\|0 (+5\|2, 5\|5) | spec 03 | same | unverified |
| 3 | Rapid presets | 10\|0, 15\|10, 30\|0 (+10\|5, 20\|0, 60\|0) | spec 03 | same | unverified |
| 4 | Daily options | 1, 2, 3, 5, 7, 14 days per move | spec 03 | Daily game creation screen | unverified |
| 5 | Category rule | estimated = base + 40 × increment; bullet < 3 min, blitz < 10 min, rapid ≥ 10 min | spec 03; `chess-core/time-control/category.ts` | Help: "What are the different time controls?" | unverified |
| 6 | Clocks before first moves | clocks don't run for each side's first move; first-move timer instead | spec 03, 04 | Play a game; help on abort | unverified |
| 7 | First-move timeout | 30 s each, then aborted | spec 04 | Help: "Why was my game aborted?" | unverified |
| 8 | Who can abort and until when | either player, until both have moved | spec 04 | same | unverified |
| 9 | Disconnect grace before claim | 60 s, then "claim win" | spec 04 | Help on disconnections/abandonment | unverified |
| 10 | Timeout vs insufficient material | draw if opponent cannot possibly mate | spec 03 | Help on draws / FIDE 6.9 | unverified (FIDE rule; Chess.com believed to follow) |
| 11 | Threefold and 50-move | automatic draw | spec 04 | Help on draws | unverified |
| 12 | Draw offer limits | max 3 per game, not twice without opponent moving | spec 04 | Play; help | unverified |
| 13 | Premoves | one premove (multi later) | spec 04 | Settings page | unverified |
| 14 | Takebacks in friend games | not in v1 | spec 04 | Help | unverified |
| 15 | Rematch window | 60 s | spec 04 | Play | unverified |
| 16 | Live challenge expiry | 60 s | spec 02 | Play | unverified |
| 17 | Daily challenge expiry | 7 days | spec 02 | Play | unverified |
| 18 | Challenge options | time control, colour (W/B/random), rated/unrated | spec 02 | Challenge dialog | unverified |
| 19 | Sign-up levels | New to chess, Beginner, Intermediate, Advanced | spec 01 | Sign-up flow | unverified |
| 20 | Starting ratings per level | 400 / 800 / 1200 / 1600 | spec 01; `rating/onboarding-levels.ts` | Sign-up flow; help "What is my starting rating?" | unverified |
| 21 | Rating system | Glicko (Glicko-1), separate per category | spec 01; ADR-0005 | Help "How do ratings work?" | unverified |
| 22 | Provisional definition | **Our rule: < 5 rated games in the category (owner decision)**; Chess.com's own rule may differ | spec 01 | Help on provisional ratings | owner-decided; Chess.com rule unverified |
| 23 | Rating floor | 100 | spec 01 | Help | unverified |
| 24 | Review classes | Brilliant, Great, Best, Excellent, Good, Book, Inaccuracy, Mistake, Miss, Blunder (+ Forced shown grey) | spec 06 | Help "How are moves classified?" | unverified |
| 25 | EP-loss thresholds | Best 0, Excellent ≤ 0.02, Good ≤ 0.05, Inaccuracy ≤ 0.10, Mistake ≤ 0.20, Blunder > 0.20 | spec 06; `review/thresholds.ts` | same | unverified |
| 26 | Brilliant / Great rules | our own definitions (Chess.com's are not public) | spec 06 | same | lichess-fallback n/a; own design |
| 27 | Accuracy formula | Lichess method (CAPS is not public) | spec 06 | — | decided: Lichess (verified source) |
| 28 | Eval shown to players during live game | never in rated; opt-in casual | spec 05 | Play a live game | unverified (believed hidden) |
| 29 | Clock display tenths | below 20 s | spec 03 | Play | unverified |
| 30 | Increment applied on first move | config `incrementOnFirstMove` (default false while clocks don't run) | spec 03 | Play a 3\|2 game and watch the clock | unverified |
| 31 | Flag vs "can the opponent still mate" | Lichess rule ported from scalachess: K+N vs K+Q and K+B vs K+R count as *cannot mate* (draw on flag), although helpmates exist under strict FIDE 6.9 | `packages/chess-core/src/can-still-mate.ts` | Test both positions on Chess.com | unverified |

## Not copied, on purpose
Names of features that are Chess.com trademarks or brand language (e.g. "CAPS", product names of their bots), their piece sets, board themes, sounds, icons and page layouts. We use our own names and our own design (`docs/design/DESIGN.md`).
