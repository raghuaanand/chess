# Tuning report format (paste into the PR and CHANGELOG)

```
## Thresholds v7 → v8
Change: Inaccuracy upper band 0.10 → 0.09 EP loss
Reason: fixture game abc123 ply 31 (EP loss 0.095) labelled Mistake by 3/3 reviewers

Per class (tuning set / holdout)
| class      | precision before → after | recall before → after | rate per 100 moves |
| Brilliant  | 0.81 → 0.81 / 0.78 → 0.78 | 0.62 → 0.62 | 0.4 → 0.4 |
| Great      | …                        | …           | …        |
| …          |                          |             |          |
Overall agreement: 0.874 → 0.879 (holdout 0.861 → 0.866)
Accuracy tests: unchanged ✓
Spec updated: docs/features/06-game-review.md § Classifications
```
