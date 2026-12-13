# 02 · Friends, presence and challenges

## Goal
Find a person, see whether they are online, send them a challenge, and have it pop up on their screen wherever they are on the site. When they accept, both players are taken into the same game within about a second.

## User stories
- I search a username and see matching players with their online status and ratings.
- From a player's profile or my friends list I click **Challenge**, pick a time control, colour and rated/casual, and send it.
- My friend sees a pop-up (with sound) showing who challenged them, the time control, rated/casual and my rating. They click Accept or Decline.
- If they accept, both of us go straight to the game board. If they decline, or it expires, I'm told.
- I can cancel a challenge I sent before it's answered.
- I can add friends, accept friend requests, remove friends and block people. Blocked people can't find, challenge or message me.

## Search
| Rule | Value |
|---|---|
| Match | Username prefix, case-insensitive (`ILIKE 'q%'` on a lower-case index, or a trigram index for "contains" later) |
| Min query length | 2 characters |
| Results | Max 20, ordered: friends first, then online players, then exact match, then the rest alphabetically |
| Each result shows | avatar, username, country flag, status dot, blitz rating (or the best category), "Friend" chip |
| Hidden | users who blocked me or whom I blocked; deleted accounts |
| Rate limit | 30 searches / min per user |

## Friends
- Friend request → `Friendship(status=pending)`; the other user accepts → `accepted`. Either can remove.
- Block: `status=blocked` from the blocker's side; removes any friendship and pending challenges between them.
- Max 1,000 friends (default).
- Friends list shows online friends first, then "playing" (with a link to watch the game), then offline (sorted by last seen).

## Presence
| Status | Meaning |
|---|---|
| `online` | At least one tab connected to realtime with a heartbeat in the last 45 s |
| `playing` | Online and in a live game in progress (daily games don't count) |
| `offline` | No heartbeat for 45 s |

- The client heartbeats every 15 s. Redis key `presence:<userId>` with a 45 s TTL; the value is the status and game id.
- Changes are pushed to online friends (`presence:update`). Profiles and search read the current status on load.
- Privacy setting "Show me as offline" (default off): others always see `offline`, but challenges from friends still arrive.

## Challenges

### Creating
Options in the challenge dialog:

| Option | Values | Default |
|---|---|---|
| Time control | presets from spec 03 + custom | the user's last used time control, else 10|0 |
| Colour | White, Black, Random | Random |
| Rated | Rated / Casual | Rated |
| Start position | standard (custom FEN only in Practice) | standard |

Rules:
- Rated is allowed only if both players have a verified email and the time control is not custom-out-of-range.
- You can have at most **5 open outgoing challenges** and only **1 open challenge per recipient**. A new challenge to the same person replaces the old one.
- You can't challenge someone who blocked you (you get the generic error `CHALLENGE_UNAVAILABLE`; it doesn't say "blocked").
- Challenging an **offline** player: live time controls → refused with `RECIPIENT_OFFLINE`; daily → allowed (they see it next time they log in).
- Challenging a player who is **playing**: allowed; it is queued and shown when their game ends (the pop-up is held while they play, but a small badge appears).

### Lifetime
| Kind | Expires after |
|---|---|
| Live (bullet/blitz/rapid) | 60 s if the recipient doesn't answer (verify); or when the sender goes offline for 45 s |
| Daily | 7 days (verify) |

States: `pending → accepted | declined | cancelled | expired`. Only `pending` can move, and only once (enforced atomically in Redis).

### Accepting
1. Recipient sends `challenge:accept { challengeId }`.
2. Server atomically checks `pending`, sets `accepted`, resolves colour (Random = fair coin from a server RNG), creates the game in Redis and records it as `playing` for both.
3. Server emits `game:start` to both users' rooms with the game id, colours, time control and initial clocks.
4. Every tab of each user navigates to `/game/<id>` (only the tab that accepted or sent is focused; other tabs show a banner "Game in progress → open").

The target is under 1 s from the click to the board on screen for both.

