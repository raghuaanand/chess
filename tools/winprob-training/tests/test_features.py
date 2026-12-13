import math

from winprob_training.dataset import split_of
from winprob_training.features import FEATURE_NAMES, evaluate_model, extract_features, material_from_fen
from winprob_training.pgn_stream import category_of, parse_movetext, parse_time_control

START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"


def base_input(**kw):
    inp = {
        "eval": {"cp": 50, "wdl": {"w": 300, "d": 600, "l": 100}},
        "fen": START,
        "ply": 0,
        "sideToMove": "w",
        "ratingWhite": 1500,
        "ratingBlack": 1400,
        "remainingMs": {"w": 60_000, "b": 30_000},
        "baseMs": 180_000,
        "incrementMs": 2_000,
    }
    inp.update(kw)
    return inp


def test_feature_names_match_ts_order():
    assert len(FEATURE_NAMES) == 25 and FEATURE_NAMES[0] == "wdlW" and FEATURE_NAMES[-1] == "ratingDiffXTimeShare"


def test_features_basic_values():
    f = extract_features(base_input())
    assert f["wdlW"] == 0.3 and f["wdlD"] == 0.6 and f["wdlB"] == 0.1
    assert f["cpClamped"] == 50 and f["mateFlag"] == 0
    assert f["ratingDiff"] == 100
    assert math.isclose(f["timeShareW"], 2 / 3)
    assert f["logTimeW"] == math.log1p(60)
    assert f["phase"] == 0 and f["materialDiff"] == 0
    assert f["inTimeTroubleW"] == 0 and f["inTimeTroubleB"] == 0
    assert f["secPerMoveW"] == 60 / 39.5  # moveNumber 1 → max(10, 40 - 0.5)


def test_mate_and_clamps():
    f = extract_features(base_input(eval={"mate": -3}, ratingWhite=3000, ratingBlack=100))
    assert f["cpClamped"] == -1000 and f["mateFlag"] == 1 and f["mateDistance"] == -3
    assert f["ratingWhite"] == 2800 and f["ratingBlack"] == 400
    # no WDL → Lichess curve split with no draw share
    assert f["wdlD"] == 0 and math.isclose(f["wdlW"] + f["wdlB"], 1)


def test_time_trouble_and_material():
    f = extract_features(base_input(remainingMs={"w": 13_000, "b": 15_000}))
    assert f["inTimeTroubleW"] == 1 and f["inTimeTroubleB"] == 0  # < 10 s + 2 × 2 s
    assert material_from_fen("4k3/8/8/8/8/8/8/R3K3 w - - 0 1") == (5, 0, 5)


def test_runtime_mirror_sums_to_one():
    model = {
        "scaler": {"mean": [0.0] * 25, "std": [1.0] * 25},
        "coef": [[0.001] * 25, [0.0] * 25, [-0.001] * 25],
        "intercept": [0.1, 0.0, -0.1],
        "calibration": {"type": "temperature", "T": 1.2},
    }
    from winprob_training.features import build_features

    p = evaluate_model(model, build_features(base_input()))
    assert math.isclose(sum(p), 1) and p[0] > p[2]


def test_pgn_parsing():
    pm = parse_movetext("1. e4 { [%clk 0:03:00] } 1... e5 { [%eval 0.2] [%clk 0:02:58.5] } 2. Nf3 { [%clk 0:02:59] } 1-0")
    assert pm.sans == ["e4", "e5", "Nf3"]
    assert pm.clocks_ms == [180_000, 178_500, 179_000]
    assert pm.evals == [None, "0.2", None]
    assert parse_time_control("180+2") == (180_000, 2_000) and parse_time_control("-") is None
    assert category_of(60_000, 0) == "bullet" and category_of(180_000, 2_000) == "blitz"
    assert category_of(600_000, 0) == "rapid"


def test_split_is_by_game_and_stable():
    assert split_of("abc123") == split_of("abc123")
    counts = {"train": 0, "calib": 0, "test": 0}
    for i in range(10_000):
        counts[split_of(f"g{i}")] += 1
    assert 6700 < counts["train"] < 7300 and 1300 < counts["test"] < 1700
