# Turns the intro's three words into SVG outlines, straight from the font
# file, so the page needs no web font: nothing to download, no flash of a
# fallback font, and the physics boxes (bake.mjs) match the drawn letters
# exactly, on every browser.
#
#   python3 scripts/intro/glyphs.py      (needs fontTools: pip3 install fonttools)
#
# Writes src/intro/glyphs.json. Units are ems (1 = the font size), y up from
# the baseline, x from the start of each word's first letter's ink.

import json
import os
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.transformPen import TransformPen

ROOT = os.path.normpath(os.path.join(os.path.dirname(__file__), '..', '..'))
FONT = os.path.join(ROOT, 'assets-src', 'fonts', 'PermanentMarker-Regular.ttf')
OUT = os.path.join(ROOT, 'src', 'intro', 'glyphs.json')

WORDS = ['Hi.', 'I’m', 'Jacob']
# The SVG path is in font units divided by this, rounded to integers: small
# numbers, and still far finer than a pixel at any size the words are shown
GRID = 4

font = TTFont(FONT)
upm = font['head'].unitsPerEm
cmap = font.getBestCmap()
glyphs = font.getGlyphSet()
hmtx = font['hmtx']


def word(text):
    pen = SVGPathPen(glyphs, ntos=lambda v: str(round(v)))
    parts = []
    x = 0
    for ch in text:
        name = cmap[ord(ch)]
        advance = hmtx[name][0]
        bounds = BoundsPen(glyphs)
        glyphs[name].draw(TransformPen(bounds, (1, 0, 0, 1, x, 0)))
        if bounds.bounds:
            parts.append(bounds.bounds)
        # Flip y for SVG (down is positive) and shrink onto the grid
        glyphs[name].draw(TransformPen(pen, (1 / GRID, 0, 0, -1 / GRID, x / GRID, 0)))
        x += advance
    x0 = min(b[0] for b in parts)
    em = lambda v: round(v / upm, 4)
    return {
        'text': text,
        'd': pen.getCommands(),
        # Ink box of the whole word, and of each letter (the physics shapes)
        'box': [em(x0 - x0), em(min(b[1] for b in parts)), em(max(b[2] for b in parts) - x0), em(max(b[3] for b in parts))],
        'letters': [[em(b[0] - x0), em(b[1]), em(b[2] - x0), em(b[3])] for b in parts],
        # Where the path's x = 0 sits, in ems from the ink's left edge
        'originX': em(-x0),
    }


os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, 'w') as f:
    json.dump({'grid': GRID / upm, 'words': [word(w) for w in WORDS]}, f, separators=(',', ':'))
print('wrote', OUT, os.path.getsize(OUT), 'bytes')
