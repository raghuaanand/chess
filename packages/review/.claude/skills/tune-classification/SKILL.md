---
name: tune-classification
description: Change or tune move-classification thresholds and rules in packages/review (Brilliant, Great, Best, Excellent, Good, Book, Inaccuracy, Mistake, Miss, Blunder) against the labelled fixture games, with a visible diff, version bump and changelog. Use whenever a classification looks wrong, a threshold changes, or a new category or rule is proposed.
---

# Tune move classification

Classifications are what players argue about, so every change is measured and recorded. **Never edit `thresholds.ts` without this procedure.**

## Inputs
- Rules and bands: `docs/features/06-game-review.md` (the spec wins; change it first if the rule itself changes).
- Config: `packages/review/src/thresholds.ts` (`THRESHOLDS_VERSION` + bands + Brilliant/Great/Miss rule parameters).
- Fixtures: `packages/review/fixtures/labelled/*.json`: games with stored engine lines (multi-PV) and a human label per ply. Target ≥ 50 labelled moves per class (spec 06).
- Reference: `fixtures/review/` Lichess reference games for accuracy checks.

## Procedure
1. **Write down the complaint** as a concrete case: game, ply, current class, expected class, why. Add it to the labelled fixtures (this is the regression test).
2. **Baseline:** `pnpm --filter @chess/review tune:report` → confusion matrix (expected vs predicted class) and per-class precision/recall for the current thresholds. Save the output.
3. **Change one thing**: a band edge, or a rule parameter (e.g. Great's "second-best loses ≥ 0.10 EP"). Keep EP-loss bands monotonic and gap-free.
4. **Re-run the report.** Compare per class. Accept only if:
   - the target case is fixed,
   - overall agreement does not drop,
   - no single class loses more than 2 points of precision or recall,
   - Brilliant stays rare (check its rate per 100 moves on the full fixture set against the previous value).
5. **Bump** `THRESHOLDS_VERSION`; add an entry to `packages/review/CHANGELOG.md` with old → new values and the before/after table.
6. **Accuracy unaffected?** Accuracy does not depend on thresholds; confirm the accuracy tests still pass unchanged.
7. **Spec sync:** if a band or rule changed, update the table in `docs/features/06-game-review.md` (and `docs/research/chesscom-parity.md` if it moves us towards/away from a Chess.com value).

## Rules
- Stored reviews keep the `thresholdsVersion` they were made with. Re-classification of old reviews is a separate, explicit job.
- Do not tune on the same fixtures you report on alone: keep `labelled/holdout/` untouched and report it separately before shipping.
- Precedence and special cases (Book only in the first 20 plies; decided positions capped at Good; no Book for custom-FEN games) come from spec 06. Do not invent new precedence here; change the spec first.

See `references/report-format.md`.
