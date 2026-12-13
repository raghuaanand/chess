# Sign-up level and provisional ratings

## Sign-up question: "How well do you play chess?"
| Level (our wording) | Starting rating | Notes |
|---|---|---|
| New to chess | 400 (verify) | |
| Beginner | 800 (verify) | |
| Intermediate | 1200 (verify) | |
| Advanced | 1600 (verify) | |
| I have an official rating | user enters FIDE/national rating → start at that value minus an offset? | open question for the owner; default: treat as Advanced |

Chess.com's exact levels and values could not be read automatically (their help pages block bots). Values are data in `packages/rating/src/onboarding.ts`; fix them there once confirmed.

All four categories (bullet, blitz, rapid, daily) start at the same value with RD 350 and `gamesPlayed = 0`.

## Provisional rule (owner's decision)
- `provisional = gamesPlayed < 5` **per category**, counting rated games only.
- Shown as `1200?` wherever a rating appears; tooltip "Provisional: settles after 5 rated games".
- No special K-factor: Glicko's high RD already makes early ratings move fast (a 350-RD player beating an equal established player gains about +175 on the first game - see test vectors). RD can't drop below 150 until the 5th rated game (ADR-0005).
- After game 5 the `?` disappears. Rating continues to move with RD (which by then is typically ~150-200).
- Optional, later: rated games of a provisional player can be excluded from the opponent's rating change size (Chess.com-style protection) - listed as open in the parity doc; do not build without the owner.