### Pop-up (recipient)
- Appears top-right on every page, above everything except an open game board. During an open board it becomes a small badge.
- Shows avatar, username, rating (for the category of the challenge), time control, rated/casual, colour, a countdown ring for expiry, and **Accept** and **Decline** buttons.
- Sound (our own sound file) once; browser notification if the tab is hidden and permission has been given.
- More than one pending challenge: stacked, newest first, max 3 visible + "+N more".

## Socket events (proposed)

| Direction | Event | Payload (summary) |
|---|---|---|
| C→S | `presence:heartbeat` | `{}` |
| S→C | `presence:update` | `{ userId, status, gameId? }` |
| C→S | `challenge:create` | `{ toUserId, timeControl, colour, rated }` → ack `{ challengeId, expiresAt }` |
| S→C | `challenge:received` | `{ challenge }` |
| C→S | `challenge:cancel` | `{ challengeId }` |
| C→S | `challenge:accept` | `{ challengeId }` → ack `{ gameId }` |
| C→S | `challenge:decline` | `{ challengeId, reason?: 'generic'|'later'|'timeControl'|'rated' }` |
| S→C | `challenge:updated` | `{ challengeId, status }` (sent to both sides) |
| S→C | `game:start` | `{ gameId, white, black, timeControl, rated, clocks }` |

Error codes: `RECIPIENT_OFFLINE`, `CHALLENGE_UNAVAILABLE`, `TOO_MANY_CHALLENGES`, `CHALLENGE_EXPIRED`, `ALREADY_IN_GAME`, `EMAIL_NOT_VERIFIED`, `INVALID_TIME_CONTROL`.

## REST endpoints (proposed)
| Method | Path | Purpose |
|---|---|---|
| GET | `/api/search/users?q=` | Search |
| GET | `/api/friends` | List with status |
| POST | `/api/friends/requests` | `{ username }` |
| POST | `/api/friends/requests/:id/accept` · `/decline` | |
| DELETE | `/api/friends/:userId` | Remove |
| POST | `/api/blocks` · DELETE `/api/blocks/:userId` | Block / unblock |
| GET | `/api/challenges` | My pending (for page reload) |

## UI states
- Search: idle, typing (debounce 200 ms), loading, results, empty ("No players found"), error.
- Challenge dialog: open, sending (button spinner), sent (waiting card with countdown + Cancel), declined (reason shown), expired, error.
- Friends list: loading, empty ("Find friends" call to action), list.

## Data stored
Redis: `presence:<userId>`, `challenge:<id>` (TTL = expiry + 60 s), `user:<id>:challenges` set.
Postgres: `Friendship`, `Challenge` history row (written when it reaches a final state; for abuse checks and stats).

## Edge cases
- Both players challenge each other at the same moment: two challenges exist; the first accept wins. The other challenge is cancelled automatically when the game starts.
- Accepting while already in a live game: refused with `ALREADY_IN_GAME`.
- The sender starts another game before the recipient accepts: all their open live challenges are cancelled.
- The recipient has several tabs: the pop-up shows in all; answering in one closes it in the others (`challenge:updated`).
- The network drops while accepting: the client retries with the same `challengeId`. The accept is idempotent (it returns the same `gameId`).
- Spam: more than 20 challenges per 10 min to people who decline → 10-min cool-down (default).

## Acceptance tests
1. **Given** A and B are friends and online, **when** A sends a 3|2 rated challenge, **then** B sees the pop-up within 1 s with A's blitz rating.
2. **Given** B accepts, **then** both are on `/game/<id>` within 1 s with the same colours and 3:00 clocks.
3. **Given** B does nothing for 60 s, **then** the challenge is `expired` and A sees "Challenge expired".
4. **Given** A and B both click Accept on each other's challenges at the same time, **then** exactly one game is created.
5. **Given** B blocked A, **when** A searches B, **then** B is not listed; a challenge by id returns `CHALLENGE_UNAVAILABLE`.
6. **Given** B is offline, **when** A sends a live challenge, **then** it fails with `RECIPIENT_OFFLINE`; a daily challenge succeeds.
7. **Given** B has two tabs, **when** B declines in one, **then** the pop-up closes in the other.

## Out of scope (for now)
Open seeks / quick pairing with strangers (planned after launch; it reuses the game start path), chat between friends, clubs, tournaments.
