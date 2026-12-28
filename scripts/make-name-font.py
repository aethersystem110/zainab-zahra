# /// script
# requires-python = ">=3.10"
# dependencies = ["fonttools>=4.50", "brotli>=1.1"]
# ///
"""Makes public/fonts/zainab.woff2, the letters of her name in Latin script.

They are the ones of Ortica Light, with one change: the round dot of the i is the slanted dot of Urdu script, taken
from Noto Nastaliq Urdu, so that her name has the same dots in both scripts. Run it again only if that should change:

  uv run scripts/make-name-font.py OrticaLinear-Light.otf NotoNastaliqUrdu.ttf

  https://github.com/collletttivo/ortica           fonts/OrticaLinear-Light.otf, version 2.000
  https://github.com/google/fonts                  ofl/notonastaliqurdu

Both are under the SIL Open Font License, and so is what comes out of them: public/fonts/zainab-OFL.txt.
"""
from __future__ import annotations

import string
import sys
from pathlib import Path

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.t2CharStringPen import T2CharStringPen
from fontTools.pens.transformPen import TransformPen
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont

OUT = Path(__file__).resolve().parent.parent / "public" / "fonts" / "zainab.woff2"
NAME = "Zainab Name"
LETTERS = string.ascii_letters + " -'’"
DOT = "OneDotAboveNS"
"""How wide the slanted dot is, in thousandths of the type size. The round one it stands for has 107."""
WIDE = 132


def contours(pen: DecomposingRecordingPen) -> list[list[tuple]]:
    """The outlines of a glyph, one list of drawing steps for each."""
    parts: list[list[tuple]] = []
    for step in pen.value:
        if step[0] == "moveTo":
            parts.append([])
        parts[-1].append(step)
    return parts


def bounds(steps: list[tuple]) -> tuple[float, float, float, float]:
    pen = BoundsPen(None)
    for name, points in steps:
        getattr(pen, name)(*points)
    if pen.bounds is None:
        raise ValueError("An outline without any extent.")
    return pen.bounds


def with_slanted_dot(latin: TTFont, urdu: TTFont) -> None:
    """Exchanges the upper outline of the i for the dot of Urdu, around the same middle."""
    glyphs, name = latin.getGlyphSet(), latin.getBestCmap()[ord("i")]
    drawn = DecomposingRecordingPen(glyphs)
    glyphs[name].draw(drawn)
    stem, dot = sorted(contours(drawn), key=lambda steps: bounds(steps)[1])
    left, low, right, high = bounds(dot)
    source = DecomposingRecordingPen(urdu.getGlyphSet())
    urdu.getGlyphSet()[DOT].draw(source)
    a, b, c, d = bounds(list(source.value))
    scale = WIDE / (c - a)
    move = (scale, 0, 0, scale, (left + right) / 2 - scale * (a + c) / 2, (low + high) / 2 - scale * (b + d) / 2)
    pen = T2CharStringPen(glyphs[name].width, glyphs)
    for step, points in stem:
        getattr(pen, step)(*points)
    turned = TransformPen(pen, move)
    for step, points in source.value:
        getattr(turned, step)(*points)
    top = latin["CFF "].cff.topDictIndex[0]
    old = top.CharStrings[name]
    top.CharStrings[name] = pen.getCharString(private=old.private, globalSubrs=old.globalSubrs)


def renamed(font: TTFont) -> None:
    """A changed font should not pass for the one it was made from."""
    wanted = {1: NAME, 2: "Regular", 3: f"{NAME} 1.0", 4: NAME, 6: NAME.replace(" ", "")}
    for record in list(font["name"].names):
        if record.nameID in wanted:
            record.string = wanted[record.nameID]
        elif record.nameID not in (0, 5, 13, 14):
            font["name"].names.remove(record)
    top = font["CFF "].cff
    top.fontNames = [NAME.replace(" ", "")]
    top.topDictIndex[0].FullName = top.topDictIndex[0].FamilyName = NAME


def main(latin_file: Path, urdu_file: Path) -> None:
    latin, urdu = TTFont(latin_file), TTFont(urdu_file)
    with_slanted_dot(latin, urdu)
    options = Options()
    options.layout_features = ["kern", "mark", "ccmp"]
    options.name_IDs = ["*"]
    subsetter = Subsetter(options)
    subsetter.populate(text=LETTERS)
    subsetter.subset(latin)
    renamed(latin)
    latin.flavor = "woff2"
    latin.save(OUT)
    print(f"{OUT.name}: {OUT.stat().st_size} bytes, {len(latin.getGlyphOrder())} glyphs")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    try:
        main(Path(sys.argv[1]), Path(sys.argv[2]))
    except (OSError, ValueError, KeyError) as error:
        sys.exit(f"The font was not made: {error}")
