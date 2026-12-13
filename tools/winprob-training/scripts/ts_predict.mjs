// Scores PredictionInput rows with the real TypeScript runtime (packages/winprob dist).
// usage: node scripts/ts_predict.mjs <inputs.jsonl> <out.jsonl> [model.json]
// Each output line: { v1: {w,d,b}, v2?: {w,d,b}, raw?: {w,d,b} }  (v2 = predict() incl. mate guard; raw = evaluateModel only)
import { createReadStream, readFileSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const wp = await import(resolve(here, '../../../packages/winprob/dist/index.js'))
const [, , inPath, outPath, modelPath] = process.argv
const model = modelPath ? wp.loadModel(JSON.parse(readFileSync(modelPath, 'utf8'))) : null
const out = []
const pick = (o) => ({ w: o.w, d: o.d, b: o.b })
for await (const line of createInterface({ input: createReadStream(inPath) })) {
  if (!line) continue
  const input = JSON.parse(line)
  const row = { v1: pick(wp.predict(input)) }
  if (model) {
    row.v2 = pick(wp.predict(input, { model }))
    row.raw = pick(wp.evaluateModel(model, wp.buildFeatures(input, model.features)))
  }
  out.push(JSON.stringify(row))
}
writeFileSync(outPath, out.join('\n') + '\n')
