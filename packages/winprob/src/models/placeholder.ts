import type { MlrModel } from '../model.js'

/**
 * PLACEHOLDER v2 model — hand-written, NOT trained. It exists so the app can exercise the v2 code path
 * before tools/winprob-training produces a real model. It is monotonic in eval, time share and rating
 * difference, and nothing more. Never ship it as "the accurate model" (spec 05 acceptance 5).
 * Kept identical to packages/winprob/models/placeholder.json (a test checks this).
 */
export const PLACEHOLDER_MODEL: MlrModel = {
  schema: 'chess-winprob-model',
  schemaVersion: 1,
  name: 'winprob-placeholder',
  version: '2026-12-13',
  placeholder: true,
  type: 'mlr',
  classes: ['w', 'd', 'b'],
  features: ['cpClamped', 'wdlD', 'timeShareW', 'ratingDiff'],
  scaler: { mean: [0, 0, 0.5, 0], std: [1, 1, 1, 1] },
  coef: [
    [0.00368208, 0, 2, 0.002],
    [0, 3, 0, 0],
    [-0.00368208, 0, -2, -0.002],
  ],
  intercept: [0, -1, 0],
  calibration: { type: 'none' },
}
