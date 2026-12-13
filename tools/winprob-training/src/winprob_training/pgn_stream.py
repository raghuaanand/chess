"""Fast streaming reader for Lichess monthly PGN dumps (.pgn.zst), tolerant of a truncated stream.

Only headers are parsed eagerly; movetext is kept as a string and parsed on demand for sampled games.
"""

from __future__ import annotations

import io
import re
from collections.abc import Iterator
from dataclasses import dataclass

import zstandard

HEADER_RE = re.compile(r'^\[(\w+) "(.*)"\]$')
# Lichess movetext: "1. e4 { [%clk 0:03:00] } 1... e5 { [%eval 0.2] [%clk 0:03:00] } ..."
TOKEN_RE = re.compile(r"\{[^}]*\}|\d+\.(?:\.\.)?|[^\s{}]+")
CLK_RE = re.compile(r"\[%clk (\d+):(\d{2}):(\d{2}(?:\.\d+)?)\]")
EVAL_RE = re.compile(r"\[%eval (#?-?[\d.]+)")
RESULTS = {"1-0", "0-1", "1/2-1/2", "*"}


@dataclass(slots=True)
class RawGame:
    headers: dict[str, str]
    movetext: str


def iter_games(path: str) -> Iterator[RawGame]:
    """Yield games from a .pgn.zst file. Stops cleanly when the (truncated) stream ends."""
    with open(path, "rb") as fh:
        reader = zstandard.ZstdDecompressor().stream_reader(fh, read_across_frames=True)
        text = io.TextIOWrapper(reader, encoding="utf-8", errors="replace")
        headers: dict[str, str] = {}
        moves: list[str] = []
        try:
            for line in text:
                line = line.rstrip("\n")
                if line.startswith("["):
                    if moves:  # a new game starts without a blank separator (defensive)
                        yield RawGame(headers, " ".join(moves))
                        headers, moves = {}, []
                    m = HEADER_RE.match(line)
                    if m:
                        headers[m.group(1)] = m.group(2)
                elif line.strip():
                    moves.append(line)
                elif moves:
                    yield RawGame(headers, " ".join(moves))
                    headers, moves = {}, []
        except zstandard.ZstdError:
            return  # truncated download: drop the partial last game
        if moves and headers:
            yield RawGame(headers, " ".join(moves))


@dataclass(slots=True)
class ParsedMoves:
    sans: list[str]
    clocks_ms: list[int | None]  # mover's clock AFTER each move (increment included), per Lichess
    evals: list[str | None]  # raw Lichess %eval after each move (White POV), sanity checks only


def parse_movetext(movetext: str) -> ParsedMoves:
    sans: list[str] = []
    clocks: list[int | None] = []
    evals: list[str | None] = []
    for tok in TOKEN_RE.findall(movetext):
        if tok.startswith("{"):
            if not sans:
                continue
            c = CLK_RE.search(tok)
            if c:
                h, m, s = c.groups()
                clocks[-1] = round((int(h) * 3600 + int(m) * 60 + float(s)) * 1000)
            e = EVAL_RE.search(tok)
            if e:
                evals[-1] = e.group(1)
        elif tok[0].isdigit() and tok.rstrip(".").isdigit():
            continue  # move number
        elif tok in RESULTS:
            break
        elif tok.startswith("$"):
            continue  # NAG
        else:
            sans.append(tok)
            clocks.append(None)
            evals.append(None)
    return ParsedMoves(sans, clocks, evals)


def parse_time_control(tc: str) -> tuple[int, int] | None:
    """'180+2' → (180000, 2000) ms; '-' (correspondence) → None."""
    if "+" not in tc:
        return None
    base, inc = tc.split("+", 1)
    try:
        return int(base) * 1000, int(inc) * 1000
    except ValueError:
        return None


def category_of(base_ms: int, inc_ms: int) -> str:
    """Mirrors packages/chess-core categoryOf: estimated = base + 40 × increment."""
    est = base_ms + 40 * inc_ms
    if est < 3 * 60_000:
        return "bullet"
    if est < 10 * 60_000:
        return "blitz"
    return "rapid"
