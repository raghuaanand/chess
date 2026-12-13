# Great and Miss - heuristics

## Great - "the only good move"
A move is Great when it is best and every alternative is clearly worse, or it turns the game around.

```ts
function isGreat(m: MoveContext): boolean {
  if (m.loss > 0.02) return false;               // EP loss ≤ 0.02 (spec 06)
  if (m.isOnlyLegalMove || m.isRecapture) return false;
  const gapToSecond = m.pv1Ep - m.pv2Ep;          // needs MultiPV ≥ 2
  const onlyMove = gapToSecond >= 0.10;           // the 2nd-best move loses ≥ 0.10 EP more (spec 06)
  const turnsGame = m.epBefore < 0.40 && m.epAfter >= 0.50; // from losing to level-or-better
  return onlyMove || turnsGame;
}
```

## Miss - "failed to punish"
The opponent just made a big error and this move did not take advantage.

```ts
function isMiss(m: MoveContext): boolean {
  // spec 06: the opponent's previous move gave a winning chance -
  // the best move now would reach EP ≥ 0.80, where before their move it was < 0.60
  const chanceGiven = m.epBeforeOpponentMove < 0.60 && m.pv1Ep >= 0.80;
  const notTaken = m.loss >= 0.10;
  const notBlunder = m.loss <= 0.20;              // a blunder stays a Blunder
  return chanceGiven && notTaken && notBlunder;
}
```
A Miss is shown instead of Mistake for that move; its loss still counts in accuracy.

## Tuning knobs
`GREAT_GAP = 0.10`, `GREAT_TURN_FROM = 0.40`, `GREAT_TURN_TO = 0.50`, `MISS_BEFORE_MAX = 0.60`, `MISS_CHANCE = 0.80`, `MISS_LOSS = 0.10`. Defaults from spec 06, which are our own definitions; tune with `packages/review/.claude/skills/tune-classification`.
