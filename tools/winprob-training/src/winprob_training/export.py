"""Ship a trained model: JSON into packages/winprob/models/ and golden parity rows into packages/winprob/test/golden/.

  uv run python -m winprob_training.export --name winprob-v2 --as v2 --golden 5000

Golden rows are raw PredictionInput objects from the TEST split plus the expected output of
evaluateModel(model, buildFeatures(input)), computed by the Python mirror (features.py). The TS test must
match within 1e-6, which checks feature parity and the runtime together.
"""

from __future__ import annotations

import argparse
import json
import random
from pathlib import Path

from .dataset import inputs_of, load_dataset
from .features import build_features, evaluate_model

ROOT = Path(__file__).resolve().parents[2]
REPO = ROOT.parents[1]
MODELS = REPO / "packages" / "winprob" / "models"
GOLDEN = REPO / "packages" / "winprob" / "test" / "golden"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--name", default="winprob-v2")
    ap.add_argument("--as", dest="as_name", default="v2")
    ap.add_argument("--golden", type=int, default=5000)
    args = ap.parse_args()
    model = json.loads((ROOT / "artifacts" / args.name / "model.json").read_text())
    MODELS.mkdir(parents=True, exist_ok=True)
    GOLDEN.mkdir(parents=True, exist_ok=True)
    (MODELS / f"{args.as_name}.json").write_text(json.dumps(model, indent=1) + "\n")

    df = load_dataset()
    test = df[df["split"] == "test"].reset_index(drop=True)
    inputs = inputs_of(test)
    rng = random.Random(20261213)
    picked = rng.sample(range(len(inputs)), min(args.golden, len(inputs)))
    # Always include every mate position from the test split (edge cases for features).
    picked = sorted(set(picked) | {i for i, x in enumerate(inputs) if "mate" in x["eval"]})
    rows = []
    for i in picked:
        inp = inputs[i]
        w, d, b = evaluate_model(model, build_features(inp, model["features"]))
        rows.append({"input": inp, "expected": {"w": w, "d": d, "b": b}})
    golden = {"model": f"{args.as_name}.json", "tolerance": 1e-6, "rows": rows}
    (GOLDEN / f"{args.as_name}.json").write_text(json.dumps(golden, separators=(",", ":")) + "\n")
    print(f"wrote {MODELS / (args.as_name + '.json')} and {len(rows)} golden rows")


if __name__ == "__main__":
    main()
